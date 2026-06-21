/**
 * Trie Data Structure
 * ==================
 * A prefix tree optimized for fast typeahead suggestions.
 * Each node stores its character, children map, and end-of-word data.
 *
 * Time Complexity:
 *   - insert:  O(L) where L = word length
 *   - suggest: O(P + K*L) where P = prefix length, K = results, L = avg word length
 *   - update:  O(L)
 */

class TrieNode {
  constructor() {
    this.children = new Map(); // char -> TrieNode
    this.isEnd = false;
    this.word = null;
    this.count = 0;        // total search count
    this.score = 0;        // trending score (decayed)
  }
}

class Trie {
  constructor() {
    this.root = new TrieNode();
    this.totalWords = 0;
  }

  /**
   * Insert or update a word with its count.
   * If word already exists, we update the count.
   */
  insert(word, count = 1) {
    if (!word || typeof word !== 'string') return;
    const normalized = word.toLowerCase().trim();
    if (!normalized) return;

    let node = this.root;
    for (const char of normalized) {
      if (!node.children.has(char)) {
        node.children.set(char, new TrieNode());
      }
      node = node.children.get(char);
    }

    if (!node.isEnd) {
      this.totalWords++;
    }
    node.isEnd = true;
    node.word = normalized;
    node.count = count;
    node.score = count; // initial score equals count
  }

  /**
   * Update a word's count by delta.
   * Creates the word if it doesn't exist.
   */
  updateCount(word, delta = 1) {
    if (!word) return;
    const normalized = word.toLowerCase().trim();
    if (!normalized) return;

    let node = this.root;
    for (const char of normalized) {
      if (!node.children.has(char)) {
        node.children.set(char, new TrieNode());
      }
      node = node.children.get(char);
    }

    if (!node.isEnd) {
      this.totalWords++;
      node.isEnd = true;
      node.word = normalized;
    }
    node.count += delta;
    node.score += delta;
  }

  /**
   * Update the trending score of a word (used by TrendingService).
   */
  updateScore(word, score) {
    const normalized = word?.toLowerCase().trim();
    if (!normalized) return;
    const node = this._findNode(normalized);
    if (node && node.isEnd) {
      node.score = score;
    }
  }

  /**
   * Return the node at the end of the prefix path, or null.
   */
  _findNode(prefix) {
    let node = this.root;
    for (const char of prefix) {
      if (!node.children.has(char)) return null;
      node = node.children.get(char);
    }
    return node;
  }

  /**
   * Get node's count for a word
   */
  getCount(word) {
    const normalized = word?.toLowerCase().trim();
    if (!normalized) return 0;
    const node = this._findNode(normalized);
    return (node && node.isEnd) ? node.count : 0;
  }

  /**
   * Suggest top-N completions for a given prefix.
   * Uses BFS/priority approach — collects all candidates then sorts.
   *
   * @param {string} prefix
   * @param {number} limit - max suggestions (default 10)
   * @param {string} mode  - 'basic' (by count) | 'enhanced' (by score)
   * @returns {Array<{word, count, score}>}
   */
  suggest(prefix, limit = 10, mode = 'basic') {
    if (!prefix && prefix !== '') return [];
    const normalized = prefix.toLowerCase().trim();

    // Find the node at the end of the prefix
    const startNode = this._findNode(normalized);
    if (!startNode) return [];

    // BFS to collect all terminal nodes under this prefix
    const results = [];
    const queue = [startNode];

    while (queue.length > 0 && results.length < 5000) {
      const node = queue.shift();
      if (node.isEnd) {
        results.push({
          word: node.word,
          count: node.count,
          score: node.score,
        });
      }
      for (const child of node.children.values()) {
        queue.push(child);
      }
    }

    // Sort by the chosen ranking field
    const sortKey = mode === 'enhanced' ? 'score' : 'count';
    results.sort((a, b) => b[sortKey] - a[sortKey]);

    return results.slice(0, limit);
  }

  /**
   * Suggest and return just the word strings (for API response).
   */
  suggestWords(prefix, limit = 10, mode = 'basic') {
    return this.suggest(prefix, limit, mode).map(r => r.word);
  }

  /**
   * Get top-N words overall (no prefix filter).
   * Used for trending searches.
   */
  getTopWords(limit = 10, mode = 'basic') {
    return this.suggest('', limit, mode);
  }

  get size() {
    return this.totalWords;
  }
}

module.exports = Trie;
