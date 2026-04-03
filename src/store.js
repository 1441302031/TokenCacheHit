'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');

const CACHE_DIR_NAME = 'cache-stats';

function cacheDir(baseDir) {
  if (baseDir) {
    return path.join(baseDir, CACHE_DIR_NAME);
  }
  return path.join(os.homedir(), '.claude', CACHE_DIR_NAME);
}

function sanitizeKey(key) {
  return key.replace(/[^a-zA-Z0-9_-]/g, '_');
}

async function saveCache(key, data, baseDir) {
  const dir = cacheDir(baseDir);
  const safeName = sanitizeKey(key) + '.json';
  const filePath = path.join(dir, safeName);
  await fs.promises.mkdir(dir, { recursive: true });
  await fs.promises.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
  return filePath;
}

async function loadCache(key, baseDir) {
  const dir = cacheDir(baseDir);
  const safeName = sanitizeKey(key) + '.json';
  const filePath = path.join(dir, safeName);
  try {
    const raw = await fs.promises.readFile(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === 'ENOENT' || err instanceof SyntaxError) {
      return null;
    }
    return null;
  }
}

async function clearCache(key, baseDir) {
  const dir = cacheDir(baseDir);
  const safeName = sanitizeKey(key) + '.json';
  const filePath = path.join(dir, safeName);
  try {
    await fs.promises.unlink(filePath);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      throw err;
    }
  }
}

module.exports = {
  CACHE_DIR_NAME,
  cacheDir,
  saveCache,
  loadCache,
  clearCache,
};
