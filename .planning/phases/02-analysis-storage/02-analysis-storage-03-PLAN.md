---
phase: 02-analysis-storage
plan: 03
type: execute
wave: 2
depends_on:
  - 02-analysis-storage-01
  - 02-analysis-storage-02
files_modified:
  - src/analyze.js
  - src/analyze.test.js
  - src/scanner.js
autonomous: true
requirements:
  - FILT-01
  - FILT-02
  - FILT-03
  - STAT-01
  - STAT-02
  - STAT-03
  - STOR-01
user_setup: []

must_haves:
  truths:
    - "User can run analyze() which scans all JSONL, applies filters, returns stats with hit rate and cost savings"
    - "Results are automatically cached to disk and loaded on subsequent identical queries"
    - "Project names are decoded from hashed directories via sessions-index.json (Pitfall 3)"
    - "The full pipeline (scan -> filter -> aggregate -> cache) works end-to-end"
  artifacts:
    - path: "src/analyze.js"
      provides: "Top-level analyze() function orchestrating scanner + analyzer + store"
      exports: ["analyze"]
    - path: "src/analyze.test.js"
      provides: "Integration tests with fixture JSONL files"
      contains: "describe('analyze'"
    - path: "src/scanner.js"
      provides: "Enhanced to decode project names from sessions-index.json"
  key_links:
    - from: "src/analyze.js"
      to: "src/scanner.js"
      via: "calls scanProjects() and passes records to analyzer"
      pattern: "scanProjects"
    - from: "src/analyze.js"
      to: "src/analyzer.js"
      via: "applyFilters + aggregateStats + calcHitRate + estimateCostSavings"
      pattern: "applyFilters|aggregateStats|calcHitRate|estimateCostSavings"
    - from: "src/analyze.js"
      to: "src/store.js"
      via: "loadCache before scan, saveCache after scan"
      pattern: "loadCache|saveCache"
    - from: "src/scanner.js"
      to: "sessions-index.json"
      via: "reads originalPath to decode hashed project directory names (Pitfall 3)"
      pattern: "sessions-index\\.json|originalPath"
---

<objective>
Create the integration layer that wires scanner, analyzer, and store into a single analyze() entry point, with project name decoding from sessions-index.json.

Purpose: Connect all Phase 2 modules into a working pipeline — scan, filter, aggregate, cache
Output: src/analyze.js (orchestrator), enhanced src/scanner.js (project name decoding), integration tests
</objective>

<execution_context>
@H:/EasyProject/src/reader.js
@H:/EasyProject/src/filter.js
@H:/EasyProject/src/scanner.js
</execution_context>

<context>
@.planning/research/PITFALLS.md
@.planning/phases/02-analysis-storage/02-analysis-storage-01-SUMMARY.md
@.planning/phases/02-analysis-storage/02-analysis-storage-02-SUMMARY.md

# Phase 1 modules — scanner.js needs enhancement for project name decoding
@src/scanner.js

<interfaces>
From analyzer.js (Plan 01 output):
```javascript
applyFilters(records, filters) => records[]
aggregateStats(records) => { cacheRead, cacheCreation, input, output, recordCount }
calcHitRate(stats) => number | null
estimateCostSavings(stats, modelName) => { savedUsd, costWithoutCacheUsd, costWithCacheUsd }
PRICING => { sonnet: {...}, opus: {...}, haiku: {...} }
```

From store.js (Plan 02 output):
```javascript
cacheDir(baseDir?) => string
saveCache(key, data, baseDir?) => Promise<string>
loadCache(key, baseDir?) => Promise<object | null>
clearCache(key, baseDir?) => Promise<void>
```

