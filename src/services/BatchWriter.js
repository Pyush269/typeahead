/**
 * Batch Writer
 * ============
 * Buffers search count updates and flushes them to the Trie in batches.
 *
 * Why batch writes?
 *  - Direct writes on every search would hammer the Trie on high traffic
 *  - Batching aggregates repeated searches (10 × "iphone" → single delta=10)
 *  - Reduces write contention and improves throughput
 *
 * Flush Triggers:
 *  1. Buffer reaches batchSize (e.g., 500 unique queries)
 *  2. Flush interval elapses (e.g., every 5 seconds)
 *  3. Manual flush (e.g., on graceful shutdown)
 *
 * Failure Handling:
 *  - Buffer is in-memory → data is lost on crash
 *  - In production: persist buffer to disk/Redis WAL before each flush
 *  - Or use an append-only log file that is replayed on startup
 *
 * This implementation demonstrates the logic; production would add WAL support.
 */

class BatchWriter {
  /**
   * @param {Trie}            trie           - Main trie instance
   * @param {TrendingService} trendingService
   * @param {CacheManager}    cacheManager
   * @param {object}          opts
   * @param {number}          opts.batchSize     - Flush when buffer hits this size (default 500)
   * @param {number}          opts.flushIntervalMs - Flush every N ms (default 5000)
   */
  constructor(trie, trendingService, cacheManager, opts = {}) {
    this.trie = trie;
    this.trendingService = trendingService;
    this.cacheManager = cacheManager;
    this.batchSize = opts.batchSize ?? 500;
    this.flushIntervalMs = opts.flushIntervalMs ?? 5000;

    // Buffer: Map<word, pendingDelta>
    this.buffer = new Map();

    // Stats
    this.stats = {
      totalSearchesReceived: 0,
      totalDirectWritesAvoided: 0,
      flushCount: 0,
      totalWordsWritten: 0,
      lastFlushAt: null,
      lastFlushDurationMs: 0,
      avgFlushDurationMs: 0,
    };

    // Start periodic flush
    this._flushInterval = setInterval(() => this.flush('timer'), this.flushIntervalMs);

    console.log(`[BatchWriter] Started — batchSize=${this.batchSize}, interval=${this.flushIntervalMs}ms`);
  }

  /**
   * Enqueue a search update.
   * Instead of writing directly to the Trie, we accumulate deltas.
   *
   * @param {string} word   - The searched query
   * @param {number} delta  - Count increment (default 1)
   */
  enqueue(word, delta = 1) {
    const normalized = word.toLowerCase().trim();
    if (!normalized) return;

    this.stats.totalSearchesReceived++;

    // Record in trending history immediately (for recency tracking)
    this.trendingService.recordSearch(normalized);

    // Accumulate in buffer
    const current = this.buffer.get(normalized) || 0;
    this.buffer.set(normalized, current + delta);

    // Count direct writes avoided (all buffered writes after the first for this word)
    if (current > 0) {
      this.stats.totalDirectWritesAvoided++;
    }

    // Auto-flush if buffer is full
    if (this.buffer.size >= this.batchSize) {
      this.flush('size-limit');
    }
  }

  /**
   * Flush all buffered updates to the Trie.
   * @param {string} trigger - Why flush was called ('timer'|'size-limit'|'manual')
   */
  flush(trigger = 'manual') {
    if (this.buffer.size === 0) return;

    const start = Date.now();
    const batchSnapshot = new Map(this.buffer);
    this.buffer.clear();

    const updatedWords = [];

    for (const [word, delta] of batchSnapshot) {
      // Write aggregated delta to Trie
      this.trie.updateCount(word, delta);
      updatedWords.push(word);

      // Invalidate related cache entries
      this.cacheManager.invalidate(word);
    }

    // Recompute trending scores for updated words
    this.trendingService.recomputeScores(updatedWords);

    const duration = Date.now() - start;
    this.stats.flushCount++;
    this.stats.totalWordsWritten += updatedWords.length;
    this.stats.lastFlushAt = new Date().toISOString();
    this.stats.lastFlushDurationMs = duration;
    this.stats.avgFlushDurationMs = Math.round(
      (this.stats.avgFlushDurationMs * (this.stats.flushCount - 1) + duration) / this.stats.flushCount
    );

    console.log(
      `[BatchWriter] Flushed ${updatedWords.length} words in ${duration}ms (trigger: ${trigger}) | ` +
      `Total flushes: ${this.stats.flushCount}`
    );
  }

  /**
   * Get current buffer contents (for debugging/monitoring).
   */
  getBufferSnapshot() {
    const snapshot = [];
    for (const [word, delta] of this.buffer) {
      snapshot.push({ word, pendingDelta: delta });
    }
    return snapshot.sort((a, b) => b.pendingDelta - a.pendingDelta);
  }

  /**
   * Get batch write statistics.
   */
  getStats() {
    const compressionRatio = this.stats.totalSearchesReceived > 0
      ? (
        (this.stats.totalDirectWritesAvoided / this.stats.totalSearchesReceived) * 100
      ).toFixed(1) + '%'
      : '0%';

    return {
      ...this.stats,
      bufferSize: this.buffer.size,
      compressionRatio,
      description: `${compressionRatio} of DB writes eliminated by batching`,
    };
  }

  /**
   * Graceful shutdown — flush remaining buffer before stopping.
   */
  shutdown() {
    clearInterval(this._flushInterval);
    if (this.buffer.size > 0) {
      console.log(`[BatchWriter] Shutdown flush: ${this.buffer.size} pending items`);
      this.flush('shutdown');
    }
  }
}

module.exports = BatchWriter;
