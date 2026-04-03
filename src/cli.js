'use strict';

/**
 * Parse a process.argv-style array into structured flags and errors.
 *
 * @param {string[]} argv - argument array (e.g. ['--project', 'myapp', '--json'])
 * @returns {{ flags: object, errors: string[] }}
 */
function parseArgs(argv) {
  const flags = {};
  const errors = [];

  for (let idx = 0; idx < argv.length; idx++) {
    const arg = argv[idx];

    if (arg === '--json') {
      flags.json = true;
    } else if (arg === '--help' || arg === '-h') {
      flags.help = true;
    } else if (arg === '--project') {
      idx++;
      if (idx >= argv.length) {
        errors.push('Missing value for --project');
      } else {
        flags.project = argv[idx];
      }
    } else if (arg === '--from') {
      idx++;
      if (idx >= argv.length) {
        errors.push('Missing value for --from');
      } else {
        flags.from = argv[idx];
      }
    } else if (arg === '--to') {
      idx++;
      if (idx >= argv.length) {
        errors.push('Missing value for --to');
      } else {
        flags.to = argv[idx];
      }
    } else if (arg === '--model') {
      idx++;
      if (idx >= argv.length) {
        errors.push('Missing value for --model');
      } else {
        flags.model = argv[idx];
      }
    } else if (arg.startsWith('-')) {
      errors.push('Unknown flag: ' + arg);
    } else {
      errors.push('Unknown argument: ' + arg);
    }
  }

  return { flags, errors };
}

/**
 * Convert date filter strings to epoch milliseconds.
 *
 * @param {object} flags - object with optional from/to date strings (YYYY-MM-DD)
 * @returns {{ from?: number, to?: number, errors: string[] }}
 */
function convertDateFilters(flags) {
  const result = { errors: [] };

  if (flags.from !== undefined) {
    const ms = new Date(flags.from + 'T00:00:00').getTime();
    if (isNaN(ms)) {
      result.errors.push('Invalid date for --from: ' + flags.from);
    } else {
      result.from = ms;
    }
  }

  if (flags.to !== undefined) {
    const ms = new Date(flags.to + 'T23:59:59.999').getTime();
    if (isNaN(ms)) {
      result.errors.push('Invalid date for --to: ' + flags.to);
    } else {
      result.to = ms;
    }
  }

  return result;
}

/**
 * Return a help/usage string.
 *
 * @returns {string}
 */
function printHelp() {
  return [
    'Usage: cache-stats [options]',
    '',
    'Options:',
    '  --project <name>   Filter by project name',
    '  --model <name>     Filter by model name',
    '  --from <YYYY-MM-DD>  Start date (inclusive)',
    '  --to <YYYY-MM-DD>    End date (inclusive)',
    '  --json             Output as JSON instead of table',
    '  --help, -h         Show this help message',
    '',
  ].join('\n');
}

module.exports = { parseArgs, convertDateFilters, printHelp };
