---
phase: 02-analysis-storage
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - src/analyzer.js
  - src/analyzer.test.js
autonomous: true
requirements:
  - FILT-01
  - FILT-02
  - FILT-03
  - STAT-01
  - STAT-02
  - STAT-03
user_setup: []

must_haves:
  truths:
    - "User can filter records by project name (decoded from hashed directory via sessions-index.json)"
    - "User can filter records by date range (--from / --to timestamps)"
    - "User can filter records by model name (extracted from message.model)"
    - "User sees cache hit rate as cache_read / (cache_read + input), division-by-zero returns null"
    - "User sees total token counts (cacheRead, cacheCreation, input, output) aggregated across filtered records"
    - "User sees estimated cost savings based on Anthropic pricing table"
  artifacts:
    - path: "src/analyzer.js"
      provides: "Filter functions, aggregation, hit rate calculation, cost estimation"
      exports: ["applyFilters", "aggregateStats", "calcHitRate", "estimateCostSavings", "PRICING"]
    - path: "src/analyzer.test.js"
      provides: "Unit tests for all analyzer functions"
      contains: "describe('analyzer'"
  key_links:
    - from: "src/analyzer.js"
      to: "src/scanner.js"
      via: "accepts records with _tokens, _file, message.model, message.created_at fields"
      pattern: "record\\._tokens|record\\.message\\.(model|created_at)"
    - from: "src/analyzer.js"
      to: "src/filter.js"
      via: "reuses extractTokens output shape {cacheRead, cacheCreation, input, output}"
      pattern: "cacheRead|cacheCreation"
---

<objective>
Create the Analyzer module that filters scanned records by project/date/model and aggregates token statistics with hit rate and cost savings calculation.

Purpose: Phase 2 core business logic — transforms raw JSONL records into actionable cache statistics
Output: src/analyzer.js with filter + aggregate + hit rate + cost functions, plus comprehensive tests
</objective>

<execution_context>
@H:/EasyProject/src/reader.js
@H:/EasyProject/src/filter.js
@H:/EasyProject/src/scanner.js
</execution_context>

<context>
@.planning/REQUIREMENTS.md
@.planning/research/PITFALLS.md
@.planning/research/FEATURES.md

# Phase 1 output — these modules define the data shape this analyzer consumes
@src/reader.js
@src/filter.js
@src/scanner.js

<interfaces>
From src/filter.js — token shape the analyzer receives:
```javascript
// extractTokens returns:
{ cacheRead: number, cacheCreation: number, input: number, output: number }
```

From src/scanner.js — record shape yielded by scanProjects:
```javascript
// Each record has:
{
  type: 'assistant',
  message: { model: 'claude-sonnet-4-20250514', usage: { ... } },
  _tokens: { cacheRead, cacheCreation, input, output },  // from extractTokens
  _file: '/absolute/path/to/session.jsonl',
  _line: 42,
  // ... other fields
}
```
</interfaces>
</context>

<tasks>

