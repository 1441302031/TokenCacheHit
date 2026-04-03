---
phase: 03-output-cli
plan: "01"
type: execute
wave: 1
depends_on: []
files_modified:
  - src/formatter.js
  - src/formatter.test.js
autonomous: true
requirements:
  - OUT-01
  - OUT-02
user_setup: []

must_haves:
  truths:
    - "User can see cache stats in a terminal table with proper column alignment"
    - "Chinese characters in project names align correctly (occupying 2 terminal columns each)"
    - "User can pipe output as machine-readable JSON using the --json flag"
    - "Table columns adapt width to content (not hardcoded fixed widths)"
    - "Empty or null data displays gracefully (not NaN/undefined in output)"
  artifacts:
    - path: "src/formatter.js"
      provides: "Table formatting with CJK width handling + JSON output mode"
      exports: ["formatTable", "formatJson", "stringDisplayWidth"]
      min_lines: 80
    - path: "src/formatter.test.js"
      provides: "Unit tests for formatting logic and CJK width calculation"
  key_links:
    - from: "src/formatter.js"
      to: "analyze() result object"
      via: "consumes { stats, hitRate, costSavings, recordCount }"
      pattern: "formatTable\\(result\\)|formatJson\\(result\\)"
---

# Phase 3 Plan 01: Formatter Module

## Objective

Create the Formatter module that transforms `analyze()` results into terminal-ready tables or JSON output.

**Purpose:** This is the presentation layer -- the user-facing output that makes cache stats readable. Without this, the analyze pipeline produces data nobody can see.

**Output:** `src/formatter.js` (formatting logic) + `src/formatter.test.js` (tests).

## Context

The `analyze()` function in `src/analyze.js` returns:

```js
{
  stats: { cacheRead, cacheCreation, input, output, recordCount },
  hitRate: number | null,          // cacheRead / (cacheRead + input), null if 0/0
  costSavings: { savedUsd, costWithoutCacheUsd, costWithCacheUsd },
  filters: { project?, from?, to?, model? },
  recordCount: number,
  scannedAt: number,               // epoch ms
  fromCache: boolean,
}
```

Key constraints from ARCHITECTURE.md and PITFALLS.md:
- Anti-Pattern 3: Do NOT use string concatenation with spaces. Must calculate column widths dynamically and use `padEnd` with CJK-aware width.
- Chinese characters (Unicode range U+4E00-U+9FFF and related CJK blocks) occupy 2 terminal columns.
- Zero external dependencies -- implement `stringDisplayWidth` manually.
- ANSI escape codes for colors (no chalk). Project uses `\x1b[32m` style (see CLAUDE.md).
- Node.js `node:test` + `node:assert/strict` for tests (existing pattern in `test/` and `src/*.test.js`).

## Tasks

