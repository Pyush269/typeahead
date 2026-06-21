/**
 * Trending Route
 * GET /trending?limit=10&mode=basic|enhanced
 * ===========================================
 * Returns global top trending queries.
 * Enhanced mode uses recency-decay scoring.
 */

const express = require('express');
const router = express.Router();

module.exports = function(trendingService) {
  router.get('/', (req, res) => {
    const limit = Math.min(parseInt(req.query.limit ?? 10, 10), 50);
    const mode = ['basic', 'enhanced'].includes(req.query.mode) ? req.query.mode : 'enhanced';

    const results = trendingService.getTrending(limit, mode);
    res.json(results);
  });

  return router;
};
