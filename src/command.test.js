'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');

const { runCacheStats } = require('../src/command');

/**
 * Create a mock writable stream that collects chunks into an array.
 */
function mockWriter() {
  const chunks = [];
  return {
    write(chunk) { chunks.push(chunk); return true; },
    output() { return chunks.join(''); },
  };
}

/**
 * Create a temporary project directory with the sample fixture JSONL file.
 * Returns { projectsDir, baseDir, tmpDir } for test isolation.
 */
function createTestProject(projectName) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'command-test-'));
  const projectsDir = path.join(tmpDir, 'projects');
  const projDir = path.join(projectsDir, projectName);
  fs.mkdirSync(projDir, { recursive: true });

  const fixtureSrc = path.join(__dirname, '..', 'test', 'fixtures', 'sample-session.jsonl');
  fs.copyFileSync(fixtureSrc, path.join(projDir, 'session-01.jsonl'));

  return { projectsDir, baseDir: path.join(tmpDir, 'cache-root'), tmpDir };
}

describe('runCacheStats', () => {
  let projectsDir;
  let baseDir;
  let tmpDir;

  before(() => {
    const res = createTestProject('test-project');
    projectsDir = res.projectsDir;
    baseDir = res.baseDir;
    tmpDir = res.tmpDir;
  });

  after(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('returns 0 for --help', async () => {
    const stdout = mockWriter();
    const code = await runCacheStats(['--help'], { stdout });
    assert.equal(code, 0);
    assert.ok(stdout.output().includes('cache-stats'));
  });

  it('returns 0 with no args (uses fixture projectsDir)', async () => {
    const stdout = mockWriter();
    const code = await runCacheStats([], { projectsDir, baseDir, stdout });
    assert.equal(code, 0);
  });

  it('outputs valid JSON with --json flag', async () => {
    const stdout = mockWriter();
    const code = await runCacheStats(['--json'], { projectsDir, baseDir, stdout });
    assert.equal(code, 0);

    const output = stdout.output();
    const parsed = JSON.parse(output);
    assert.ok(parsed.stats, 'JSON output should have stats');
    assert.equal(typeof parsed.recordCount, 'number');
  });

  it('returns 0 with --project filter', async () => {
    const stdout = mockWriter();
    const code = await runCacheStats(['--project', 'test'], { projectsDir, baseDir, stdout });
    assert.equal(code, 0);
  });

  it('returns 0 with --from date filter', async () => {
    const stdout = mockWriter();
    const code = await runCacheStats(['--from', '2026-01-01'], { projectsDir, baseDir, stdout });
    assert.equal(code, 0);
  });

  it('returns 1 for unknown flag', async () => {
    const stderr = mockWriter();
    const code = await runCacheStats(['--bad-flag'], { stderr });
    assert.equal(code, 1);
    assert.ok(stderr.output().includes('Unknown flag'), 'stderr should mention unknown flag');
  });

  it('returns 1 for invalid date', async () => {
    const stderr = mockWriter();
    const stdout = mockWriter();
    const code = await runCacheStats(['--from', 'not-a-date'], { projectsDir, baseDir, stdout, stderr });
    assert.equal(code, 1);
    assert.ok(stderr.output().includes('Invalid date'), 'stderr should mention invalid date');
  });
});
