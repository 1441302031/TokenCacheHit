'use strict';

/**
 * Strip ANSI escape sequences from a string.
 * @param {string} str
 * @returns {string}
 */
function stripAnsi(str) {
  return str.replace(/\x1b\[[0-9;]*m/g, '');
}

/**
 * Return the terminal display width of a string.
 * - ANSI escape sequences are ignored
 * - CJK characters (U+4E00-U+9FFF, U+3000-U+303F, U+FF00-U+FFEF) = 2 columns
 * - ASCII (< 0x100) = 1 column
 * - Other = 1 column
 *
 * @param {string} str
 * @returns {number}
 */
function stringDisplayWidth(str) {
  const clean = stripAnsi(str);
  let width = 0;
  for (let i = 0; i < clean.length; i++) {
    const code = clean.codePointAt(i);
    if (
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0x3000 && code <= 0x303f) ||
      (code >= 0xff00 && code <= 0xffef)
    ) {
      width += 2;
    } else {
      width += 1;
    }
  }
  return width;
}

/**
 * Pad a string with trailing spaces to reach targetWidth display columns.
 * @param {string} str
 * @param {number} targetWidth
 * @returns {string}
 */
function padEnd(str, targetWidth) {
  const current = stringDisplayWidth(str);
  const diff = targetWidth - current;
  if (diff <= 0) return str;
  return str + ' '.repeat(diff);
}

/**
 * Format a number with comma separators.
 * @param {number} n
 * @returns {string}
 */
function commaFmt(n) {
  return Number(n).toLocaleString('en-US');
}

/**
 * Format a dollar amount with 4 decimal places.
 * @param {number} n
 * @returns {string}
 */
function dollarFmt(n) {
  return '$' + Number(n).toFixed(4);
}

/**
 * Build an ASCII table from the analyze result.
 *
 * @param {object} result - output of analyze()
 * @returns {string}
 */
function formatTable(result) {
  if (!result || result.recordCount === 0) {
    return 'No records found\n';
  }

  const { stats, hitRate, costSavings, filters, scannedAt } = result;

  // Define rows
  const rows = [
    ['Cache Read', commaFmt(stats.cacheRead)],
    ['Cache Creation', commaFmt(stats.cacheCreation)],
    ['Input', commaFmt(stats.input)],
    ['Output', commaFmt(stats.output)],
    ['Total Records', commaFmt(stats.recordCount)],
    ['Hit Rate', hitRate !== null ? (hitRate * 100).toFixed(1) + '%' : 'N/A'],
    ['Cost Without Cache', dollarFmt(costSavings.costWithoutCacheUsd)],
    ['Cost With Cache', dollarFmt(costSavings.costWithCacheUsd)],
    ['Cost Saved', dollarFmt(costSavings.savedUsd)],
  ];

  // Apply ANSI color to Hit Rate value
  const hitRateIdx = 5;
  if (hitRate !== null) {
    const pct = hitRate * 100;
    if (pct >= 80) {
      rows[hitRateIdx][1] = '\x1b[32m' + rows[hitRateIdx][1] + '\x1b[0m';
    } else if (pct >= 50) {
      rows[hitRateIdx][1] = '\x1b[33m' + rows[hitRateIdx][1] + '\x1b[0m';
    } else {
      rows[hitRateIdx][1] = '\x1b[31m' + rows[hitRateIdx][1] + '\x1b[0m';
    }
  }

  // Apply ANSI color to Cost Saved
  const costSavedIdx = 8;
  if (costSavings.savedUsd > 0) {
    rows[costSavedIdx][1] = '\x1b[32m' + rows[costSavedIdx][1] + '\x1b[0m';
  } else {
    rows[costSavedIdx][1] = '\x1b[31m' + rows[costSavedIdx][1] + '\x1b[0m';
  }

  // Calculate dynamic column widths (using display width, not string length)
  const col0Width = Math.max(stringDisplayWidth('Metric'), ...rows.map(r => stringDisplayWidth(r[0])));
  const col1Width = Math.max(stringDisplayWidth('Value'), ...rows.map(r => stringDisplayWidth(r[1])));

  // Build border line
  const border = '+' + '-'.repeat(col0Width + 2) + '+' + '-'.repeat(col1Width + 2) + '+';

  // Build header
  const header = '| ' + '\x1b[1m' + padEnd('Metric', col0Width) + '\x1b[0m' + ' | ' + padEnd('Value', col1Width) + ' |';

  // Build data rows
  const dataLines = rows.map(r => '| ' + padEnd(r[0], col0Width) + ' | ' + padEnd(r[1], col1Width) + ' |');

  // Assemble table
  const lines = [border, header, border, ...dataLines, border];
  let output = lines.join('\n') + '\n';

  // Filter summary
  if (filters) {
    const filterParts = [];
    if (filters.project) filterParts.push('project=' + filters.project);
    if (filters.model) filterParts.push('model=' + filters.model);
    if (filters.from) filterParts.push('from=' + filters.from);
    if (filters.to) filterParts.push('to=' + filters.to);
    if (filterParts.length > 0) {
      output += 'Filters: ' + filterParts.join(', ') + '\n';
    }
  }

  // Timestamp
  if (scannedAt) {
    output += 'Scanned: ' + new Date(scannedAt).toLocaleString() + '\n';
  }

  return output;
}

/**
 * Return the analyze result as pretty-printed JSON.
 *
 * @param {object} result - output of analyze()
 * @returns {string}
 */
function formatJson(result) {
  return JSON.stringify(result, null, 2);
}

module.exports = { stringDisplayWidth, formatTable, formatJson };
