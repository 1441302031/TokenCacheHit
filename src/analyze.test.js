'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');

const { analyze } = require('../src/analyze');

/**
 * Create a temporary project directory with the sample fixture JSONL file.
 * Returns { projectsDir, baseDir } for test isolation.
 */
function createTestProject(projectName) {
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'analyze-test-'));
  const projectsDir = path.join(tmpBase, 'projects');
  const projDir = path.join(projectsDir, projectName);
  fs.mkdirSync(projDir, { recursive: true });

  const fixtureSrc = path.join(__dirname, '..', 'test', 'fixtures', 'sample-session.jsonl');
  fs.copyFileSync(fixtureSrc, path.join(projDir, 'session-01.jsonl'));

  return { projectsDir, baseDir: path.join(tmpBase, 'cache-root') };
}

describe('analyze', () => {
  let tmpBase;
  let projectsDir;
  let baseDir;

  before(() => {
    const projectName = 'my-test-project';
    const res = createTestProject(projectName);
    projectsDir = res.projectsDir;
    baseDir = res.baseDir;
    tmpBase = path.dirname(projectsDir);
  });

  after(() => {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  });

  it('returns stats with hit rate and cost savings for fixture data', async () => {
    const result = await analyze({}, { projectsDir, baseDir });

    assert.ok(result.stats, 'should have stats');
    assert.equal(typeof result.hitRate, 'number');
    assert.ok(result.costSavings, 'should have costSavings');
    assert.equal(result.fromCache, false);
    assert.equal(result.recordCount, 3); // 3 assistant records (user + sidechain filtered out)

    // Verify token aggregation: cacheRead=5000+0+8000=13000, input=2000+3000+1000=6000, output=1000+500+2000=3500
    assert.equal(result.stats.cacheRead, 13000);
    assert.equal(result.stats.input, 6000);
    assert.equal(result.stats.output, 3500);

    // Verify hitRate calculation
    assert.ok(Math.abs(result.hitRate - 13000 / (13000 + 6000)) < 1e-10);

    // Verify costSavings structure
    assert.equal(typeof result.costSavings.savedUsd, 'number');
    assert.equal(typeof result.costSavings.costWithoutCacheUsd, 'number');
    assert.equal(typeof result.costSavings.costWithCacheUsd, 'number');
  });

  it('filters by project name', async () => {
    const result = await analyze({ project: 'my-test-project' }, { projectsDir, baseDir });

    assert.equal(result.recordCount, 3);
    assert.equal(result.fromCache, false);
  });

  it('filters by model (case-insensitive substring)', async () => {
    const result = await analyze({ model: 'opus' }, { projectsDir, baseDir });

    // Only line 5 is opus
    assert.equal(result.recordCount, 1);
    assert.equal(result.stats.cacheRead, 8000);
    assert.equal(result.stats.input, 1000);
  });

  it('filters by date range', async () => {
    const result = await analyze({ from: 1712102500, to: 1712102600 }, { projectsDir, baseDir });

    // Lines 3 and 5 fall in range [1712102500, 1712102600]
    assert.equal(result.recordCount, 2);
  });

  it('returns fromCache=true on second call with same filters', async () => {
    // Use a unique filter to avoid collision with earlier tests
    const filters = { model: 'cache-test-model' };

    // First call: scans files
    const first = await analyze(filters, { projectsDir, baseDir });
    assert.equal(first.fromCache, false);

    // Second call: loads from cache
    const second = await analyze(filters, { projectsDir, baseDir });
    assert.equal(second.fromCache, true);
    assert.equal(second.recordCount, first.recordCount);
  });

  it('returns empty stats for empty directory', async () => {
    const emptyProjects = fs.mkdtempSync(path.join(os.tmpdir(), 'analyze-empty-'));
    const emptyBase = path.join(emptyProjects, 'cache');
    fs.mkdirSync(path.join(emptyProjects, 'empty-proj'));

    try {
      const result = await analyze({}, { projectsDir: emptyProjects, baseDir: emptyBase });
      assert.equal(result.recordCount, 0);
      assert.equal(result.stats.cacheRead, 0);
      assert.equal(result.stats.input, 0);
      assert.equal(result.fromCache, false);
    } finally {
      fs.rmSync(emptyProjects, { recursive: true, force: true });
    }
  });
});
