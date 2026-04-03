'use strict';

const { scanProjects } = require('./scanner');
const { applyFilters, aggregateStats, calcHitRate, estimateCostSavings } = require('./analyzer');
const { loadCache, saveCache } = require('./store');

/**
 * Orchestrate the full analysis pipeline: scan -> filter -> aggregate -> cache.
 *
 * @param {object} [filters={}] - filter options (project, model, from, to)
 * @param {object} [options={}] - scan/cache options (projectsDir, baseDir)
 * @returns {Promise<{ stats, hitRate, costSavings, filters, recordCount, scannedAt, fromCache }>}
 */
async function analyze(filters = {}, options = {}) {
  const cacheKey = JSON.stringify(filters || {});

  // Step 1: Try loading from cache
  const cached = await loadCache(cacheKey, options.baseDir);
  if (cached) {
    return { ...cached, fromCache: true };
  }

  // Step 2: Scan all records from JSONL files
  let records;
  try {
    records = [];
    for await (const record of scanProjects(options)) {
      records.push(record);
    }
  } catch {
    // If scanProjects throws (e.g., no projects dir), return empty stats
    const emptyStats = { cacheRead: 0, cacheCreation: 0, input: 0, output: 0, recordCount: 0 };
    return {
      stats: emptyStats,
      hitRate: calcHitRate(emptyStats),
      costSavings: estimateCostSavings(emptyStats, 'sonnet'),
      filters,
      recordCount: 0,
      scannedAt: Date.now(),
      fromCache: false,
    };
  }

  // Step 3: Apply filters
  const filtered = applyFilters(records, filters);

  // Step 4: Aggregate stats
  const stats = aggregateStats(filtered);

  // Step 5: Calculate hit rate
  const hitRate = calcHitRate(stats);

  // Step 6: Determine primary model (most common in filtered records, or 'sonnet' default)
  const modelCounts = {};
  for (const rec of filtered) {
    const model = rec.message && rec.message.model;
    if (model) {
      modelCounts[model] = (modelCounts[model] || 0) + 1;
    }
  }
  let primaryModel = 'sonnet';
  let maxCount = 0;
  for (const [model, count] of Object.entries(modelCounts)) {
    if (count > maxCount) {
      maxCount = count;
      primaryModel = model;
    }
  }

  // Step 7: Estimate cost savings
  const costSavings = estimateCostSavings(stats, primaryModel);

  // Step 8: Build result
  const result = {
    stats,
    hitRate,
    costSavings,
    filters,
    recordCount: stats.recordCount,
    scannedAt: Date.now(),
  };

  // Step 9: Save to cache
  await saveCache(cacheKey, result, options.baseDir);

  return { ...result, fromCache: false };
}

module.exports = { analyze };