<task type="auto" tdd="true">
  <name>Task 1: Create stringDisplayWidth utility and table formatter</name>
  <files>src/formatter.js, src/formatter.test.js</files>
  <behavior>
    - stringDisplayWidth('abc') returns 3
    - stringDisplayWidth('中文') returns 4
    - stringDisplayWidth('abc中文') returns 7
    - stringDisplayWidth with ANSI codes (\x1b[32m) returns base width without codes
    - formatTable(result) returns string containing table borders (+, -, |)
    - formatTable result includes "Cache Read" row with comma-formatted number
    - formatTable result includes "Hit Rate" row with percentage (e.g. "68.4%")
    - formatTable with null hitRate shows "N/A"
    - formatJson(result) returns valid JSON with all result fields
    - formatJson result includes stats.cacheRead value
  </behavior>
  <action>
    Create `src/formatter.js` with these exports:

    1. `stringDisplayWidth(str)` -- Returns the terminal display width of a string.
       - Strip ANSI escape sequences (`\x1b[...m`) before measuring
       - ASCII characters (code point < 0x100) = 1 column
       - CJK Unified Ideographs (U+4E00-U+9FFF), CJK Symbols (U+3000-U+303F), Fullwidth Forms (U+FF00-U+FFEF) = 2 columns
       - All other characters = 1 column (simplified heuristic)

    2. `padEnd(str, targetWidth)` -- Pads a string with trailing spaces to reach `targetWidth` display columns.
       - Calculate `targetWidth - stringDisplayWidth(str)` for padding count
       - Append that many spaces

    3. `formatTable(result)` -- Takes the analyze result and returns a formatted ASCII table string.
       - Columns: Metric | Value
       - Rows: Cache Read (tokens), Cache Creation (tokens), Input (tokens), Output (tokens), Total Records, Hit Rate (%), Cost Without Cache ($), Cost With Cache ($), Cost Saved ($)
       - Column widths: computed dynamically from content using stringDisplayWidth
       - Hit Rate: format as percentage with 1 decimal (e.g. "68.4%"), null displays as "N/A"
       - Token numbers: format with commas for readability (e.g. "13,000")
       - Dollar amounts: 4 decimal places prefixed with "$" (e.g. "$0.1950")
       - Table header with ANSI bold (`\x1b[1m`) and reset (`\x1b[0m`)
       - Table border uses `+`, `-`, `|` characters

    4. `formatJson(result)` -- Returns `JSON.stringify(result, null, 2)`.

    Create `src/formatter.test.js` following existing test patterns (require node:test, describe/it, node:assert/strict).
    Test all four exported functions with the behaviors listed above.
  </action>
  <verify>
    <automated>node --test src/formatter.test.js</automated>
  </verify>
  <done>All formatter tests pass. formatTable produces a properly aligned ASCII table with dynamic column widths. formatJson produces valid JSON. CJK width calculation correctly handles Chinese characters (2 columns each).</done>
</task>

<task type="auto">
  <name>Task 2: Add ANSI color, filter summary, and empty-state handling</name>
  <files>src/formatter.js, src/formatter.test.js</files>
  <action>
    Enhance `formatTable` from Task 1:

    1. ANSI color for key metrics (per ARCHITECTURE.md Pattern 4):
       - Hit Rate >= 80%: green (`\x1b[32m`)
       - Hit Rate 50-79%: yellow (`\x1b[33m`)
       - Hit Rate < 50%: red (`\x1b[31m`)
       - Cost Saved: green if positive, red if zero/negative
       - Reset after each colored value (`\x1b[0m`)

    2. Summary line below the table:
       - If filters applied: show active filters (e.g. "Filters: project=myapp, model=sonnet")
       - Show scan timestamp as human-readable date using `new Date(result.scannedAt).toLocaleString()`

    3. Handle empty result (recordCount === 0):
       - Return "No records found" message instead of a table with all zeros

    4. Add tests for: ANSI color codes in output at different hit rate ranges, empty result message, filter summary line, timestamp formatting.
  </action>
  <verify>
    <automated>node --test src/formatter.test.js</automated>
  </verify>
  <done>Table output includes ANSI color coding for hit rate thresholds, filter summary, and timestamp. Empty results show "No records found". All tests pass.</done>
</task>

## Verification

```bash
# Run all formatter tests
node --test src/formatter.test.js

# Quick smoke test with real analyze() data (if ~/.claude/projects/ exists)
node -e "const {analyze}=require('./src/analyze'); const {formatTable}=require('./src/formatter'); analyze().then(r=>console.log(formatTable(r)))"
```

## Success Criteria

- [ ] `formatTable` produces aligned ASCII table with CJK-aware widths
- [ ] `formatJson` produces valid JSON suitable for piping
- [ ] ANSI colors applied to hit rate and cost saved
- [ ] Empty results display gracefully
- [ ] All tests pass

## Output

After completion, create `.planning/phases/03-output-cli/03-output-cli-01-SUMMARY.md`
