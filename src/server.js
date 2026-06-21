/**
 * Search Typeahead System — Main Server
 * =====================================
 * Express.js application wiring all components together.
 *
 * Startup sequence:
 *  1. Initialize Trie, ConsistentHash, CacheManager
 *  2. Initialize TrendingService and BatchWriter
 *  3. Load dataset into Trie
 *  4. Mount routes
 *  5. Serve static frontend
 *  6. Start server
 */

const express = require('express');
const cors = require('cors');
const compression = require('compression');
const morgan = require('morgan');
const path = require('path');

// ── Core Data Structures ──────────────────────────────────────────────────────
const Trie = require('./structures/Trie');
const CacheManager = require('./cache/CacheManager');

// ── Services ──────────────────────────────────────────────────────────────────
const TrendingService = require('./services/TrendingService');
const BatchWriter = require('./services/BatchWriter');
const { loadDataset } = require('./data/loader');

// ── Routes ────────────────────────────────────────────────────────────────────
const makeSuggestRouter = require('./routes/suggest');
const makeSearchRouter = require('./routes/search');
const makeTrendingRouter = require('./routes/trending');
const makeCacheDebugRouter = require('./routes/cacheDebug');
const makeMetricsRouter = require('./routes/metrics');

// ── Initialization ────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 3001;

console.log('\n🚀 Starting Search Typeahead System...\n');

// 1. Trie
const trie = new Trie();

// 2. Distributed Cache (3 nodes, 150 virtual nodes each, 30s TTL)
const cacheManager = new CacheManager(
  ['cache-node-1', 'cache-node-2', 'cache-node-3'],
  30_000,
  150
);

// 3. Trending Service (λ=0.05/hr, 5× recent boost, 24h window)
const trendingService = new TrendingService(trie, {
  lambda: 0.05,
  recentBoost: 5,
  recentWindowMs: 24 * 60 * 60 * 1000,
});

// 4. Batch Writer (flush every 500 writes or 5s)
const batchWriter = new BatchWriter(trie, trendingService, cacheManager, {
  batchSize: 500,
  flushIntervalMs: 5000,
});

// 5. Load dataset
const { loaded, source } = loadDataset(trie);
console.log(`\n✅ Trie loaded: ${loaded} queries (source: ${source})`);
console.log(`   Trie total size: ${trie.size} words\n`);

// ── Express App ───────────────────────────────────────────────────────────────

const app = express();

// Middleware
app.use(compression());
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

// Serve frontend
app.use(express.static(path.join(__dirname, '../public')));

// ── Routes ────────────────────────────────────────────────────────────────────

const suggestRouter = makeSuggestRouter(trie, cacheManager, trendingService);
const searchRouter = makeSearchRouter(batchWriter);
const trendingRouter = makeTrendingRouter(trendingService);
const cacheDebugRouter = makeCacheDebugRouter(cacheManager, batchWriter);
const metricsRouter = makeMetricsRouter(trie, cacheManager, batchWriter, trendingService, suggestRouter);

app.use('/suggest', suggestRouter);
app.use('/search', searchRouter);
app.use('/trending', trendingRouter);
app.use('/cache', cacheDebugRouter);
app.use('/metrics', metricsRouter);

// Trending score explanation endpoint
app.get('/trending/explain/:word', (req, res) => {
  res.json(trendingService.explainScore(req.params.word));
});

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    trieSize: trie.size,
    uptime: process.uptime().toFixed(1) + 's',
  });
});

// Fallback to index.html for SPA
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// ── Start Server ──────────────────────────────────────────────────────────────

const server = app.listen(PORT, () => {
  console.log(`\n🎯 Server running at http://localhost:${PORT}`);
  console.log(`   API endpoints:`);
  console.log(`   GET  /suggest?q=<prefix>&mode=basic|enhanced`);
  console.log(`   POST /search`);
  console.log(`   GET  /trending`);
  console.log(`   GET  /cache/debug?prefix=<prefix>`);
  console.log(`   GET  /cache/stats`);
  console.log(`   GET  /cache/buffer`);
  console.log(`   GET  /metrics`);
  console.log(`   GET  /health\n`);
});

// ── Graceful Shutdown ─────────────────────────────────────────────────────────

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

function gracefulShutdown() {
  console.log('\n⚠️  Shutting down gracefully...');
  batchWriter.shutdown();
  trendingService.destroy();
  server.close(() => {
    console.log('✅ Server closed.\n');
    process.exit(0);
  });
}

module.exports = app;
