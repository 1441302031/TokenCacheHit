'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const { readJsonl } = require('./reader');
const { shouldIncludeRecord, extractTokens } = require('./filter');

/**
 * Decode the project name from sessions-index.json if available.
 * Pitfall 3: directory names may be hashed, so read originalPath from sessions-index.json.
 * Pitfall 11: sessions-index.json may not exist; fallback to directory basename.
 *
 * @param {string} dirPath - project directory path
 * @returns {Promise<string>} decoded project name
 */
async function getProjectName(dirPath) {
  try {
    const indexPath = path.join(dirPath, 'sessions-index.json');
    const raw = await fs.promises.readFile(indexPath, 'utf-8');
    const data = JSON.parse(raw);
    if (data && data.originalPath) {
      return path.basename(data.originalPath);
    }
  } catch {
    // File not found or parse error — fallback to directory basename
  }
  return path.basename(dirPath);
}

/**
 * 发现指定目录下所有子目录中的 JSONL 文件。
 *
 * @param {string} projectsDir - 项目根目录路径
 * @yields {string} - JSONL 文件的绝对路径
 */
async function* discoverJsonlFiles(projectsDir) {
  let entries;
  try {
    entries = await fs.promises.readdir(projectsDir, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'EACCES') {
      return; // 目录不存在或无权访问，静默退出（Pitfall 11）
    }
    throw err;
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dirPath = path.join(projectsDir, entry.name);
    let files;
    try {
      files = await fs.promises.readdir(dirPath);
    } catch {
      continue; // 跳过无法读取的子目录
    }

    for (const file of files) {
      if (file.endsWith('.jsonl')) {
        yield path.join(dirPath, file);
      }
    }
  }
}

/**
 * 扫描项目目录，解析所有 JSONL 文件并输出经过过滤的 token 记录。
 *
 * @param {object} [options]
 * @param {string} [options.projectsDir] - 自定义项目目录（用于测试）
 * @yields {object} - 包含 _tokens, _file, _line 的过滤后记录
 */
async function* scanProjects(options = {}) {
  const projectsDir = options.projectsDir || path.join(os.homedir(), '.claude', 'projects');

  for await (const filePath of discoverJsonlFiles(projectsDir)) {
    const dirPath = path.dirname(filePath);
    const projectName = await getProjectName(dirPath);

    for await (const record of readJsonl(filePath)) {
      if (!shouldIncludeRecord(record.data)) continue;
      yield {
        ...record.data,
        _tokens: extractTokens(record.data.message.usage),
        _file: record.file,
        _line: record.line,
        _decodedProject: projectName,
      };
    }
  }
}

module.exports = { scanProjects, discoverJsonlFiles, getProjectName };
