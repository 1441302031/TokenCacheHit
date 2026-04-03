'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { readJsonl } = require('../src/reader');

function createTmpDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reader-test-'));
  return dir;
}

function writeJsonl(filePath, lines) {
  fs.writeFileSync(filePath, lines.join('\n') + '\n', 'utf-8');
}

describe('readJsonl', () => {
  let tmpDir;

  before(() => {
    tmpDir = createTmpDir();
  });

  after(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('yields all valid JSON objects from a JSONL file', async () => {
    const file = path.join(tmpDir, 'valid.jsonl');
    writeJsonl(file, [
      '{"type":"assistant","usage":{"input_tokens":100}}',
      '{"type":"user","content":"hello"}',
      '{"type":"assistant","usage":{"input_tokens":200}}',
    ]);

    const results = [];
    for await (const item of readJsonl(file)) {
      results.push(item);
    }

    assert.equal(results.length, 3);
    assert.equal(results[0].data.type, 'assistant');
    assert.equal(results[1].data.type, 'user');
    assert.equal(results[2].data.type, 'assistant');
  });

  it('skips malformed JSON lines without throwing', async () => {
    const file = path.join(tmpDir, 'malformed.jsonl');
    writeJsonl(file, [
      '{"type":"assistant","usage":{}}',
      'not valid json{{{',
      '{"type":"user"}',
    ]);

    const results = [];
    for await (const item of readJsonl(file)) {
      results.push(item);
    }

    assert.equal(results.length, 2);
    assert.equal(results[0].data.type, 'assistant');
    assert.equal(results[1].data.type, 'user');
  });

  it('skips empty lines', async () => {
    const file = path.join(tmpDir, 'empty-lines.jsonl');
    fs.writeFileSync(file, '{"a":1}\n\n   \n{"b":2}\n', 'utf-8');

    const results = [];
    for await (const item of readJsonl(file)) {
      results.push(item);
    }

    assert.equal(results.length, 2);
  });

  it('yields correct line numbers', async () => {
    const file = path.join(tmpDir, 'lines.jsonl');
    writeJsonl(file, [
      '{"id":1}',
      '{"id":2}',
      '{"id":3}',
    ]);

    const results = [];
    for await (const item of readJsonl(file)) {
      results.push(item);
    }

    assert.equal(results[0].line, 1);
    assert.equal(results[1].line, 2);
    assert.equal(results[2].line, 3);
  });

  it('yields correct file path in each item', async () => {
    const file = path.join(tmpDir, 'filepath.jsonl');
    writeJsonl(file, ['{"a":1}']);

    for await (const item of readJsonl(file)) {
      assert.equal(item.file, file);
    }
  });

  it('handles file with trailing truncated line', async () => {
    const file = path.join(tmpDir, 'truncated.jsonl');
    fs.writeFileSync(file, '{"a":1}\n{"b":2}\n{"c":3', 'utf-8');

    const results = [];
    for await (const item of readJsonl(file)) {
      results.push(item);
    }

    assert.equal(results.length, 2);
    assert.equal(results[0].data.a, 1);
    assert.equal(results[1].data.b, 2);
  });
});