<task type="auto" tdd="true">
  <name>Task 1: Create analyzer.test.js with failing tests</name>
  <read_first>src/filter.js — verify extractTokens output shape</read_first>
  <files>src/analyzer.test.js</files>
  <behavior>
    - Test applyFilters: filters by project name (decoded from sessions-index.json), by date range, by model
    - Test applyFilters: returns all records when no filters applied
    - Test aggregateStats: sums cacheRead/cacheCreation/input/output across records
    - Test aggregateStats: handles records with zero tokens
    - Test calcHitRate: returns cacheRead/(cacheRead+input) for valid data
    - Test calcHitRate: returns null when denominator is 0 (Pitfall 1 — division by zero)
    - Test estimateCostSavings: calculates savings using pricing table for known model
    - Test estimateCostSavings: returns 0 when no cache hits
    - Test PRICING: contains entries for claude-sonnet-4-20250514, claude-opus-4-20250514, claude-haiku-4-20250514
  </behavior>
  <action>
    Create src/analyzer.test.js using Node.js built-in test runner (node:test) and assert module.
    Import from src/analyzer.js (does not exist yet — tests will fail).
    Use descriptive test names matching the behavior list above.
    Mock records with shape: { message: { model, created_at }, _tokens: { cacheRead, cacheCreation, input, output }, _file, _line }.
  </action>
  <verify>
    <automated>cd H:/EasyProject && node --test src/analyzer.test.js 2>&1 | tail -5</automated>
  </verify>
  <done>Test file exists, all tests fail with "Cannot find module" or similar</done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Implement src/analyzer.js to pass all tests</name>
  <read_first>
    src/analyzer.test.js — see exact test expectations
    src/filter.js — extractTokens output shape
    .planning/research/FEATURES.md lines 13-17 — pricing table values
    .planning/research/PITFALLS.md — Pitfall 1 (null), Pitfall 3 (hash dirs), Pitfall 7 (ephemeral), Pitfall 11 (missing sessions-index)
  </read_first>
  <files>src/analyzer.js</files>
  <action>
    Create src/analyzer.js with 'use strict', zero dependencies (only fs, path built-ins).

    Export the following functions:

    1. PRICING — constant object mapping model substring to { inputPerMTok, cacheReadPerMTok, outputPerMTok }:
       - 'sonnet': { inputPerMTok: 3.00, cacheReadPerMTok: 0.30, outputPerMTok: 15.00 }
       - 'opus':   { inputPerMTok: 15.00, cacheReadPerMTok: 1.50, outputPerMTok: 75.00 }
       - 'haiku':  { inputPerMTok: 0.25, cacheReadPerMTok: 0.03, outputPerMTok: 1.25 }

    2. applyFilters(records, filters) — returns filtered array:
       - filters.project: string — match against record._decodedProject (if present) or extract from _file path (parent directory basename)
       - filters.from: number (epoch ms) — keep records where record.message.created_at >= from
       - filters.to: number (epoch ms) — keep records where record.message.created_at <= to
       - filters.model: string — substring match against record.message.model (case-insensitive)
       - When a filter key is undefined/null, skip that filter (pass all)

    3. aggregateStats(records) — returns { cacheRead, cacheCreation, input, output, recordCount }:
       - Sum _tokens.cacheRead, _tokens.cacheCreation, _tokens.input, _tokens.output across all records
       - recordCount = records.length
       - Use += with each value (already number from extractTokens ?? 0)

    4. calcHitRate(stats) — returns number | null:
       - denominator = stats.cacheRead + stats.input
       - If denominator === 0, return null (Pitfall 1 — avoid NaN/Infinity)
       - Otherwise return stats.cacheRead / denominator

    5. estimateCostSavings(stats, modelName) — returns { savedUsd, costWithoutCacheUsd, costWithCacheUsd }:
       - Look up pricing by checking which PRICING key is a substring of modelName (lowercase)
       - If no match, default to sonnet pricing
       - costWithoutCacheUsd = (stats.cacheRead + stats.input) / 1_000_000 * pricing.inputPerMTok
       - costWithCacheUsd = stats.input / 1_000_000 * pricing.inputPerMTok + stats.cacheRead / 1_000_000 * pricing.cacheReadPerMTok
       - savedUsd = costWithoutCacheUsd - costWithCacheUsd
       - Round all values to 4 decimal places

    Pitfall 7 note: Do NOT use ephemeral_1h/ephemeral_5m sub-fields. Only use cacheCreation (from cache_creation_input_tokens). Add comment referencing Pitfall 7.
  </action>
  <verify>
    <automated>cd H:/EasyProject && node --test src/analyzer.test.js 2>&1 | tail -10</automated>
  </verify>
  <done>All analyzer tests pass. PRICING table matches Anthropic pricing. Division by zero returns null.</done>
</task>

</tasks>

<verification>
- Run `node --test src/analyzer.test.js` — all tests pass
- Verify PRICING contains correct values: sonnet $3/$0.30/$15, opus $15/$1.50/$75, haiku $0.25/$0.03/$1.25
- Verify calcHitRate returns null when cacheRead + input === 0
- Verify applyFilters with empty filters returns all records
</verification>

<success_criteria>
- src/analyzer.js exports: applyFilters, aggregateStats, calcHitRate, estimateCostSavings, PRICING
- All unit tests pass
- Handles edge cases: zero denominators, empty records, missing model, unknown model pricing fallback
- Cost savings calculation matches: saved = (cacheRead tokens) * (input_price - cache_read_price) / 1M
</success_criteria>

<output>
After completion, create `.planning/phases/02-analysis-storage/02-analysis-storage-01-SUMMARY.md`
</output>
