/**
 * Cache Manager
 * =============
 * Simulates a distributed cache using consistent hashing.
 * Each "cache node" is an in-memory Map with TTL support.
 *
 * In production this would be replaced by Redis Cluster or Memcached,
 * but the routing logic (consistent hashing) is identical.
 *
 * Features:
 *  - Per-node in-memory stores
 *  - TTL-based expiry
 *  - Hit/miss tracking per node
 *  - Node failure simulation (graceful degradation)
 */

const ConsistentHash = require('../structures/ConsistentHash');

class CacheNode {
  constructor(name) {
    this.name = name;
    this.store = new Map();
    this.hits = 0;
    this.misses = 0;
    this.evictions = 0;
    this.healthy = true;
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses++;
      return null;
    }
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      this.evictions++;
      this.misses++;
      return null;
    }
    this.hits++;
    return entry.value;
  }

  set(key, value, ttlMs = 30000) {
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
      createdAt: Date.now(),
    });
  }

  delete(key) {
    return this.store.delete(key);
  }

  /**
   * Invalidate all keys that start with a prefix pattern.
   * Used when a search count changes to invalidate related suggestions.
   */
  invalidateByPrefix(prefix) {
    const toDelete = [];
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        toDelete.push(key);
      }
    }
    for (const key of toDelete) {
      this.store.delete(key);
    }
    return toDelete.length;
  }

  getStats() {
    const total = this.hits + this.misses;
    return {
      name: this.name,
      healthy: this.healthy,
      hits: this.hits,
      misses: this.misses,
      evictions: this.evictions,
      hitRate: total > 0 ? `${((this.hits / total) * 100).toFixed(1)}%` : '0%',
      keysStored: this.store.size,
    };
  }
}

class CacheManager {
  /**
   * @param {string[]} nodeNames   - Cache node identifiers
   * @param {number}   ttlMs       - Default TTL in milliseconds (default 30s)
   * @param {number}   virtualNodes - Virtual nodes per physical node
   */
  constructor(nodeNames = ['cache-node-1', 'cache-node-2', 'cache-node-3'], ttlMs = 30000, virtualNodes = 150) {
    this.defaultTtl = ttlMs;
    this.ring = new ConsistentHash(nodeNames, virtualNodes);

    // Create in-memory store for each node
    this.cacheNodes = new Map();
    for (const name of nodeNames) {
      this.cacheNodes.set(name, new CacheNode(name));
    }

    this.totalRequests = 0;
    this.globalHits = 0;
    this.globalMisses = 0;
  }

  /**
   * Normalize a prefix key for caching.
   * We cache per (prefix, mode) combination.
   */
  _cacheKey(prefix, mode = 'basic') {
    return `suggest:${mode}:${prefix.toLowerCase().trim()}`;
  }

  /**
   * Get suggestions from the appropriate cache node.
   * @returns {string[]|null} cached results or null on miss
   */
  get(prefix, mode = 'basic') {
    this.totalRequests++;
    const key = this._cacheKey(prefix, mode);
    const nodeName = this.ring.getNode(key);
    if (!nodeName) return null;

    const node = this.cacheNodes.get(nodeName);
    if (!node || !node.healthy) {
      // Graceful degradation: try next node on the ring
      const fallback = this._getFallbackNode(nodeName);
      if (!fallback) return null;
      const result = fallback.get(key);
      if (result) this.globalHits++;
      else this.globalMisses++;
      return result;
    }

    const result = node.get(key);
    if (result !== null) this.globalHits++;
    else this.globalMisses++;
    return result;
  }

  /**
   * Store suggestions in the appropriate cache node.
   */
  set(prefix, results, mode = 'basic', ttlMs = null) {
    const key = this._cacheKey(prefix, mode);
    const nodeName = this.ring.getNode(key);
    if (!nodeName) return;

    const node = this.cacheNodes.get(nodeName);
    if (!node || !node.healthy) return;

    node.set(key, results, ttlMs || this.defaultTtl);
  }

  /**
   * Invalidate cache entries for a specific prefix and all its sub-prefixes.
   * Called when a search count is updated.
   */
  invalidate(word) {
    const normalized = word.toLowerCase().trim();
    let totalInvalidated = 0;

    // Invalidate all prefix cache entries that could contain this word
    for (let i = 1; i <= normalized.length; i++) {
      const prefix = normalized.substring(0, i);
      for (const mode of ['basic', 'enhanced']) {
        const key = this._cacheKey(prefix, mode);
        const nodeName = this.ring.getNode(key);
        if (!nodeName) continue;
        const node = this.cacheNodes.get(nodeName);
        if (node) {
          node.delete(key);
          totalInvalidated++;
        }
      }
    }
    return totalInvalidated;
  }

  /**
   * Simulate node failure for demonstration purposes.
   */
  failNode(nodeName) {
    const node = this.cacheNodes.get(nodeName);
    if (node) {
      node.healthy = false;
      console.log(`[CacheManager] Node ${nodeName} marked as UNHEALTHY`);
    }
  }

  /**
   * Restore a failed node.
   */
  recoverNode(nodeName) {
    const node = this.cacheNodes.get(nodeName);
    if (node) {
      node.healthy = true;
      console.log(`[CacheManager] Node ${nodeName} marked as HEALTHY`);
    }
  }

  /**
   * Get fallback node when primary is unhealthy.
   * Walks the ring clockwise to find a healthy node.
   */
  _getFallbackNode(failedNodeName) {
    const nodes = Array.from(this.cacheNodes.values());
    const healthy = nodes.filter(n => n.healthy && n.name !== failedNodeName);
    return healthy.length > 0 ? healthy[0] : null;
  }

  /**
   * Debug routing info — delegates to ConsistentHash.
   */
  debugRoute(prefix, mode = 'basic') {
    const key = this._cacheKey(prefix, mode);
    return {
      ...this.ring.debugRoute(key),
      cacheKey: key,
      prefix,
      mode,
    };
  }

  /**
   * Aggregate stats across all nodes.
   */
  getStats() {
    const nodeStats = Array.from(this.cacheNodes.values()).map(n => n.getStats());
    const totalHits = nodeStats.reduce((s, n) => s + n.hits, 0);
    const totalMisses = nodeStats.reduce((s, n) => s + n.misses, 0);
    const total = totalHits + totalMisses;

    return {
      globalHitRate: total > 0 ? `${((totalHits / total) * 100).toFixed(1)}%` : '0%',
      totalRequests: this.totalRequests,
      totalHits,
      totalMisses,
      nodes: nodeStats,
    };
  }
}

module.exports = CacheManager;
