/**
 * Cache Debug Route
 * GET /cache/debug?prefix=<prefix>&mode=basic|enhanced
 * =====================================================
 * Shows which cache node is responsible for a given prefix,
 * hash ring info, and load distribution.
 *
 * Also supports:
 *   GET /cache/stats     — aggregate cache hit/miss stats
 *   GET /cache/buffer    — batch writer buffer contents
 */

const express = require('express');
const router = express.Router();

module.exports = function(cacheManager, batchWriter) {
  // Main debug route
  router.get('/debug', (req, res) => {
    const prefix = (req.query.prefix ?? '').toString().toLowerCase().trim();
    const mode = ['basic', 'enhanced'].includes(req.query.mode) ? req.query.mode : 'basic';

    if (!prefix) {
      return res.status(400).json({ error: 'prefix query parameter is required' });
    }

    const routeInfo = cacheManager.debugRoute(prefix, mode);
    res.json(routeInfo);
  });

  // Cache statistics
  router.get('/stats', (req, res) => {
    res.json(cacheManager.getStats());
  });

  // Batch buffer contents
  router.get('/buffer', (req, res) => {
    res.json({
      buffer: batchWriter.getBufferSnapshot(),
      stats: batchWriter.getStats(),
    });
  });

  // Simulate node failure
  router.post('/fail-node', (req, res) => {
    const { node } = req.body || {};
    if (!node) return res.status(400).json({ error: 'node is required' });
    cacheManager.failNode(node);
    res.json({ message: `Node ${node} marked as unhealthy` });
  });

  // Restore node
  router.post('/recover-node', (req, res) => {
    const { node } = req.body || {};
    if (!node) return res.status(400).json({ error: 'node is required' });
    cacheManager.recoverNode(node);
    res.json({ message: `Node ${node} restored to healthy` });
  });

  return router;
};
