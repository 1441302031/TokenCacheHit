'use strict';

const path = require('path');

// ── Pricing table (per million tokens, USD) ────────────────────────────────
// Source: Anthropic API pricing — cache read is 10% of input price.
// Pitfall 7: Do NOT use ephemeral_1h/ephemeral_5m sub-fields.
// Only use cache_creation_input_tokens for cache creation cost.

const PRICING = {
  sonnet: { inputPerMTok: 3.00, cacheReadPerMTok: 0.30, outputPerMTok: 15.00 },
  opus:   { inputPerMTok: 15.00, cacheReadPerMTok: 1.50, outputPerMTok: 75.00 },
  haiku:  { inputPerMTok: 0.25, cacheReadPerMTok: 0.03, outputPerMTok: 1.25 },
};

// ── applyFilters ───────────────────────────────────────────────────────────
/**
 * Filter records by project, date range, and model.
 *
 * @param {object[]} records - scanned records with message, _tokens, _file, etc.
 * @param {object} filters
 * @param {string} [filters.project] - project name to match
 * @param {number} [filters.from] - epoch ms, keep created_at >= from
 * @param {number} [filters.to] - epoch ms, keep created_at <= to
 * @param {string} [filters.model] - substring match (case-insensitive)
 * @returns {object[]}
 */
function applyFilters(records, filters) {
  return records.filter(rec => {
    // Project filter: check _decodedProject first, then extract parent dir from _file (Pitfall 3, 11)
    if (filters.project != null) {
      const proj = rec._decodedProject || getProjectFromFile(rec._file);
      if (proj !== filters.project) return false;
    }

    // Date range filter
    if (filters.from != null && rec.message.created_at < filters.from) return false;
    if (filters.to != null && rec.message.created_at > filters.to) return false;

    // Model filter: case-insensitive substring match
    if (filters.model != null) {
      if (!rec.message.model.toLowerCase().includes(filters.model.toLowerCase())) return false;
    }

    return true;
  });
}

/**
 * Extract project name from file path (parent directory basename).
 * Pitfall 3: directory names may be hashed — prefer _decodedProject when available.
 */
function getProjectFromFile(filePath) {
  if (!filePath) return '';
  return path.basename(path.dirname(filePath));
}

// ── aggregateStats ─────────────────────────────────────────────────────────
/**
 * Sum token fields across records.
 *
 * @param {object[]} records
 * @returns {{ cacheRead: number, cacheCreation: number, input: number, output: number, recordCount: number }}
 */
function aggregateStats(records) {
  let cacheRead = 0;
  let cacheCreation = 0;
  let input = 0;
  let output = 0;

  for (const rec of records) {
    const t = rec._tokens;
    cacheRead += t.cacheRead;
    cacheCreation += t.cacheCreation;
    input += t.input;
    output += t.output;
  }

  return { cacheRead, cacheCreation, input, output, recordCount: records.length };
}

// ── calcHitRate ────────────────────────────────────────────────────────────
/**
 * Calculate cache hit rate.
 * Pitfall 1: return null when denominator is 0 to avoid NaN/Infinity.
 *
 * @param {{ cacheRead: number, input: number }} stats
 * @returns {number | null}
 */
function calcHitRate(stats) {
  const denominator = stats.cacheRead + stats.input;
  if (denominator === 0) return null;
  return stats.cacheRead / denominator;
}

// ── estimateCostSavings ────────────────────────────────────────────────────
/**
 * Estimate cost savings from cache hits.
 *
 * @param {{ cacheRead: number, input: number }} stats
 * @param {string} modelName - model name string (e.g. 'claude-sonnet-4-20250514')
 * @returns {{ savedUsd: number, costWithoutCacheUsd: number, costWithCacheUsd: number }}
 */
function estimateCostSavings(stats, modelName) {
  const pricing = lookupPricing(modelName);

  const costWithoutCacheUsd = round4(
    (stats.cacheRead + stats.input) / 1_000_000 * pricing.inputPerMTok
  );
  const costWithCacheUsd = round4(
    stats.input / 1_000_000 * pricing.inputPerMTok +
    stats.cacheRead / 1_000_000 * pricing.cacheReadPerMTok
  );
  const savedUsd = round4(costWithoutCacheUsd - costWithCacheUsd);

  return { savedUsd, costWithoutCacheUsd, costWithCacheUsd };
}

/**
 * Match model name to pricing entry. Falls back to sonnet if no match.
 */
function lookupPricing(modelName) {
  const lower = modelName.toLowerCase();
  for (const key of Object.keys(PRICING)) {
    if (lower.includes(key)) return PRICING[key];
  }
  return PRICING.sonnet;
}

function round4(val) {
  return Math.round(val * 10000) / 10000;
}

// ── Exports ────────────────────────────────────────────────────────────────

module.exports = {
  PRICING,
  applyFilters,
  aggregateStats,
  calcHitRate,
  estimateCostSavings,
};
