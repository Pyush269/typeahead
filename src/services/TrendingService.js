/**
 * Trending Service
 * ================
 * Implements recency-aware ranking for search suggestions.
 *
 * Strategy: Exponential Time Decay
 * ----------------------------------
 * Traditional ranking: score = totalCount
 * Enhanced ranking:    score = totalCount * e^(-λ * hours_since_first_search)
 *                              + recentBoost * recentSearchCount
 *
 * Where:
 *  - λ (lambda) = decay rate (higher = faster decay of old queries)
 *  - recentBoost = multiplier for searches in last 24h
 *  - recentSearchCount = number of searches in last 24h
 *
 * This ensures:
 *  - A query searched 25 times recently can outrank one with 100 total old searches
 *  - Temporary spikes are captured but decay over time
 *  - Sustained popular queries remain highly ranked
 *
 * Cache Invalidation:
 *  - Scores are recomputed and written back to Trie on each batch flush
 *  - Cache entries for affected prefixes are invalidated
 */

class TrendingService {
  /**
   * @param {Trie}   trie   - The main Trie instance
   * @param {object} opts
   * @param {number} opts.lambda         - Decay constant (default 0.1 per hour)
   * @param {number} opts.recentBoost    - Multiplier for recent searches (default 5)
   * @param {number} opts.recentWindowMs - Recent window in ms (default 24h)
   * @param {number} opts.maxHistory     - Max timestamp entries per query
   */
  constructor(trie, opts = {}) {
    this.trie = trie;
    this.lambda = opts.lambda ?? 0.1;
    this.recentBoost = opts.recentBoost ?? 5;
    this.recentWindowMs = opts.recentWindowMs ?? 24 * 60 * 60 * 1000; // 24h
    this.maxHistory = opts.maxHistory ?? 100;

    // queryHistory: Map<word, number[]> — timestamps of recent searches
    this.queryHistory = new Map();

    // Periodically recompute trending scores
    this._scoreInterval = setInterval(() => this.recomputeAllScores(), 60 * 1000);
  }

  /**
   * Record a new search event for a query.
   * Called from BatchWriter or directly on search submission.
   */
  recordSearch(word) {
    const normalized = word.toLowerCase().trim();
    if (!normalized) return;

    if (!this.queryHistory.has(normalized)) {
      this.queryHistory.set(normalized, []);
    }
    const history = this.queryHistory.get(normalized);
    history.push(Date.now());

    // Keep history bounded
    if (history.length > this.maxHistory) {
      history.splice(0, history.length - this.maxHistory);
    }
  }

  /**
   * Compute the trending score for a single word.
   *
   * Formula:
   *   baseScore    = totalCount
   *   ageHours     = (now - firstEverSearch) / 3600000
   *   decayFactor  = e^(-lambda * ageHours)
   *   recentCount  = searches in last recentWindowMs
   *   score        = baseScore * decayFactor + recentBoost * recentCount
   */
  computeScore(word, totalCount) {
    const history = this.queryHistory.get(word) || [];
    const now = Date.now();

    // Recency: count searches in last window
    const recentCount = history.filter(ts => now - ts < this.recentWindowMs).length;

    // Age: hours since earliest recorded history (or 0 if new)
    const oldest = history.length > 0 ? history[0] : now;
    const ageHours = Math.max(0, (now - oldest) / 3_600_000);

    const decayFactor = Math.exp(-this.lambda * ageHours);
    const score = totalCount * decayFactor + this.recentBoost * recentCount;

    return Math.round(score * 100) / 100; // 2 decimal places
  }

  /**
   * Recompute and write trending scores back to the Trie.
   * Called periodically and after batch flushes.
   */
  recomputeAllScores() {
    for (const [word] of this.queryHistory) {
      const totalCount = this.trie.getCount(word);
      if (totalCount === 0) continue;
      const score = this.computeScore(word, totalCount);
      this.trie.updateScore(word, score);
    }
  }

  /**
   * Recompute scores for a specific set of words (called after batch flush).
   */
  recomputeScores(words) {
    for (const word of words) {
      const totalCount = this.trie.getCount(word);
      if (totalCount === 0) continue;
      const score = this.computeScore(word, totalCount);
      this.trie.updateScore(word, score);
    }
  }

  /**
   * Get trending queries globally (no prefix filter).
   * @param {number} limit
   * @param {string} mode - 'basic' | 'enhanced'
   */
  getTrending(limit = 10, mode = 'basic') {
    const results = this.trie.getTopWords(limit * 5, mode); // oversample then filter
    return results.slice(0, limit).map(r => ({
      query: r.word,
      count: r.count,
      score: r.score,
      trending: this.isTrending(r.word),
    }));
  }

  /**
   * A query is considered "trending" if it has been searched recently
   * and its recent count is a significant fraction of its total count.
   */
  isTrending(word) {
    const history = this.queryHistory.get(word) || [];
    const totalCount = this.trie.getCount(word);
    if (totalCount === 0) return false;
    const now = Date.now();
    const recentCount = history.filter(ts => now - ts < this.recentWindowMs).length;
    return recentCount > 0 && recentCount / totalCount > 0.1;
  }

  /**
   * Get debug info about trending computation for a word.
   */
  explainScore(word) {
    const normalized = word.toLowerCase().trim();
    const history = this.queryHistory.get(normalized) || [];
    const totalCount = this.trie.getCount(normalized);
    const now = Date.now();
    const recentCount = history.filter(ts => now - ts < this.recentWindowMs).length;
    const oldest = history.length > 0 ? history[0] : now;
    const ageHours = Math.max(0, (now - oldest) / 3_600_000);
    const decayFactor = Math.exp(-this.lambda * ageHours);
    const baseContribution = totalCount * decayFactor;
    const recentContribution = this.recentBoost * recentCount;
    const finalScore = baseContribution + recentContribution;

    return {
      word: normalized,
      totalCount,
      recentCount,
      ageHours: ageHours.toFixed(2),
      lambda: this.lambda,
      decayFactor: decayFactor.toFixed(4),
      formula: `${totalCount} × e^(-${this.lambda} × ${ageHours.toFixed(2)}) + ${this.recentBoost} × ${recentCount}`,
      baseContribution: baseContribution.toFixed(2),
      recentContribution: recentContribution.toFixed(2),
      finalScore: finalScore.toFixed(2),
    };
  }

  /**
   * Get stats about the trending service.
   */
  getStats() {
    return {
      trackedQueries: this.queryHistory.size,
      lambda: this.lambda,
      recentBoost: this.recentBoost,
      recentWindowHours: this.recentWindowMs / 3_600_000,
    };
  }

  destroy() {
    clearInterval(this._scoreInterval);
  }
}

module.exports = TrendingService;
