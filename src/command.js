'use strict';

const { parseArgs, convertDateFilters, printHelp } = require('./cli');
const { analyze } = require('./analyze');
const { formatTable, formatJson } = require('./formatter');

/**
 * Run the cache-stats CLI command.
 *
 * @param {string[]} argv - argument array (without node and script path)
 * @param {object} [options={}] - options passed to analyze (e.g. projectsDir)
 * @returns {Promise<number>} exit code (0 = success, 1 = error)
 */
async function runCacheStats(argv, options = {}) {
  const stdout = options.stdout || process.stdout;
  const stderr = options.stderr || process.stderr;

  // Step 1: Parse arguments
  const { flags, errors } = parseArgs(argv);

  // Step 2: Handle --help
  if (flags.help) {
    stdout.write(printHelp());
    return 0;
  }

  // Step 3: Handle parse errors
  if (errors.length > 0) {
    for (const err of errors) {
      stderr.write(err + '\n');
    }
    stderr.write('\n' + printHelp());
    return 1;
  }

  // Step 4: Convert date filters
  const dateResult = convertDateFilters(flags);
  if (dateResult.errors.length > 0) {
    for (const err of dateResult.errors) {
      stderr.write(err + '\n');
    }
    return 1;
  }

  // Step 5: Build filters object (only defined values)
  const filters = {};
  if (flags.project !== undefined) filters.project = flags.project;
  if (flags.model !== undefined) filters.model = flags.model;
  if (dateResult.from !== undefined) filters.from = dateResult.from;
  if (dateResult.to !== undefined) filters.to = dateResult.to;

  // Step 6: Run analysis
  try {
    const result = await analyze(filters, options);

    // Step 7: Format and output
    if (flags.json) {
      stdout.write(formatJson(result) + '\n');
    } else {
      stdout.write(formatTable(result));
    }

    return 0;
  } catch (err) {
    stderr.write('Error: ' + (err.message || err) + '\n');
    return 1;
  }
}

module.exports = { runCacheStats };
