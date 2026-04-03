'use strict';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');

const {
  CACHE_DIR_NAME,
  cacheDir,
  saveCache,
  loadCache,
  clearCache,
} = require('./store.js');

let tmpBase;

beforeEach(() => {
  tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'store-test-'));
});

afterEach(() => {
  fs.rmSync(tmpBase, { recursive: true, force: true });
});

describe('store', () => {

  describe('CACHE_DIR_NAME', () => {
    it('is "cache-stats"', () => {
      assert.equal(CACHE_DIR_NAME, 'cache-stats');
    });
  });

  describe('cacheDir', () => {
    it('returns path under os.homedir() when no baseDir', () => {
      const expected = path.join(os.homedir(), '.claude', 'cache-stats');
      assert.equal(cacheDir(), expected);
    });

    it('returns path under baseDir when provided', () => {
      const expected = path.join(tmpBase, 'cache-stats');
      assert.equal(cacheDir(tmpBase), expected);
    });

    it('uses path.join (no hardcoded separators)', () => {
      const dir = cacheDir(tmpBase);
      assert.ok(!dir.includes('/cache-stats') || dir.includes(path.sep + 'cache-stats'));
    });
  });

  describe('saveCache', () => {
    it('writes JSON file to cache directory', async () => {
      const data = { stats: { total: 42 } };
      await saveCache('test-key', data, tmpBase);

      const filePath = path.join(tmpBase, 'cache-stats', 'test-key.json');
      assert.ok(fs.existsSync(filePath));
    });

    it('creates directory if missing', async () => {
      const dirPath = path.join(tmpBase, 'cache-stats');
      assert.ok(!fs.existsSync(dirPath));

      await saveCache('new-key', { value: 1 }, tmpBase);
      assert.ok(fs.existsSync(dirPath));
    });

    it('file content matches saved data (round-trip)', async () => {
      const data = { key: 'proj', timestamp: 1712102400000, stats: { cacheRead: 500 } };
      await saveCache('roundtrip', data, tmpBase);

      const filePath = path.join(tmpBase, 'cache-stats', 'roundtrip.json');
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      assert.deepEqual(parsed, data);
    });

    it('sanitizes unsafe key characters', async () => {
      await saveCache('my/project:name*', { ok: true }, tmpBase);

      const dir = path.join(tmpBase, 'cache-stats');
      const files = fs.readdirSync(dir);
      assert.deepEqual(files, ['my_project_name_.json']);
    });
  });

  describe('loadCache', () => {
    it('returns parsed data for existing cache file', async () => {
      const data = { stats: { input: 100 } };
      await saveCache('existing', data, tmpBase);

      const result = await loadCache('existing', tmpBase);
      assert.deepEqual(result, data);
    });

    it('returns null for non-existent cache key', async () => {
      const result = await loadCache('does-not-exist', tmpBase);
      assert.equal(result, null);
    });

    it('returns null for corrupted JSON file', async () => {
      const dir = path.join(tmpBase, 'cache-stats');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'bad.json'), '{invalid json!!!', 'utf-8');

      const result = await loadCache('bad', tmpBase);
      assert.equal(result, null);
    });
  });

  describe('clearCache', () => {
    it('removes cache file', async () => {
      await saveCache('to-remove', { gone: true }, tmpBase);
      const filePath = path.join(tmpBase, 'cache-stats', 'to-remove.json');
      assert.ok(fs.existsSync(filePath));

      await clearCache('to-remove', tmpBase);
      assert.ok(!fs.existsSync(filePath));
    });

    it('subsequent loadCache returns null', async () => {
      await saveCache('then-load', { val: 1 }, tmpBase);
      await clearCache('then-load', tmpBase);

      const result = await loadCache('then-load', tmpBase);
      assert.equal(result, null);
    });

    it('no error when clearing non-existent key', async () => {
      await assert.doesNotReject(() => clearCache('ghost', tmpBase));
    });
  });

});