From scanner.js (existing):
```javascript
scanProjects(options) => async generator yielding records with { _tokens, _file, _line, message: { model, created_at }, ... }
discoverJsonlFiles(projectsDir) => async generator yielding file paths
```
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Enhance scanner.js with project name decoding (Pitfall 3)</name>
  <read_first>
    src/scanner.js — current implementation
    .planning/research/PITFALLS.md Pitfall 3 — sessions-index.json decoding
    .planning/research/PITFALLS.md Pitfall 11 — sessions-index.json may not exist
  </read_first>
  <files>src/scanner.js</files>
  <action>
    Modify src/scanner.js to add project name decoding:

    1. Add a new exported function: async getProjectName(dirPath)
       - Try reading path.join(dirPath, 'sessions-index.json')
       - If file exists and has originalPath, return path.basename(originalPath)
       - If file does not exist (Pitfall 11) or parse fails, return the directory basename as fallback
       - Use try/catch around the entire block

    2. Modify scanProjects() to attach _decodedProject to each yielded record:
       - Before the inner loop, call await getProjectName(dirPath) once per project directory
       - Attach record._decodedProject = projectName to every yielded record
       - This enables analyzer.applyFilters to match by decoded project name

    3. Export getProjectName from the module
  </action>
  <verify>
    <automated>cd H:/EasyProject && node -e "const s = require('./src/scanner'); console.log(typeof s.getProjectName)"</automated>
  </verify>
  <done>scanner.js exports getProjectName. scanProjects records include _decodedProject field.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Create analyze.test.js with integration tests</name>
  <read_first>
    src/analyzer.js — available functions
    src/store.js — available functions
    src/scanner.js — enhanced with getProjectName
  </read_first>
  <files>src/analyze.test.js, test/fixtures/sample-session.jsonl</files>
  <behavior>
    - Test analyze() with fixture JSONL: returns stats object with hit rate and cost savings
    - Test analyze() with project filter: only returns matching project data
    - Test analyze() with model filter: only returns matching model data
    - Test analyze() with date range filter: only returns records in range
    - Test analyze() caching: first call scans files, second call loads from cache
    - Test analyze() with empty directory: returns zero stats, no crash
    - Test fixture: create test/fixtures/sample-session.jsonl with 3 assistant records + 1 user record
  </behavior>
  <action>
    Create test/fixtures/sample-session.jsonl with sample data:
    - Line 1: type=user message (should be filtered out)
    - Line 2: type=assistant, model=claude-sonnet-4-20250514, cache_read=5000, input=2000, output=1000
    - Line 3: type=assistant, model=claude-sonnet-4-20250514, cache_read=0, input=3000, output=500 (no cache hit)
    - Line 4: type=assistant, model=claude-opus-4-20250514, cache_read=8000, input=1000, output=2000
    - Each line: {"type":"assistant","message":{"model":"...","created_at":1712102400},"usage":{"cache_read_input_tokens":5000,...}}

    Create src/analyze.test.js that imports from src/analyze.js (does not exist yet).
  </action>
  <verify>
    <automated>cd H:/EasyProject && node --test src/analyze.test.js 2>&1 | tail -5</automated>
  </verify>
  <done>Test file and fixture exist. Tests fail because src/analyze.js does not exist.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 3: Implement src/analyze.js to pass all tests</name>
  <read_first>
    src/analyze.test.js — exact test expectations
    src/analyzer.js — filter/aggregate/cost functions
    src/store.js — cache read/write functions
    src/scanner.js — scanProjects with _decodedProject
  </read_first>
  <files>src/analyze.js</files>
  <action>
    Create src/analyze.js with 'use strict'.

    Dependencies: require('./scanner'), require('./analyzer'), require('./store').

    Export a single async function: analyze(filters, options)

    Pipeline:
    1. Generate cache key from filters: JSON.stringify(filters || {})
    2. Try loadCache(key) — if found and not stale, return cached result
    3. If no cache hit:
       a. Call scanProjects(options) — collect all records into array
       b. Call applyFilters(records, filters) — get filtered records
       c. Call aggregateStats(filteredRecords) — get aggregated stats
       d. Call calcHitRate(stats) — get hitRate (number | null)
       e. Call estimateCostSavings(stats, primaryModel) — get cost savings
          - primaryModel: use the most common model in filtered records, or 'sonnet' as default
       f. Build result object: { stats, hitRate, costSavings, filters, recordCount, scannedAt: Date.now() }
       g. Call saveCache(key, result) — persist for next run
       h. Return result
    4. Handle errors gracefully — if scanProjects throws (e.g., no projects dir), return empty stats

    options.projectsDir — pass through to scanProjects for testing with fixture directories.
    options.baseDir — pass through to store functions for test isolation.

    The function signature: async function analyze(filters = {}, options = {})
    Returns: { stats, hitRate, costSavings, filters, recordCount, scannedAt, fromCache: boolean }
  </action>
  <verify>
    <automated>cd H:/EasyProject && node --test src/analyze.test.js 2>&1 | tail -10</automated>
  </verify>
  <done>All integration tests pass. analyze() returns correct stats with hit rate and cost savings.</done>
</task>

</tasks>

<verification>
- Run `node --test src/analyze.test.js` — all tests pass
- Run `node --test` — all tests across all modules pass
- Verify analyze() returns object with: stats, hitRate, costSavings, recordCount, fromCache
- Verify caching works: second call with same filters returns fromCache: true
- Verify project name decoding: fixture dir basename used when no sessions-index.json
</verification>

<success_criteria>
- src/analyze.js exports analyze(filters, options) function
- Pipeline works: scan -> filter -> aggregate -> cache
- Project name decoding via sessions-index.json with fallback (Pitfall 3 + 11)
- All integration tests pass
- Existing Phase 1 tests still pass after scanner.js modification
</success_criteria>

<output>
After completion, create `.planning/phases/02-analysis-storage/02-analysis-storage-03-SUMMARY.md`
</output>
