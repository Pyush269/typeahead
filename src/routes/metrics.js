/**
 * Metrics Route
 * GET /metrics
 * =============
 * Returns performance statistics:
 *  - p50/p95/p99 suggestion latency
 *  - Cache hit rate per node
 *  - Batch writer stats (compression ratio, flush count)
 *  - Trie size
 *  - Trending service stats
 */

const express = require('express');
const router = express.Router();

/**
 * Compute percentile from a sorted array.
 */
function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)];
}

module.exports = function(trie, cacheManager, batchWriter, trendingService, suggestRouter) {
  router.get('/', (req, res) => {
    // Latency stats from suggest router
    const rawLatencies = suggestRouter.getLatencies ? suggestRouter.getLatencies() : [];
    const sorted = [...rawLatencies].sort((a, b) => a - b);

    const latencyStats = {
      sampleCount: sorted.length,
      p50: percentile(sorted, 50) + 'ms',
      p90: percentile(sorted, 90) + 'ms',
      p95: percentile(sorted, 95) + 'ms',
      p99: percentile(sorted, 99) + 'ms',
      min: (sorted[0] ?? 0) + 'ms',
      max: (sorted[sorted.length - 1] ?? 0) + 'ms',
      avg: sorted.length > 0
        ? (sorted.reduce((a, b) => a + b, 0) / sorted.length).toFixed(2) + 'ms'
        : '0ms',
    };

    res.json({
      latency: latencyStats,
      cache: cacheManager.getStats(),
      batchWriter: batchWriter.getStats(),
      trie: { size: trie.size },
      trending: trendingService.getStats(),
      uptime: process.uptime().toFixed(1) + 's',
      memoryUsage: {
        heapUsed: (process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2) + 'MB',
        heapTotal: (process.memoryUsage().heapTotal / 1024 / 1024).toFixed(2) + 'MB',
      },
    });
  });

  return router;
};
