---
phase: 03-output-cli
plan: "02"
type: execute
wave: 2
depends_on: ["01"]
files_modified:
  - bin/cache-stats.js
  - src/cli.js
  - src/cli.test.js
  - src/command.js
  - src/command.test.js
autonomous: true
requirements:
  - OUT-03
user_setup: []

must_haves:
  truths:
    - "User can run `node bin/cache-stats.js` with no arguments and see a global overview summary"
    - "User can run `node bin/cache-stats.js --json` and get JSON output"
    - "User can run `node bin/cache-stats.js --project myapp` to filter by project"
    - "User can run `node bin/cache-stats.js --from 2026-04-01 --to 2026-04-03` for date range"
    - "User can run `node bin/cache-stats.js --model sonnet` to filter by model"
    - "User can combine flags: `--project myapp --json`"
    - "Invalid flags or unknown arguments show usage help, not a crash"
    - "CLI exits with code 0 on success, code 1 on error"
  artifacts:
    - path: "src/cli.js"
      provides: "Zero-dependency argument parser (process.argv)"
      exports: ["parseArgs", "printHelp", "convertDateFilters"]
      min_lines: 40
    - path: "src/command.js"
      provides: "Command orchestration: call analyze() + format output"
      exports: ["runCacheStats"]
      min_lines: 30
    - path: "bin/cache-stats.js"
      provides: "CLI entry point with shebang"
      min_lines: 10
    - path: "src/cli.test.js"
      provides: "Tests for argument parsing and date conversion"
    - path: "src/command.test.js"
      provides: "Tests for command orchestration with mock projectsDir"
  key_links:
    - from: "src/command.js"
      to: "src/analyze.js"
      via: "calls analyze(filters, options)"
      pattern: "require\\(.*analyze.*\\)"
    - from: "src/command.js"
      to: "src/formatter.js"
      via: "calls formatTable or formatJson based on --json flag"
      pattern: "formatTable|formatJson"
    - from: "bin/cache-stats.js"
      to: "src/command.js"
      via: "entry point calls runCacheStats"
      pattern: "require\\(.*command.*\\)"
---

# Phase 3 Plan 02: CLI Entry + Command Orchestration

## Objective

Create the CLI argument parser, command orchestration layer, and the `bin/cache-stats.js` entry point. Wire everything together so users can run the tool from the command line.

**Purpose:** This is the user-facing entry point that turns the library (analyze + formatter) into an executable CLI tool. OUT-03 (auto-overview) is achieved by making no-arguments a valid invocation that runs analyze() with default empty filters and renders as table.

**Output:** `src/cli.js`, `src/command.js`, `bin/cache-stats.js`, plus test files.

## Context

Dependencies on Plan 01 output (wave 1):
- `formatTable(result)` from `src/formatter.js` -- terminal table rendering
- `formatJson(result)` from `src/formatter.js` -- JSON output

Existing `analyze()` from `src/analyze.js`:
```js
analyze(filters, options)
// filters: { project?, from?, to?, model? }  (from/to are epoch ms numbers)
// options: { projectsDir?, baseDir? }
// returns: { stats, hitRate, costSavings, filters, recordCount, scannedAt, fromCache }
```

Date parsing: `--from` and `--to` accept `YYYY-MM-DD` format. Convert to epoch ms:
- `--from`: `new Date(dateStr + 'T00:00:00').getTime()` (start of day)
- `--to`: `new Date(dateStr + 'T23:59:59.999').getTime()` (end of day)

## Tasks

