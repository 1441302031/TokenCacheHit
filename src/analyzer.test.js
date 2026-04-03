'use strict';

const assert = require('node:assert/strict');
const { describe, it } = require('node:test');

const {
  PRICING,
  applyFilters,
  aggregateStats,
  calcHitRate,
  estimateCostSavings,
} = require('./analyzer.js');

// ── Mock data ──────────────────────────────────────────────────────────────

function makeRecord({ model, created_at, cacheRead = 0, cacheCreation = 0, input = 0, output = 0, _file = '/tmp/project-a/session.jsonl', _line = 1, _decodedProject } = {}) {
  const rec = {
    message: { model, created_at },
    _tokens: { cacheRead, cacheCreation, input, output },
    _file,
    _line,
  };
  if (_decodedProject !== undefined) rec._decodedProject = _decodedProject;
  return rec;
}

const records = [
  makeRecord({ model: 'claude-sonnet-4-20250514', created_at: 1700000000000, cacheRead: 500, input: 1000, output: 200, cacheCreation: 100, _file: '/data/project-alpha/session.jsonl', _decodedProject: 'project-alpha' }),
  makeRecord({ model: 'claude-opus-4-20250514', created_at: 1700100000000, cacheRead: 300, input: 800, output: 150, cacheCreation: 50, _file: '/data/project-beta/session.jsonl', _decodedProject: 'project-beta' }),
  makeRecord({ model: 'claude-haiku-4-20250514', created_at: 1700200000000, cacheRead: 0, input: 400, output: 100, cacheCreation: 0, _file: '/data/project-alpha/session2.jsonl', _decodedProject: 'project-alpha' }),
  makeRecord({ model: 'claude-sonnet-4-20250514', created_at: 1700300000000, cacheRead: 200, input: 600, output: 300, cacheCreation: 80, _file: '/data/project-gamma/session.jsonl', _decodedProject: 'project-gamma' }),
];

// ── PRICING ────────────────────────────────────────────────────────────────

describe('PRICING', () => {
  it('contains sonnet entry with correct values', () => {
    assert.ok(PRICING.sonnet);
    assert.equal(PRICING.sonnet.inputPerMTok, 3.00);
    assert.equal(PRICING.sonnet.cacheReadPerMTok, 0.30);
    assert.equal(PRICING.sonnet.outputPerMTok, 15.00);
  });

  it('contains opus entry with correct values', () => {
    assert.ok(PRICING.opus);
    assert.equal(PRICING.opus.inputPerMTok, 15.00);
    assert.equal(PRICING.opus.cacheReadPerMTok, 1.50);
    assert.equal(PRICING.opus.outputPerMTok, 75.00);
  });

  it('contains haiku entry with correct values', () => {
    assert.ok(PRICING.haiku);
    assert.equal(PRICING.haiku.inputPerMTok, 0.25);
    assert.equal(PRICING.haiku.cacheReadPerMTok, 0.03);
    assert.equal(PRICING.haiku.outputPerMTok, 1.25);
  });
});

// ── applyFilters ───────────────────────────────────────────────────────────

describe('applyFilters', () => {
  it('returns all records when no filters applied', () => {
    const result = applyFilters(records, {});
    assert.equal(result.length, records.length);
  });

  it('filters by project name', () => {
    const result = applyFilters(records, { project: 'project-alpha' });
    assert.equal(result.length, 2);
    assert.ok(result.every(r => r._decodedProject === 'project-alpha'));
  });

  it('filters by project name from _file path when _decodedProject absent', () => {
    const recs = [
      makeRecord({ model: 'claude-sonnet-4-20250514', created_at: 100, input: 10, _file: '/data/my-project/session.jsonl' }),
      makeRecord({ model: 'claude-sonnet-4-20250514', created_at: 100, input: 10, _file: '/data/other-project/session.jsonl' }),
    ];
    const result = applyFilters(recs, { project: 'my-project' });
    assert.equal(result.length, 1);
  });

  it('filters by date range (from)', () => {
    const result = applyFilters(records, { from: 1700100000000 });
    assert.equal(result.length, 3);
    assert.ok(result.every(r => r.message.created_at >= 1700100000000));
  });

  it('filters by date range (to)', () => {
    const result = applyFilters(records, { to: 1700100000000 });
    assert.equal(result.length, 2);
    assert.ok(result.every(r => r.message.created_at <= 1700100000000));
  });

  it('filters by date range (from + to)', () => {
    const result = applyFilters(records, { from: 1700050000000, to: 1700150000000 });
    assert.equal(result.length, 1);
    assert.equal(result[0].message.model, 'claude-opus-4-20250514');
  });

  it('filters by model (case-insensitive substring)', () => {
    const result = applyFilters(records, { model: 'opus' });
    assert.equal(result.length, 1);
    assert.equal(result[0].message.model, 'claude-opus-4-20250514');
  });

  it('combines multiple filters', () => {
    const result = applyFilters(records, { project: 'project-alpha', model: 'sonnet' });
    assert.equal(result.length, 1);
    assert.equal(result[0].message.model, 'claude-sonnet-4-20250514');
  });
});

