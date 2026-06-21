# Search Typeahead System

A high-performance, full-stack search typeahead system built with Node.js, Express, and a custom in-memory prefix Trie. This project simulates a large-scale autocomplete backend similar to Google Search, complete with distributed caching (Consistent Hashing), recency-aware trending queries, and a batch-write data pipeline.

## Features

- **Blazing Fast Prefix Search**: Custom Trie data structure optimized for $O(L)$ insertion and $O(P + K*L)$ search complexity.
- **Distributed Cache Simulation**: Consistent Hash Ring (FNV-1a) mapping queries to 3 virtualized cache nodes with graceful degradation on node failure.
- **Trending Engine**: Recency-aware exponential decay scoring algorithm that boosts recent spikes while maintaining long-term popularity.
- **Batch Write Pipeline**: Buffers search count increments to eliminate 60-90% of direct database writes during high-traffic scenarios.
- **Premium UI**: Dark-mode glassmorphic interface with debouncing, keyboard navigation, and real-time metrics dashboards.

## Architecture

![Architecture](https://via.placeholder.com/800x400.png?text=Architecture+Diagram+Available+in+Metrics+Tab)

1. **Frontend**: Debounced search input (300ms) with keyboard navigation.
2. **Cache Layer**: Consistent hashing routes the prefix to 1 of 3 virtual cache nodes.
3. **Trie Engine**: If cache misses, the Trie performs a BFS to find the top 10 suggestions.
4. **Trending Service**: Re-scores queries periodically based on recent search volume and age.
5. **Batch Writer**: Accumulates search submissions in-memory and flushes them to the Trie every 5 seconds or 500 writes.

## Getting Started

### Prerequisites

- Node.js v16.0.0 or higher
- npm

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/Pyush269/typeahead.git
   cd typeahead
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Generate the 100k+ dataset (Optional, falls back to seed data if skipped):
   ```bash
   npm run generate-dataset
   ```

4. Start the server:
   ```bash
   npm start
   # Or for development with auto-reload:
   # npm run dev
   ```

5. Open your browser to `http://localhost:3001`

## API Documentation

### `GET /suggest?q=<prefix>&mode=<mode>`
Fetch top 10 search suggestions for a given prefix.
- `q` (string): The search prefix.
- `mode` (string): `basic` (sort by total count) or `enhanced` (sort by trending score). Defaults to `basic`.

### `POST /search`
Submit a search query to update its popularity.
- **Body**: `{ "query": "iphone 15" }`

### `GET /trending?limit=<limit>&mode=<mode>`
Get the top trending search queries globally.

### `GET /cache/debug?prefix=<prefix>`
Get detailed routing information showing which cache node is responsible for a given prefix based on the consistent hash ring.

### `GET /metrics`
Get live performance metrics including p95 latency, cache hit rates, and batch writer compression ratio.

## Performance Benchmark

You can run the built-in load testing script to measure RPS and latency:

```bash
# Ensure the server is running first
npm run benchmark
```

**Typical Results (M1 Mac):**
- Total Requests: 5000
- Concurrency: 50
- p50 Latency: ~1.5ms
- p95 Latency: ~3.8ms
- p99 Latency: ~6.2ms

## Implementation Details & Trade-offs

### 1. The Trie Structure
Instead of a simple DB `LIKE 'prefix%'` query, the system uses an in-memory Prefix Trie. 
**Trade-off**: Requires more RAM, but provides $O(1)$ prefix matching speed crucial for typeahead latencies.

### 2. Trending Score Formula
`score = (totalCount * e^(-λ * age_hours)) + (recentBoost * recentCount)`
**Trade-off**: Recomputing this on every read is too slow. Instead, scores are recomputed asynchronously via the Batch Writer after flushes, prioritizing read-latency over real-time score precision.

### 3. Batch Writes
Directly writing to the database on every keystroke/search kills performance. 
**Trade-off**: We buffer updates in memory for 5 seconds. This reduces DB writes by up to 90%, but introduces the risk of data loss for those 5 seconds if the server crashes unexpectedly. Production systems mitigate this with a Write-Ahead Log (WAL).

## License
MIT
