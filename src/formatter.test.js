'use strict';

const assert = require('node:assert/strict');
const { describe, it } = require('node:test');

const { stringDisplayWidth, formatTable, formatJson } = require('./formatter.js');

// ── Mock data ──────────────────────────────────────────────────────────────

function makeResult(overrides = {}) {
  const defaults = {
    stats: { cacheRead: 13000, cacheCreation: 2000, input: 5000, output: 3000, recordCount: 150 },
    hitRate: 0.684,
    costSavings: { savedUsd: 0.1950, costWithoutCacheUsd: 0.5000, costWithCacheUsd: 0.3050 },
    filters: {},
    recordCount: 150,
    scannedAt: 1700000000000,
  };
  return { ...defaults, ...overrides };
}

// ── stringDisplayWidth ─────────────────────────────────────────────────────

describe('stringDisplayWidth', () => {
  it('returns 3 for "abc"', () => {
    assert.equal(stringDisplayWidth('abc'), 3);
  });

  it('returns 4 for "中文" (2 CJK chars x 2 columns)', () => {
    assert.equal(stringDisplayWidth('中文'), 4);
  });

  it('returns 7 for "abc中文"', () => {
    assert.equal(stringDisplayWidth('abc中文'), 7);
  });

  it('ignores ANSI escape codes when measuring width', () => {
    const colored = '\x1b[32mhello\x1b[0m';
    assert.equal(stringDisplayWidth(colored), 5);
  });

  it('returns 0 for empty string', () => {
    assert.equal(stringDisplayWidth(''), 0);
  });

  it('handles CJK Symbols and Punctuation (U+3000-U+303F) as 2 columns', () => {
    // U+3000 is IDEOGRAPHIC SPACE
    assert.equal(stringDisplayWidth('\u3000'), 2);
  });

  it('handles Fullwidth Forms (U+FF00-U+FFEF) as 2 columns', () => {
    // U+FF11 is FULLWIDTH DIGIT ONE
    assert.equal(stringDisplayWidth('\uFF11'), 2);
  });
});

// ── formatTable ────────────────────────────────────────────────────────────

describe('formatTable', () => {
  it('returns string with table borders (+, -, |)', () => {
    const output = formatTable(makeResult());
    assert.ok(output.includes('+'), 'should contain +');
    assert.ok(output.includes('-'), 'should contain -');
    assert.ok(output.includes('|'), 'should contain |');
  });

  it('includes "Cache Read" with comma-formatted number', () => {
    const output = formatTable(makeResult());
    assert.ok(output.includes('Cache Read'), 'should contain "Cache Read"');
    assert.ok(output.includes('13,000'), 'should contain comma-formatted "13,000"');
  });

  it('includes "Hit Rate" with percentage (e.g. "68.4%")', () => {
    const output = formatTable(makeResult());
    assert.ok(output.includes('Hit Rate'), 'should contain "Hit Rate"');
    // The output may have ANSI codes around the percentage, so just check substring
    assert.ok(output.includes('68.4%'), 'should contain "68.4%"');
  });

  it('shows "N/A" for null hitRate', () => {
    const output = formatTable(makeResult({ hitRate: null }));
    assert.ok(output.includes('N/A'), 'should contain "N/A"');
  });

  it('shows "No records found" for empty result (recordCount === 0)', () => {
    const output = formatTable(makeResult({ recordCount: 0 }));
    assert.equal(output, 'No records found\n');
  });

  it('shows "No records found" for null/undefined result', () => {
    assert.equal(formatTable(null), 'No records found\n');
    assert.equal(formatTable(undefined), 'No records found\n');
  });

  it('applies green ANSI color when hitRate >= 80%', () => {
    const output = formatTable(makeResult({ hitRate: 0.85 }));
    assert.ok(output.includes('\x1b[32m'), 'should contain green ANSI code');
  });

  it('applies red ANSI color when hitRate < 50%', () => {
    const output = formatTable(makeResult({ hitRate: 0.40 }));
    assert.ok(output.includes('\x1b[31m'), 'should contain red ANSI code');
  });

  it('applies yellow ANSI color when hitRate is 50-79%', () => {
    const output = formatTable(makeResult({ hitRate: 0.60 }));
    assert.ok(output.includes('\x1b[33m'), 'should contain yellow ANSI code');
  });

  it('shows filter summary when filters are applied', () => {
    const output = formatTable(makeResult({
      filters: { project: 'myapp', model: 'sonnet' },
    }));
    assert.ok(output.includes('Filters:'), 'should contain "Filters:"');
    assert.ok(output.includes('project=myapp'), 'should contain "project=myapp"');
    assert.ok(output.includes('model=sonnet'), 'should contain "model=sonnet"');
  });

  it('does not show filter summary when no filters applied', () => {
    const output = formatTable(makeResult({ filters: {} }));
    assert.ok(!output.includes('Filters:'), 'should not contain "Filters:"');
  });

  it('shows timestamp line', () => {
    const output = formatTable(makeResult());
    assert.ok(output.includes('Scanned:'), 'should contain "Scanned:"');
  });
});

// ── formatJson ─────────────────────────────────────────────────────────────

describe('formatJson', () => {
  it('returns valid JSON with all result fields', () => {
    const result = makeResult();
    const jsonStr = formatJson(result);
    const parsed = JSON.parse(jsonStr);

    assert.equal(parsed.stats.cacheRead, 13000);
    assert.equal(parsed.stats.cacheCreation, 2000);
    assert.equal(parsed.stats.input, 5000);
    assert.equal(parsed.stats.output, 3000);
    assert.equal(parsed.stats.recordCount, 150);
    assert.equal(parsed.hitRate, 0.684);
    assert.equal(parsed.costSavings.savedUsd, 0.1950);
    assert.equal(parsed.costSavings.costWithoutCacheUsd, 0.5000);
    assert.equal(parsed.costSavings.costWithCacheUsd, 0.3050);
    assert.equal(parsed.recordCount, 150);
    assert.equal(parsed.scannedAt, 1700000000000);
  });

  it('includes stats.cacheRead value', () => {
    const result = makeResult();
    const parsed = JSON.parse(formatJson(result));
    assert.equal(parsed.stats.cacheRead, result.stats.cacheRead);
  });

  it('produces pretty-printed JSON (2-space indent)', () => {
    const jsonStr = formatJson(makeResult());
    assert.ok(jsonStr.includes('\n  '), 'should contain indented lines');
  });
});
