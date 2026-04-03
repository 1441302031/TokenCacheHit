'use strict';

const fs = require('fs');
const readline = require('readline');

/**
 * 流式读取 JSONL 文件，逐行 yield 解析后的对象。
 *
 * @param {string} filePath - JSONL 文件的绝对路径
 * @yields {{ data: object, line: number, file: string }}
 */
async function* readJsonl(filePath) {
  const stream = fs.createReadStream(filePath, { encoding: 'utf-8' });
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });
  let lineNum = 0;

  try {
    for await (const line of rl) {
      lineNum++;
      if (!line.trim()) continue;
      try {
        yield { data: JSON.parse(line), line: lineNum, file: filePath };
      } catch {
        // 跳过损坏或截断的行（Pitfall 6）
      }
    }
  } finally {
    rl.close();
    stream.destroy();
  }
}

module.exports = { readJsonl };
