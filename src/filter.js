'use strict';

/**
 * 判断一条 JSONL 记录是否应该包含在统计中。
 *
 * 过滤条件（来自 PITFALLS.md）：
 * - Pitfall 2: 只处理 type === 'assistant' 的记录
 * - Pitfall 12: 排除 isMeta === true 和 isSidechain === true 的记录
 *
 * @param {object} record - 解析后的 JSONL 行对象
 * @returns {boolean}
 */
function shouldIncludeRecord(record) {
  if (record.type !== 'assistant') return false;
  if (record.isMeta === true) return false;
  if (record.isSidechain === true) return false;
  if (!record.message || !record.message.usage || typeof record.message.usage !== 'object') return false;
  return true;
}

/**
 * 从 usage 对象中安全提取 token 数据。
 *
 * Pitfall 1: 缓存字段可能为 null，使用 ?? 0 做空值保护。
 *
 * @param {object} usage - record.usage 对象
 * @returns {{ cacheRead: number, cacheCreation: number, input: number, output: number }}
 */
function extractTokens(usage) {
  return {
    cacheRead: usage.cache_read_input_tokens ?? 0,
    cacheCreation: usage.cache_creation_input_tokens ?? 0,
    input: usage.input_tokens ?? 0,
    output: usage.output_tokens ?? 0,
  };
}

module.exports = { shouldIncludeRecord, extractTokens };
