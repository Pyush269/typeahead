/**
 * Suggest Route
 * GET /suggest?q=<prefix>&mode=basic|enhanced
 * ============================================
 * Returns top-10 suggestions for a prefix.
 * Checks cache first, falls back to Trie search.
 *
 * Modes:
 *  basic    — ranked by total search count
 *  enhanced — ranked by recency-aware decay score
 */

const express = require('express');
const router = express.Router();

module.exports = function(trie, cacheManager, trendingService) {
  // Track request latencies for p95 measurement
  const latencies = [];

  router.get('/', (req, res) => {
    const start = Date.now();

    // Input validation
    const prefix = (req.query.q ?? '').toString().toLowerCase().trim();
    const mode = ['basic', 'enhanced'].includes(req.query.mode) ? req.query.mode : 'basic';

    if (prefix.length === 0) {
      // Return top trending when no prefix
      const trending = trendingService.getTrending(10, mode);
      const words = trending.map(t => t.query);
      latencies.push(Date.now() - start);
      return res.json(words);
    }

    if (prefix.length > 100) {
      return res.status(400).json({ error: 'Prefix too long (max 100 chars)' });
    }

    // ── Cache Lookup ──────────────────────────────────────────────────────
    const cached = cacheManager.get(prefix, mode);
    if (cached !== null) {
      const latency = Date.now() - start;
      latencies.push(latency);
      return res.json(cached);
    }

    // ── Trie Search ───────────────────────────────────────────────────────
    const results = trie.suggest(prefix, 10, mode);
    const words = results.map(r => r.word);

    // ── Cache Store ───────────────────────────────────────────────────────
    cacheManager.set(prefix, words, mode);

    const latency = Date.now() - start;
    latencies.push(latency);

    // Keep only last 10000 samples for stats
    if (latencies.length > 10000) latencies.splice(0, latencies.length - 10000);

    res.json(words);
  });

  // Expose latency stats for /metrics
  router.getLatencies = () => latencies;

  return router;
};
