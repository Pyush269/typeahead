/**
 * Benchmark Script
 * ================
 * Simulates high-traffic search typeahead load to measure latency
 * and system performance under stress.
 * 
 * Usage: node scripts/benchmark.js
 */

const http = require('http');

const PORT = 3001;
const HOST = 'localhost';
const CONCURRENCY = 50;
const TOTAL_REQUESTS = 5000;

const testQueries = [
  'iphone', 'java', 'samsung', 'macbook', 'python', 'react', 'amazon',
  'flights to', 'hotel', 'bitcoin', 'how to', 'best laptop', 'weather'
];

let completed = 0;
let errors = 0;
const latencies = [];
const startTotal = Date.now();

function makeRequest(query) {
  return new Promise((resolve) => {
    const start = performance.now();
    
    const req = http.get(`http://${HOST}:${PORT}/suggest?q=${encodeURIComponent(query)}&mode=enhanced`, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        if (res.statusCode === 200) {
          latencies.push(performance.now() - start);
        } else {
          errors++;
        }
        completed++;
        resolve();
      });
    });
    
    req.on('error', (err) => {
      errors++;
      completed++;
      resolve();
    });
    
    // Quick timeout for load testing
    req.setTimeout(2000, () => {
      req.destroy();
      errors++;
      completed++;
      resolve();
    });
  });
}

function getRandomQuery() {
  const base = testQueries[Math.floor(Math.random() * testQueries.length)];
  // Pick random substring to simulate typing
  const len = Math.floor(Math.random() * base.length) + 1;
  return base.substring(0, len);
}

async function runBenchmark() {
  console.log(`🚀 Starting benchmark: ${TOTAL_REQUESTS} requests, ${CONCURRENCY} concurrency...`);
  
  let active = 0;
  let index = 0;
  
  return new Promise((resolve) => {
    function spawn() {
      while (active < CONCURRENCY && index < TOTAL_REQUESTS) {
        active++;
        index++;
        
        makeRequest(getRandomQuery()).then(() => {
          active--;
          if (completed % 500 === 0) {
            console.log(`Progress: ${completed}/${TOTAL_REQUESTS}`);
          }
          if (completed >= TOTAL_REQUESTS) {
            resolve();
          } else {
            spawn();
          }
        });
      }
    }
    
    spawn();
  });
}

function printStats() {
  const totalTimeMs = Date.now() - startTotal;
  const sorted = latencies.sort((a, b) => a - b);
  
  const p50 = sorted[Math.floor(sorted.length * 0.50)] || 0;
  const p95 = sorted[Math.floor(sorted.length * 0.95)] || 0;
  const p99 = sorted[Math.floor(sorted.length * 0.99)] || 0;
  
  const rps = (TOTAL_REQUESTS / (totalTimeMs / 1000)).toFixed(2);
  
  console.log('\n📊 Benchmark Results');
  console.log('====================');
  console.log(`Total Requests: ${TOTAL_REQUESTS}`);
  console.log(`Concurrency:    ${CONCURRENCY}`);
  console.log(`Time Taken:     ${totalTimeMs}ms`);
  console.log(`Errors:         ${errors}`);
  console.log(`Req/Sec (RPS):  ${rps}`);
  console.log('\nLatency (ms):');
  console.log(`  p50 (Median): ${p50.toFixed(2)}ms`);
  console.log(`  p95:          ${p95.toFixed(2)}ms`);
  console.log(`  p99:          ${p99.toFixed(2)}ms`);
  
  if (errors > 0) {
    console.log('\n⚠️ Some requests failed. Ensure the server is running on port 3001.');
  }
}

// Start
http.get(`http://${HOST}:${PORT}/health`, (res) => {
  if (res.statusCode === 200) {
    runBenchmark().then(printStats);
  } else {
    console.error('Server is not healthy. Run `npm start` first.');
    process.exit(1);
  }
}).on('error', () => {
  console.error('Could not connect to server. Run `npm start` first.');
  process.exit(1);
});
