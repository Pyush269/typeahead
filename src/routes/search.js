/**
 * Search Route
 * POST /search
 * ============
 * Handles search submissions.
 * Enqueues the query to BatchWriter (no direct Trie write).
 *
 * Body: { query: string }
 * Response: { message: "Searched", query: string, timestamp: string }
 */

const express = require('express');
const router = express.Router();

module.exports = function(batchWriter) {
  router.post('/', (req, res) => {
    const query = (req.body?.query ?? '').toString().toLowerCase().trim();

    if (!query) {
      return res.status(400).json({ error: 'Query is required' });
    }
    if (query.length > 200) {
      return res.status(400).json({ error: 'Query too long (max 200 chars)' });
    }

    // Enqueue to batch writer — does NOT directly write to Trie
    batchWriter.enqueue(query, 1);

    res.json({
      message: 'Searched',
      query,
      timestamp: new Date().toISOString(),
    });
  });

  return router;
};
