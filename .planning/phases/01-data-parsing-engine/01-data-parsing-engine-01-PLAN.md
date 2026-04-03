---
phase: 01-data-parsing-engine
plan: "01"
type: execute
wave: 1
depends_on: []
files_modified:
  - src/reader.js
  - src/filter.js
  - test/reader.test.js
  - test/filter.test.js
autonomous: true
requirements:
  - DATA-02
  - DATA-03
  - DATA-04

must_haves:
  truths:
    - "Tool reads JSONL files line by line without loading entire file into memory"
    - "Malformed or truncated JSON lines are skipped without crashing"
    - "Only assistant-type records with usage data pass through the filter"
    - "Cache token fields that are null are safely treated as 0"
    - "Records marked isSidechain=true or isMeta=true are excluded from results"
  artifacts:
    - path: "src/reader.js"
      provides: "Streaming JSONL file reader using readline + createReadStream"
      exports: ["readJsonl"]
    - path: "src/filter.js"
      provides: "Record filtering and safe token extraction"
      exports: ["shouldIncludeRecord", "extractTokens"]
    - path: "test/reader.test.js"
      provides: "Tests for JSONL reader (valid lines, malformed lines, empty lines)"
    - path: "test/filter.test.js"
      provides: "Tests for record filter (type check, null handling, sidechain/meta filtering)"
  key_links:
    - from: "src/reader.js"
      to: "JSON.parse"
      via: "try/catch around each line parse"
      pattern: "try.*JSON\\.parse.*catch"
    - from: "src/filter.js"
      to: "usage fields"
      via: "nullish coalescing ?? 0"
      pattern: "\\?\\? 0"
    - from: "src/filter.js"
      to: "record.type"
      via: "strict equality check === 'assistant'"
      pattern: "=== 'assistant'"
---

<objective>
Create the core data parsing modules: a streaming JSONL reader and a record filter with null-safe token extraction.

Purpose: Phase 1 foundation -- all subsequent phases depend on reliable JSONL parsing. These two modules handle every pitfall identified in research (null fields, mixed line types, truncated lines, sidechain/meta pollution).

Output: src/reader.js (streaming JSONL reader), src/filter.js (record filter + token extractor), plus tests for both.
</objective>

<execution_context>
@H:/EasyProject/.planning/research/ARCHITECTURE.md
@H:/EasyProject/.planning/research/PITFALLS.md
</execution_context>

<context>
@H:/EasyProject/.planning/REQUIREMENTS.md
@H:/EasyProject/.planning/research/SUMMARY.md
@H:/EasyProject/CLAUDE.md

# Architecture reference: Pattern 1 (流式逐行解析) from ARCHITECTURE.md
# Key pitfalls addressed:
#   Pitfall 1: cache fields are null, not 0 -- use ?? 0
#   Pitfall 2: only type:'assistant' lines have usage
#   Pitfall 6: truncated last line -- try/catch
#   Pitfall 12: isSidechain/isMeta pollution -- filter out
</context>

<tasks>

<task type="auto">
  <name>Task 1: Create streaming JSONL reader module</name>
  <files>src/reader.js, test/reader.test.js</files>
  <read_first>
    H:/EasyProject/CLAUDE.md
    H:/EasyProject/.planning/research/ARCHITECTURE.md
  </read_first>
  <action>
    Create src/reader.js exporting an async generator function `readJsonl(filePath)` that:

    1. Uses `fs.createReadStream` with `encoding: 'utf-8'` and `readline.createInterface` with `crlfDelay: Infinity`
    2. Iterates lines with `for await (const line of rl)`
    3. Skips empty/whitespace-only lines (`if (!line.trim()) continue`)
    4. Wraps `JSON.parse(line)` in try/catch -- on failure, increments a skipped counter and continues (handles truncated lines per Pitfall 6)
    5. Yields objects with shape `{ data: parsedObject, line: lineNumber, file: filePath }`

    Module format: CommonJS (`const fs = require('fs')` etc.), zero dependencies.

    Also create test/reader.test.js using Node.js built-in test runner (`node:test`):
    - Test: reads valid JSONL file, yields all parsed objects
    - Test: skips malformed JSON lines without throwing
    - Test: skips empty lines
    - Test: yields correct line numbers
    - Test: handles file with trailing truncated line

    Use `os.tmpdir()` for test fixture files, clean up after tests.
  </action>
  <verify>
    <automated>node --test test/reader.test.js</automated>
  </verify>
  <done>
    - readJsonl is an async generator that yields { data, line, file } for each valid JSON line
    - Malformed lines are silently skipped (no throw)
    - All reader tests pass
  </done>
</task>

<task type="auto">
  <name>Task 2: Create record filter and safe token extractor</name>
  <files>src/filter.js, test/filter.test.js</files>
  <read_first>
    H:/EasyProject/CLAUDE.md
    H:/EasyProject/.planning/research/PITFALLS.md
  </read_first>
  <action>
    Create src/filter.js exporting two functions:

    1. `shouldIncludeRecord(record)` -- returns boolean:
       - false if record.type !== 'assistant' (Pitfall 2)
       - false if record.isMeta === true (Pitfall 12)
       - false if record.isSidechain === true (Pitfall 12)
       - false if record.usage is undefined or not an object
       - true otherwise

    2. `extractTokens(usage)` -- returns object with safe numeric values:
       - cacheRead: usage.cache_read_input_tokens ?? 0 (Pitfall 1)
       - cacheCreation: usage.cache_creation_input_tokens ?? 0 (Pitfall 1)
       - input: usage.input_tokens ?? 0
       - output: usage.output_tokens ?? 0
       - All fields default to 0 via nullish coalescing

    Module format: CommonJS, zero dependencies.

    Also create test/filter.test.js using Node.js built-in test runner:
    - Test: assistant record with usage passes filter
    - Test: user record fails filter
    - Test: assistant with isMeta=true fails filter
    - Test: assistant with isSidechain=true fails filter
    - Test: extractTokens returns correct values for normal usage
    - Test: extractTokens converts null cache fields to 0
    - Test: extractTokens handles all-null usage object
  </action>
  <verify>
    <automated>node --test test/filter.test.js</automated>
  </verify>
  <done>
    - shouldIncludeRecord correctly filters by type, isMeta, isSidechain
    - extractTokens never returns null, all fields are numbers >= 0
    - All filter tests pass
  </done>
</task>

</tasks>

<verification>
After both tasks complete:
1. Run `node --test test/reader.test.js test/filter.test.js` -- all tests pass
2. Verify src/reader.js exports readJsonl via `node -e "const r = require('./src/reader'); console.log(typeof r.readJsonl)"` outputs "AsyncFunction" or "AsyncGeneratorFunction"
3. Verify src/filter.js exports shouldIncludeRecord and extractTokens via `node -e "const f = require('./src/filter'); console.log(typeof f.shouldIncludeRecord, typeof f.extractTokens)"` outputs "function function"
</verification>

<success_criteria>
- src/reader.js exists and exports readJsonl async generator
- src/filter.js exists and exports shouldIncludeRecord and extractTokens
- test/reader.test.js and test/filter.test.js exist and all tests pass
- All null cache fields are safely handled as 0 (Pitfall 1)
- Only assistant records with usage data pass filter (Pitfall 2)
- Truncated/malformed JSON lines are skipped (Pitfall 6)
- isSidechain and isMeta records are excluded (Pitfall 12)
</success_criteria>

<output>
After completion, create .planning/phases/01-data-parsing-engine/01-data-parsing-engine-01-SUMMARY.md
</output>
