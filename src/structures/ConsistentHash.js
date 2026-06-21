/**
 * Consistent Hashing Ring
 * =======================
 * Implements a virtual-node consistent hash ring for distributing
 * cache keys across multiple cache nodes.
 *
 * Design:
 *  - Each physical node gets `virtualNodes` slots on the ring
 *  - Keys are hashed using FNV-1a (fast, low collision)
 *  - Ring is kept sorted; binary search finds the correct node
 *
 * This ensures:
 *  - Minimal key remapping when nodes are added/removed
 *  - Even distribution of keys across nodes
 */

class ConsistentHash {
  /**
   * @param {string[]} nodes       - Initial node names (e.g. ['cache-1','cache-2'])
   * @param {number}   virtualNodes - Virtual copies per node (default 150)
   */
  constructor(nodes = [], virtualNodes = 150) {
    this.virtualNodes = virtualNodes;
    this.ring = new Map();    // hash -> nodeName
    this.sortedKeys = [];     // sorted array of hash values
    this.nodes = new Set();   // physical node names

    for (const node of nodes) {
      this.addNode(node);
    }
  }

  /**
   * FNV-1a 32-bit hash — fast, good distribution
   */
  _hash(key) {
    let hash = 2166136261; // FNV offset basis
    for (let i = 0; i < key.length; i++) {
      hash ^= key.charCodeAt(i);
      hash = (hash * 16777619) >>> 0; // FNV prime, keep 32-bit
    }
    return hash;
  }

  /**
   * Add a physical node and its virtual copies to the ring.
   */
  addNode(nodeName) {
    if (this.nodes.has(nodeName)) return;
    this.nodes.add(nodeName);

    for (let i = 0; i < this.virtualNodes; i++) {
      const virtualKey = `${nodeName}#VN${i}`;
      const hash = this._hash(virtualKey);
      this.ring.set(hash, nodeName);
      this.sortedKeys.push(hash);
    }

    // Keep ring sorted for binary search
    this.sortedKeys.sort((a, b) => a - b);
  }

  /**
   * Remove a physical node and its virtual copies from the ring.
   */
  removeNode(nodeName) {
    if (!this.nodes.has(nodeName)) return;
    this.nodes.delete(nodeName);

    for (let i = 0; i < this.virtualNodes; i++) {
      const virtualKey = `${nodeName}#VN${i}`;
      const hash = this._hash(virtualKey);
      this.ring.delete(hash);
    }

    this.sortedKeys = this.sortedKeys.filter(k => this.ring.has(k));
  }

  /**
   * Binary search: find the index of the first key >= target.
   * If none found, wrap around to 0 (circular ring).
   */
  _binarySearch(target) {
    let lo = 0, hi = this.sortedKeys.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.sortedKeys[mid] < target) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    return this.sortedKeys[lo] >= target ? lo : -1;
  }

  /**
   * Get the cache node responsible for a given key.
   * @returns {string|null} node name or null if ring is empty
   */
  getNode(key) {
    if (this.ring.size === 0) return null;
    const hash = this._hash(key);
    const idx = this._binarySearch(hash);

    // Wrap around to first node if past the end
    const ringKey = idx === -1
      ? this.sortedKeys[0]
      : this.sortedKeys[idx];

    return this.ring.get(ringKey);
  }

  /**
   * Get detailed routing info for a key (used by /cache/debug).
   */
  debugRoute(key) {
    if (this.ring.size === 0) {
      return { key, error: 'Ring is empty' };
    }

    const hash = this._hash(key);
    const idx = this._binarySearch(hash);
    const actualIdx = idx === -1 ? 0 : idx;
    const ringKey = this.sortedKeys[actualIdx];
    const assignedNode = this.ring.get(ringKey);

    // Get predecessor and successor on the ring
    const prevIdx = (actualIdx - 1 + this.sortedKeys.length) % this.sortedKeys.length;
    const nextIdx = (actualIdx + 1) % this.sortedKeys.length;

    // Collect load distribution (approximate, based on virtual nodes)
    const distribution = {};
    for (const node of this.nodes) {
      distribution[node] = 0;
    }
    for (const [, nodeName] of this.ring) {
      distribution[nodeName] = (distribution[nodeName] || 0) + 1;
    }
    // Convert to percentages
    const total = this.sortedKeys.length;
    for (const node in distribution) {
      distribution[node] = `${((distribution[node] / total) * 100).toFixed(1)}%`;
    }

    return {
      key,
      keyHash: hash,
      assignedNode,
      ringPosition: actualIdx,
      ringSize: this.sortedKeys.length,
      totalPhysicalNodes: this.nodes.size,
      virtualNodesPerNode: this.virtualNodes,
      predecessorHash: this.sortedKeys[prevIdx],
      successorHash: this.sortedKeys[nextIdx],
      nodeLoadDistribution: distribution,
      allNodes: Array.from(this.nodes),
    };
  }

  /**
   * Get all nodes and their virtual node count.
   */
  getNodeInfo() {
    const info = {};
    for (const node of this.nodes) {
      info[node] = { virtualNodes: this.virtualNodes };
    }
    return info;
  }
}

module.exports = ConsistentHash;