// ── aggregateStats ─────────────────────────────────────────────────────────

describe('aggregateStats', () => {
  it('sums tokens across records', () => {
    const stats = aggregateStats(records);
    assert.equal(stats.cacheRead, 1000);
    assert.equal(stats.cacheCreation, 230);
    assert.equal(stats.input, 2800);
    assert.equal(stats.output, 750);
    assert.equal(stats.recordCount, 4);
  });

  it('handles records with zero tokens', () => {
    const zeroRecords = [
      makeRecord({ model: 'claude-sonnet-4-20250514', created_at: 100, cacheRead: 0, input: 0, output: 0, cacheCreation: 0 }),
    ];
    const stats = aggregateStats(zeroRecords);
    assert.equal(stats.cacheRead, 0);
    assert.equal(stats.cacheCreation, 0);
    assert.equal(stats.input, 0);
    assert.equal(stats.output, 0);
    assert.equal(stats.recordCount, 1);
  });

  it('handles empty array', () => {
    const stats = aggregateStats([]);
    assert.equal(stats.recordCount, 0);
    assert.equal(stats.cacheRead, 0);
  });
});

// ── calcHitRate ────────────────────────────────────────────────────────────

describe('calcHitRate', () => {
  it('returns cacheRead/(cacheRead+input)', () => {
    const rate = calcHitRate({ cacheRead: 250, input: 750 });
    assert.equal(rate, 0.25);
  });

  it('returns null when denominator is 0 (Pitfall 1)', () => {
    const rate = calcHitRate({ cacheRead: 0, input: 0 });
    assert.equal(rate, null);
  });

  it('returns 1 when input is 0 but cacheRead > 0', () => {
    const rate = calcHitRate({ cacheRead: 500, input: 0 });
    assert.equal(rate, 1);
  });

  it('returns 0 when cacheRead is 0', () => {
    const rate = calcHitRate({ cacheRead: 0, input: 1000 });
    assert.equal(rate, 0);
  });
});

// ── estimateCostSavings ────────────────────────────────────────────────────

describe('estimateCostSavings', () => {
  it('calculates savings for sonnet model', () => {
    const stats = { cacheRead: 1000000, input: 1000000, output: 0, cacheCreation: 0, recordCount: 1 };
    const result = estimateCostSavings(stats, 'claude-sonnet-4-20250514');

    // costWithout = (1M + 1M) / 1M * 3.00 = 6.00
    // costWith = 1M/1M*3.00 + 1M/1M*0.30 = 3.30
    // saved = 6.00 - 3.30 = 2.70
    assert.equal(result.costWithoutCacheUsd, 6.00);
    assert.equal(result.costWithCacheUsd, 3.30);
    assert.equal(result.savedUsd, 2.70);
  });

  it('returns 0 savings when no cache hits', () => {
    const stats = { cacheRead: 0, input: 1000000, output: 0, cacheCreation: 0, recordCount: 1 };
    const result = estimateCostSavings(stats, 'claude-sonnet-4-20250514');
    assert.equal(result.savedUsd, 0);
    assert.equal(result.costWithoutCacheUsd, result.costWithCacheUsd);
  });

  it('matches opus pricing by model substring', () => {
    const stats = { cacheRead: 1000000, input: 0, output: 0, cacheCreation: 0, recordCount: 1 };
    const result = estimateCostSavings(stats, 'claude-opus-4-20250514');

    // costWithout = 1M/1M * 15.00 = 15.00
    // costWith = 0 + 1M/1M * 1.50 = 1.50
    // saved = 13.50
    assert.equal(result.costWithoutCacheUsd, 15.00);
    assert.equal(result.costWithCacheUsd, 1.50);
    assert.equal(result.savedUsd, 13.50);
  });

  it('falls back to sonnet for unknown model', () => {
    const stats = { cacheRead: 1000000, input: 0, output: 0, cacheCreation: 0, recordCount: 1 };
    const result = estimateCostSavings(stats, 'unknown-model-xyz');

    // Falls back to sonnet pricing
    assert.equal(result.costWithoutCacheUsd, 3.00);
    assert.equal(result.costWithCacheUsd, 0.30);
  });

  it('rounds values to 4 decimal places', () => {
    const stats = { cacheRead: 333333, input: 666667, output: 0, cacheCreation: 0, recordCount: 1 };
    const result = estimateCostSavings(stats, 'claude-haiku-4-20250514');

    // Verify values are rounded (not long floats)
    const decimals = (val) => {
      const str = val.toString();
      if (!str.includes('.')) return 0;
      return str.split('.')[1].length;
    };
    assert.ok(decimals(result.savedUsd) <= 4);
    assert.ok(decimals(result.costWithoutCacheUsd) <= 4);
    assert.ok(decimals(result.costWithCacheUsd) <= 4);
  });
});