<task type="auto" tdd="true">
  <name>Task 1: Create CLI argument parser</name>
  <files>src/cli.js, src/cli.test.js</files>
  <behavior>
    - parseArgs(['--project', 'myapp']) returns { flags: { project: 'myapp' }, errors: [] }
    - parseArgs(['--json']) returns { flags: { json: true }, errors: [] }
    - parseArgs(['--help']) returns { flags: { help: true }, errors: [] }
    - parseArgs(['--project']) returns errors with "missing value" message
    - parseArgs(['--unknown']) returns errors with "unknown flag" message
    - parseArgs([]) returns { flags: {}, errors: [] }
    - parseArgs with combined flags: ['--project', 'x', '--json', '--model', 'sonnet'] parses all correctly
    - convertDateFilters({ from: '2026-04-01' }) returns { from: epoch_ms_at_00_00_00 }
    - convertDateFilters({ to: '2026-04-03' }) returns { to: epoch_ms_at_23_59_59 }
    - convertDateFilters({ from: 'invalid' }) returns errors array with date error
    - convertDateFilters({}) returns { from: undefined, to: undefined, errors: [] }
    - printHelp() returns string containing 'cache-stats' and flag descriptions
  </behavior>
  <action>
    Create `src/cli.js` with:

    1. `parseArgs(argv)` -- Parses process.argv-style array into structured object.
       - Input: string array (e.g. `['--project', 'myapp', '--json']`)
       - Output: `{ flags: { project?: string, json?: boolean, from?: string, to?: string, model?: string, help?: boolean }, errors: string[] }`
       - Supported flags: `--project <name>`, `--from <YYYY-MM-DD>`, `--to <YYYY-MM-DD>`, `--model <name>`, `--json` (boolean, no value), `--help`/`-h` (boolean)
       - Unknown flags: push error message to errors array
       - Missing value for flag (e.g. `--project` at end of array): push error

    2. `convertDateFilters(flags)` -- Converts date strings to epoch ms.
       - from -> `new Date(flags.from + 'T00:00:00').getTime()`
       - to -> `new Date(flags.to + 'T23:59:59.999').getTime()`
       - Invalid date: push to errors array
       - Undefined values: pass through as undefined
       - Returns `{ from?: number, to?: number, errors: string[] }`

    3. `printHelp()` -- Returns help string with usage and flag descriptions.

    Create `src/cli.test.js` with tests covering all behaviors listed above.
  </action>
  <verify>
    <automated>node --test src/cli.test.js</automated>
  </verify>
  <done>All CLI parsing tests pass. parseArgs handles all flag combinations, unknown flags, and missing values. Date conversion produces correct epoch ms values.</done>
</task>

<task type="auto">
  <name>Task 2: Create command orchestration and CLI entry point</name>
  <files>src/command.js, src/command.test.js, bin/cache-stats.js</files>
  <action>
    Create `src/command.js` with:

    1. `runCacheStats(argv, options = {})` -- Main orchestration function.
       - Call `parseArgs(argv)` -> `{ flags, errors }`
       - If `flags.help`: call `printHelp()`, print to stdout, return 0
       - If `errors.length > 0`: print errors + help to stderr, return 1
       - Call `convertDateFilters(flags)` -> `{ from, to, errors }`
       - If date errors: print to stderr, return 1
       - Build `filters` object: `{ project?, from?, to?, model? }` (only defined values)
       - Call `analyze(filters, options)` -- options.projectsDir allows test override
       - If `flags.json`: call `formatJson(result)`, print to stdout
       - Else: call `formatTable(result)`, print to stdout
       - Return 0 on success
       - try/catch: print error message to stderr, return 1

    2. Export: `{ runCacheStats }`

    Create `src/command.test.js` with:
    - `runCacheStats(['--help'])`: returns 0
    - `runCacheStats([])` (no args): returns 0, uses test projectsDir pointing to fixtures
    - `runCacheStats(['--json'], { projectsDir: testDir })`: output is valid JSON
    - `runCacheStats(['--project', 'test'], { projectsDir: testDir })`: returns 0
    - `runCacheStats(['--from', '2026-01-01'], { projectsDir: testDir })`: returns 0
    - `runCacheStats(['--bad-flag'])`: returns 1
    - Use test fixture from `test/fixtures/sample-session.jsonl` -- create temp project dir with fixture file

    Create `bin/cache-stats.js`:
    ```js
    #!/usr/bin/env node
    'use strict';
    const { runCacheStats } = require('../src/command');
    runCacheStats(process.argv.slice(2)).then(code => {
      process.exitCode = code;
    });
    ```

    Note: `runCacheStats` must handle that `analyze()` is async. Wrap the function to be async-compatible or use `.then()`.
  </action>
  <verify>
    <automated>node --test src/command.test.js</automated>
  </verify>
  <done>Entry point works end-to-end. `node bin/cache-stats.js` (no args) produces table overview (OUT-03). `node bin/cache-stats.js --json` produces JSON (OUT-02). All command tests pass.</done>
</task>

## Verification

```bash
# Run all CLI and command tests
node --test src/cli.test.js
node --test src/command.test.js

# Smoke test the entry point
node bin/cache-stats.js --help
node bin/cache-stats.js          # auto-overview mode
node bin/cache-stats.js --json   # JSON output mode
```

## Success Criteria

- [ ] `node bin/cache-stats.js` with no args runs global overview and shows table (OUT-03)
- [ ] `node bin/cache-stats.js --json` outputs valid JSON (OUT-02)
- [ ] Filter flags (`--project`, `--from`, `--to`, `--model`) work and pass to analyze()
- [ ] Invalid flags show usage help and exit code 1
- [ ] All tests pass

## Output

After completion, create `.planning/phases/03-output-cli/03-output-cli-02-SUMMARY.md`
