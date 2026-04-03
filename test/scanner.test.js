'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { scanProjects, discoverJsonlFiles } = require('../src/scanner');

function createMockProjectDir() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scanner-test-'));

  // 模拟 ~/.claude/projects/{project}/{session}.jsonl 结构
  const project1 = path.join(tmpDir, 'project-alpha');
  const project2 = path.join(tmpDir, 'project-beta');
  fs.mkdirSync(project1);
  fs.mkdirSync(project2);

  // project-alpha: 包含 assistant、user、sidechain 记录
  fs.writeFileSync(
    path.join(project1, 'session-01.jsonl'),
    [
      '{"type":"user","content":"hello"}',
      '{"type":"assistant","usage":{"input_tokens":100,"cache_read_input_tokens":50,"cache_creation_input_tokens":10,"output_tokens":20}}',
      '{"type":"assistant","isSidechain":true,"usage":{"input_tokens":200}}',
      '{"type":"assistant","isMeta":true,"usage":{"input_tokens":300}}',
      '{"type":"assistant","usage":{"input_tokens":50,"cache_read_input_tokens":null,"cache_creation_input_tokens":null,"output_tokens":10}}',
    ].join('\n') + '\n',
    'utf-8'
  );

  // project-beta: 只有 assistant 记录
  fs.writeFileSync(
    path.join(project2, 'session-02.jsonl'),
    '{"type":"assistant","usage":{"input_tokens":500,"cache_read_input_tokens":1000,"cache_creation_input_tokens":0,"output_tokens":100}}\n',
    'utf-8'
  );

  return tmpDir;
}

describe('discoverJsonlFiles', () => {
  let tmpDir;

  before(() => {
    tmpDir = createMockProjectDir();
  });

  after(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('discovers all JSONL files in nested project directories', async () => {
    const files = [];
    for await (const f of discoverJsonlFiles(tmpDir)) {
      files.push(f);
    }

    assert.equal(files.length, 2);
    assert.ok(files.some(f => f.includes('session-01.jsonl')));
    assert.ok(files.some(f => f.includes('session-02.jsonl')));
  });

  it('handles non-existent directory without throwing', async () => {
    const files = [];
    for await (const f of discoverJsonlFiles('/nonexistent/path/12345')) {
      files.push(f);
    }
    assert.equal(files.length, 0);
  });

  it('handles empty projects directory', async () => {
    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scanner-empty-'));
    const files = [];
    try {
      for await (const f of discoverJsonlFiles(emptyDir)) {
        files.push(f);
      }
      assert.equal(files.length, 0);
    } finally {
      fs.rmSync(emptyDir, { recursive: true, force: true });
    }
  });

  it('skips non-directory entries', async () => {
    const mixedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scanner-mixed-'));
    // 创建一个文件（非目录）
    fs.writeFileSync(path.join(mixedDir, 'readme.txt'), 'hello', 'utf-8');
    // 创建一个子目录含 JSONL
    const sub = path.join(mixedDir, 'proj');
    fs.mkdirSync(sub);
    fs.writeFileSync(path.join(sub, 's.jsonl'), '{"a":1}', 'utf-8');

    const files = [];
    try {
      for await (const f of discoverJsonlFiles(mixedDir)) {
        files.push(f);
      }
      assert.equal(files.length, 1);
      assert.ok(files[0].endsWith('s.jsonl'));
    } finally {
      fs.rmSync(mixedDir, { recursive: true, force: true });
    }
  });
});

describe('scanProjects', () => {
  let tmpDir;

  before(() => {
    tmpDir = createMockProjectDir();
  });

  after(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('yields only filtered records (assistant with usage, no sidechain/meta)', async () => {
    const records = [];
    for await (const r of scanProjects({ projectsDir: tmpDir })) {
      records.push(r);
    }

    // project-alpha 有 5 条记录：user(过滤), assistant(保留), sidechain(过滤), meta(过滤), assistant null(保留)
    // project-beta 有 1 条 assistant 记录
    // 共应保留 3 条
    assert.equal(records.length, 3);
  });

  it('records include _tokens with safe numeric values', async () => {
    const records = [];
    for await (const r of scanProjects({ projectsDir: tmpDir })) {
      records.push(r);
    }

    for (const r of records) {
      assert.ok(r._tokens, 'record should have _tokens');
      assert.equal(typeof r._tokens.cacheRead, 'number');
      assert.equal(typeof r._tokens.cacheCreation, 'number');
      assert.equal(typeof r._tokens.input, 'number');
      assert.equal(typeof r._tokens.output, 'number');
      assert.ok(r._tokens.cacheRead >= 0);
      assert.ok(r._tokens.input >= 0);
    }
  });

  it('correctly handles null cache fields as 0', async () => {
    const records = [];
    for await (const r of scanProjects({ projectsDir: tmpDir })) {
      records.push(r);
    }

    // session-01 的第三条 assistant 记录有 null 缓存字段
    const nullCacheRecord = records.find(r => r._tokens.input === 50 && r._tokens.cacheRead === 0);
    assert.ok(nullCacheRecord, 'should have a record with input=50 and cacheRead=0');
    assert.equal(nullCacheRecord._tokens.cacheCreation, 0);
  });

  it('includes _file and _line metadata', async () => {
    const records = [];
    for await (const r of scanProjects({ projectsDir: tmpDir })) {
      records.push(r);
    }

    for (const r of records) {
      assert.ok(r._file, 'record should have _file');
      assert.equal(typeof r._line, 'number');
      assert.ok(r._line > 0);
    }
  });
});
