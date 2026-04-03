---
phase: 02-analysis-storage
plan: 02
type: execute
wave: 1
depends_on: []
files_modified:
  - src/store.js
  - src/store.test.js
autonomous: true
requirements:
  - STOR-01
user_setup: []

must_haves:
  truths:
    - "Scan results are persisted as JSON files under ~/.claude/cache-stats/ directory"
    - "Cached results can be loaded on subsequent runs for faster queries"
    - "Cache directory is created automatically if it does not exist"
    - "Corrupted or missing cache files are handled gracefully without crashing"
  artifacts:
    - path: "src/store.js"
      provides: "Read/write JSON cache files under ~/.claude/cache-stats/"
      exports: ["cacheDir", "saveCache", "loadCache", "clearCache"]
    - path: "src/store.test.js"
      provides: "Unit tests for store functions using temp directories"
      contains: "describe('store'"
  key_links:
    - from: "src/store.js"
      to: "~/.claude/cache-stats/"
      via: "fs.promises.mkdir + fs.promises.writeFile / readFile"
      pattern: "cache-stats"
    - from: "src/store.js"
      to: "os.homedir()"
      via: "cross-platform path construction (Pitfall 8)"
      pattern: "os\\.homedir|path\\.join"
---

<objective>
Create the Store module for persisting and loading cached scan results as local JSON files.

Purpose: STOR-01 — avoid re-scanning all JSONL files on every run by caching aggregated results
Output: src/store.js with cacheDir/saveCache/loadCache/clearCache, plus tests using temp directories
</objective>

<execution_context>
</execution_context>

<context>
@.planning/research/PITFALLS.md

<interfaces>
Store will be consumed by analyzer (Plan 01) in the integration layer.

Expected cache file format:
```javascript
// ~/.claude/cache-stats/{key}.json
{
  "key": "project-name",
  "timestamp": 1712102400000,
  "stats": { "cacheRead": 50000, "cacheCreation": 10000, "input": 30000, "output": 20000, "recordCount": 150 },
  "filters": { "from": null, "to": null, "model": null }
}
```
</interfaces>
</context>

<tasks>

<task type="auto" tdd="true">
  <name>Task 1: Create store.test.js with failing tests</name>
  <read_first>.planning/research/PITFALLS.md — Pitfall 8 (Windows paths), Pitfall 11 (missing files)</read_first>
  <files>src/store.test.js</files>
  <behavior>
    - Test cacheDir: returns path under os.homedir() using path.join (Windows safe)
    - Test saveCache: writes JSON file to cache directory, creates dir if missing
    - Test saveCache: file content matches saved data (JSON.parse round-trip)
    - Test loadCache: returns parsed data for existing cache file
    - Test loadCache: returns null for non-existent cache key
    - Test loadCache: returns null for corrupted JSON file (Pitfall 6 — truncated writes)
    - Test clearCache: removes cache file, subsequent loadCache returns null
    - Test clearCache: no error when clearing non-existent key
  </behavior>
  <action>
    Create src/store.test.js using Node.js built-in test runner (node:test) and assert module.
    Import from src/store.js (does not exist yet — tests will fail).
    Use os.tmpdir() + unique subdir for test isolation (not real ~/.claude/cache-stats/).
    Override cacheDir path for tests by accepting an optional baseDir parameter in each function.
  </action>
  <verify>
    <automated>cd H:/EasyProject && node --test src/store.test.js 2>&1 | tail -5</automated>
  </verify>
  <done>Test file exists, all tests fail with "Cannot find module" or similar</done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Implement src/store.js to pass all tests</name>
  <read_first>
    src/store.test.js — see exact test expectations
    .planning/research/PITFALLS.md — Pitfall 8 (Windows path handling)
  </read_first>
  <files>src/store.js</files>
  <action>
    Create src/store.js with 'use strict', zero dependencies (only fs, path, os).

    Export the following:

    1. CACHE_DIR_NAME = 'cache-stats' — constant directory name

    2. cacheDir(baseDir?) — returns the cache directory path:
       - If baseDir provided, use path.join(baseDir, CACHE_DIR_NAME)
       - Otherwise use path.join(os.homedir(), '.claude', CACHE_DIR_NAME)
       - Use path.join for cross-platform safety (Pitfall 8)

    3. async saveCache(key, data, baseDir?) — saves data to cache:
       - Sanitize key: replace any character not in [a-zA-Z0-9_-] with '_' (safe filename)
       - Ensure cacheDir exists: await fs.promises.mkdir(dir, { recursive: true })
       - Write JSON: await fs.promises.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8')
       - Return the file path written

    4. async loadCache(key, baseDir?) — loads cached data:
       - Construct file path from sanitized key
       - Try: read file, JSON.parse, return parsed object
       - Catch (ENOENT): return null (file does not exist)
       - Catch (SyntaxError or other): return null (corrupted file, Pitfall 6)

    5. async clearCache(key, baseDir?) — removes cached file:
       - Try: await fs.promises.unlink(filePath)
       - Catch (ENOENT): silently ignore (already gone)
  </action>
  <verify>
    <automated>cd H:/EasyProject && node --test src/store.test.js 2>&1 | tail -10</automated>
  </verify>
  <done>All store tests pass. Handles missing dir, corrupted files, non-existent keys gracefully.</done>
</task>

</tasks>

<verification>
- Run `node --test src/store.test.js` — all tests pass
- Verify cacheDir uses path.join (no hardcoded separators)
- Verify saveCache creates directory with recursive: true
- Verify loadCache returns null on ENOENT and SyntaxError (not throwing)
</verification>

<success_criteria>
- src/store.js exports: cacheDir, saveCache, loadCache, clearCache, CACHE_DIR_NAME
- All unit tests pass with temp directory isolation
- Cross-platform path handling (no hardcoded / or \)
- Graceful degradation on missing/corrupted cache files
</success_criteria>

<output>
After completion, create `.planning/phases/02-analysis-storage/02-analysis-storage-02-SUMMARY.md`
</output>
