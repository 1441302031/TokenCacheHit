---
phase: 01-data-parsing-engine
plan: "02"
type: execute
wave: 2
depends_on:
  - 01-data-parsing-engine-01
files_modified:
  - src/scanner.js
  - test/scanner.test.js
autonomous: true
requirements:
  - DATA-01
  - DATA-02
  - DATA-03
  - DATA-04

must_haves:
  truths:
    - "Scanner discovers all JSONL files under ~/.claude/projects/ directory tree"
    - "Scanner yields parsed and filtered records from all discovered files"
    - "Scanner uses readJsonl for streaming reads and shouldIncludeRecord + extractTokens for safe extraction"
    - "Scanner handles missing or inaccessible directories gracefully without crashing"
  artifacts:
    - path: "src/scanner.js"
      provides: "Directory scanner that discovers JSONL files and yields filtered token records"
      exports: ["scanProjects", "discoverJsonlFiles"]
    - path: "test/scanner.test.js"
      provides: "Tests for scanner (directory discovery, record yielding, error handling)"
  key_links:
    - from: "src/scanner.js"
      to: "src/reader.js"
      via: "require('./reader').readJsonl"
      pattern: "require.*reader.*readJsonl"
    - from: "src/scanner.js"
      to: "src/filter.js"
      via: "require('./filter').shouldIncludeRecord, extractTokens"
      pattern: "require.*filter"
    - from: "src/scanner.js"
      to: "~/.claude/projects/"
      via: "path.join(os.homedir(), '.claude', 'projects')"
      pattern: "os\\.homedir.*\\.claude.*projects"
---

<objective>
Create the Scanner module that discovers JSONL files under ~/.claude/projects/ and yields filtered, safe token records.

Purpose: Scanner is the orchestration layer that connects directory discovery with the reader (Plan 01) and filter (Plan 01) modules. It fulfills DATA-01 (read JSONL files from ~/.claude/projects/) and composes DATA-02, DATA-03, DATA-04 from Plan 01's primitives.

Output: src/scanner.js (directory walker + record yielder), test/scanner.test.js (integration tests).
</objective>

<execution_context>
@H:/EasyProject/.planning/research/ARCHITECTURE.md
@H:/EasyProject/.planning/research/PITFALLS.md
</execution_context>

<context>
@H:/EasyProject/.planning/REQUIREMENTS.md
@H:/EasyProject/CLAUDE.md

# Depends on Plan 01 output:
@H:/EasyProject/src/reader.js
@H:/EasyProject/src/filter.js

# Architecture reference: Scanner component from ARCHITECTURE.md
# Scanner responsibility: "遍历 ~/.claude/projects/ 目录结构，按条件筛选文件路径，调用 File Reader"
# Pitfall 8: Use path.join + os.homedir() for Windows compatibility
# Pitfall 11: sessions-index.json may not exist -- graceful fallback
</context>

<tasks>

<task type="auto">
  <name>Task 1: Create directory scanner and record yielder</name>
  <files>src/scanner.js, test/scanner.test.js</files>
  <read_first>
    H:/EasyProject/src/reader.js
    H:/EasyProject/src/filter.js
    H:/EasyProject/CLAUDE.md
    H:/EasyProject/.planning/research/ARCHITECTURE.md
    H:/EasyProject/.planning/research/PITFALLS.md
  </read_first>
  <action>
    Create src/scanner.js with two exported functions:

    1. `discoverJsonlFiles(projectsDir)` -- async generator:
       - Uses `fs.promises.readdir(projectsDir, { withFileTypes: true })` to list subdirectories
       - For each subdirectory, reads its contents looking for `.jsonl` files
       - Yields absolute file paths of all discovered JSONL files
       - Skips entries that are not directories
       - Handles ENOENT and EACCES errors on the projectsDir gracefully (logs warning, yields nothing)

    2. `scanProjects(options)` -- async generator, main entry point:
       - Default projectsDir: `path.join(os.homedir(), '.claude', 'projects')` (Pitfall 8: Windows-safe)
       - Accepts optional `options.projectsDir` override for testing
       - Iterates over `discoverJsonlFiles(options.projectsDir || defaultDir)`
       - For each JSONL file, calls `readJsonl(filePath)` from src/reader.js
       - For each yielded record, checks `shouldIncludeRecord(record.data)` from src/filter.js
       - If record passes filter, yields `{ ...record.data, _tokens: extractTokens(record.data.usage), _file: record.file, _line: record.line }`
       - The `_tokens` field contains the safe numeric token values from extractTokens

    Module format: CommonJS (`const fs = require('fs')` etc.), zero external dependencies.
    Imports from sibling modules: `const { readJsonl } = require('./reader')`, `const { shouldIncludeRecord, extractTokens } = require('./filter')`.

    Also create test/scanner.test.js using Node.js built-in test runner:
    - Test: discovers JSONL files in a mock directory structure (create temp dirs with .jsonl files)
    - Test: yields only filtered records (mix of assistant, user, sidechain records)
    - Test: handles non-existent projectsDir without throwing
    - Test: handles empty projects directory
    - Test: records include _tokens with safe numeric values

    Use `os.tmpdir()` for test fixtures, create nested directory structure mimicking ~/.claude/projects/{project}/{session}.jsonl.
    Clean up temp files after tests using `fs.promises.rm(tmpDir, { recursive: true, force: true })`.
  </action>
  <verify>
    <automated>node --test test/scanner.test.js</automated>
  </verify>
  <done>
    - discoverJsonlFiles yields all .jsonl paths under a directory tree
    - scanProjects yields filtered records with safe _tokens field
    - Non-existent or inaccessible directories handled gracefully
    - All scanner tests pass
    - DATA-01, DATA-02, DATA-03, DATA-04 are all satisfied by the composed pipeline
  </done>
</task>

</tasks>

<verification>
After task completes:
1. Run `node --test test/scanner.test.js` -- all tests pass
2. Run full test suite: `node --test test/reader.test.js test/filter.test.js test/scanner.test.js` -- all pass
3. Verify scanner.js exports via `node -e "const s = require('./src/scanner'); console.log(typeof s.scanProjects, typeof s.discoverJsonlFiles)"` outputs "function function"
</verification>

<success_criteria>
- src/scanner.js exists and exports scanProjects and discoverJsonlFiles
- test/scanner.test.js exists and all tests pass
- Full test suite (reader + filter + scanner) passes
- Scanner composes reader + filter to fulfill all DATA requirements
- Windows path handling via path.join + os.homedir()
- Graceful error handling for missing/inaccessible directories
</success_criteria>

<output>
After completion, create .planning/phases/01-data-parsing-engine/01-data-parsing-engine-02-SUMMARY.md
</output>
