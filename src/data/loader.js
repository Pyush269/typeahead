/**
 * Data Loader
 * ===========
 * Loads the query dataset from data/queries.json into the Trie.
 * The dataset contains ~100k+ search queries with counts.
 *
 * Falls back to a built-in seed dataset if the file isn't found.
 */

const fs = require('fs');
const path = require('path');

/**
 * Load queries from file and insert into trie.
 * @param {Trie} trie
 * @returns {{ loaded: number, source: string }}
 */
function loadDataset(trie) {
  const filePath = path.join(__dirname, '../../data/queries.json');

  let queries = [];
  let source = 'file';

  if (fs.existsSync(filePath)) {
    try {
      const raw = fs.readFileSync(filePath, 'utf-8');
      queries = JSON.parse(raw);
      console.log(`[Loader] Loaded ${queries.length} queries from ${filePath}`);
    } catch (err) {
      console.error(`[Loader] Failed to parse dataset: ${err.message}`);
      queries = getSeedData();
      source = 'seed-fallback';
    }
  } else {
    console.warn(`[Loader] Dataset not found at ${filePath}, using built-in seed data`);
    queries = getSeedData();
    source = 'seed';
  }

  let loaded = 0;
  for (const item of queries) {
    const word = (item.query || item.word || item.keyword || '').toString().trim();
    const count = parseInt(item.count || item.frequency || 1, 10);
    if (word && word.length > 0 && word.length <= 200) {
      trie.insert(word, count);
      loaded++;
    }
  }

  console.log(`[Loader] Inserted ${loaded} queries into Trie (source: ${source})`);
  return { loaded, source };
}

/**
 * Built-in seed dataset — covers common search query patterns.
 * Used as fallback if no external dataset is available.
 */
function getSeedData() {
  return [
    // Technology
    { query: 'iphone', count: 980000 },
    { query: 'iphone 15', count: 650000 },
    { query: 'iphone 15 pro', count: 420000 },
    { query: 'iphone 14', count: 380000 },
    { query: 'iphone charger', count: 320000 },
    { query: 'iphone cases', count: 280000 },
    { query: 'iphone 15 pro max', count: 250000 },
    { query: 'iphone se', count: 200000 },
    { query: 'iphone 13', count: 190000 },
    { query: 'iphone repair', count: 150000 },
    { query: 'samsung galaxy', count: 820000 },
    { query: 'samsung galaxy s24', count: 540000 },
    { query: 'samsung galaxy s23', count: 410000 },
    { query: 'samsung galaxy a54', count: 280000 },
    { query: 'samsung galaxy fold', count: 220000 },
    { query: 'samsung tv', count: 680000 },
    { query: 'samsung laptop', count: 320000 },
    { query: 'macbook pro', count: 760000 },
    { query: 'macbook air', count: 580000 },
    { query: 'macbook pro m3', count: 340000 },
    { query: 'mac mini', count: 180000 },
    { query: 'apple watch', count: 640000 },
    { query: 'apple watch series 9', count: 380000 },
    { query: 'apple airpods', count: 520000 },
    { query: 'airpods pro', count: 410000 },
    { query: 'airpods max', count: 220000 },
    { query: 'laptop', count: 1200000 },
    { query: 'laptop deals', count: 480000 },
    { query: 'laptop for students', count: 360000 },
    { query: 'gaming laptop', count: 540000 },
    { query: 'dell laptop', count: 380000 },
    { query: 'hp laptop', count: 420000 },
    { query: 'lenovo laptop', count: 290000 },
    { query: 'asus laptop', count: 260000 },
    // Programming
    { query: 'java tutorial', count: 430000 },
    { query: 'java programming', count: 380000 },
    { query: 'java spring boot', count: 290000 },
    { query: 'java interview questions', count: 240000 },
    { query: 'python tutorial', count: 680000 },
    { query: 'python for beginners', count: 520000 },
    { query: 'python pandas', count: 340000 },
    { query: 'python numpy', count: 280000 },
    { query: 'python django', count: 220000 },
    { query: 'python flask', count: 190000 },
    { query: 'javascript tutorial', count: 580000 },
    { query: 'javascript es6', count: 320000 },
    { query: 'javascript async await', count: 240000 },
    { query: 'react js tutorial', count: 460000 },
    { query: 'react hooks', count: 320000 },
    { query: 'react native', count: 280000 },
    { query: 'nodejs tutorial', count: 380000 },
    { query: 'nodejs express', count: 260000 },
    { query: 'typescript tutorial', count: 340000 },
    { query: 'golang tutorial', count: 220000 },
    { query: 'rust programming', count: 180000 },
    { query: 'machine learning', count: 720000 },
    { query: 'machine learning python', count: 480000 },
    { query: 'machine learning tutorial', count: 360000 },
    { query: 'deep learning', count: 540000 },
    { query: 'neural network', count: 420000 },
    { query: 'data science', count: 680000 },
    { query: 'data science python', count: 380000 },
    { query: 'artificial intelligence', count: 820000 },
    { query: 'chatgpt', count: 1500000 },
    { query: 'chatgpt login', count: 980000 },
    { query: 'chatgpt api', count: 540000 },
    { query: 'openai', count: 760000 },
    { query: 'github', count: 920000 },
    { query: 'github copilot', count: 380000 },
    { query: 'docker tutorial', count: 320000 },
    { query: 'kubernetes tutorial', count: 240000 },
    { query: 'aws tutorial', count: 420000 },
    { query: 'aws lambda', count: 280000 },
    { query: 'system design', count: 480000 },
    { query: 'system design interview', count: 340000 },
    { query: 'leetcode', count: 640000 },
    { query: 'leetcode problems', count: 420000 },
    // E-commerce & Shopping
    { query: 'amazon', count: 2400000 },
    { query: 'amazon deals', count: 680000 },
    { query: 'amazon prime', count: 540000 },
    { query: 'amazon kindle', count: 280000 },
    { query: 'flipkart', count: 1200000 },
    { query: 'flipkart sale', count: 480000 },
    { query: 'myntra', count: 480000 },
    { query: 'myntra sale', count: 280000 },
    { query: 'sneakers', count: 560000 },
    { query: 'nike shoes', count: 480000 },
    { query: 'adidas shoes', count: 420000 },
    { query: 'running shoes', count: 380000 },
    { query: 'headphones', count: 620000 },
    { query: 'headphones wireless', count: 420000 },
    { query: 'sony headphones', count: 320000 },
    { query: 'bose headphones', count: 260000 },
    { query: 'noise cancelling headphones', count: 340000 },
    { query: 'smart tv', count: 580000 },
    { query: 'smart tv 55 inch', count: 340000 },
    { query: 'lg tv', count: 380000 },
    { query: 'sony tv', count: 320000 },
    // Travel
    { query: 'flights', count: 1100000 },
    { query: 'cheap flights', count: 780000 },
    { query: 'flights to london', count: 420000 },
    { query: 'flights to new york', count: 380000 },
    { query: 'hotels', count: 920000 },
    { query: 'hotels near me', count: 680000 },
    { query: 'hotels in paris', count: 320000 },
    { query: 'airbnb', count: 760000 },
    { query: 'travel packages', count: 380000 },
    { query: 'visa application', count: 420000 },
    { query: 'passport renewal', count: 320000 },
    // Health & Fitness
    { query: 'workout', count: 640000 },
    { query: 'workout at home', count: 480000 },
    { query: 'yoga for beginners', count: 380000 },
    { query: 'diet plan', count: 420000 },
    { query: 'keto diet', count: 360000 },
    { query: 'intermittent fasting', count: 320000 },
    { query: 'protein powder', count: 380000 },
    { query: 'creatine', count: 280000 },
    { query: 'gym near me', count: 540000 },
    // Finance
    { query: 'bitcoin price', count: 820000 },
    { query: 'bitcoin', count: 1100000 },
    { query: 'ethereum', count: 640000 },
    { query: 'crypto', count: 780000 },
    { query: 'stock market', count: 860000 },
    { query: 'stock market today', count: 580000 },
    { query: 'nifty 50', count: 480000 },
    { query: 'sensex', count: 420000 },
    { query: 'mutual funds', count: 560000 },
    { query: 'sip investment', count: 380000 },
    // Food
    { query: 'pizza near me', count: 720000 },
    { query: 'pizza recipe', count: 480000 },
    { query: 'burger near me', count: 540000 },
    { query: 'chicken recipe', count: 620000 },
    { query: 'pasta recipe', count: 480000 },
    { query: 'biryani recipe', count: 380000 },
    { query: 'zomato', count: 640000 },
    { query: 'swiggy', count: 580000 },
    // Entertainment
    { query: 'netflix', count: 1400000 },
    { query: 'netflix movies', count: 680000 },
    { query: 'netflix new releases', count: 420000 },
    { query: 'spotify', count: 980000 },
    { query: 'youtube', count: 2100000 },
    { query: 'youtube music', count: 540000 },
    { query: 'instagram', count: 1800000 },
    { query: 'instagram reels', count: 680000 },
    { query: 'twitter', count: 980000 },
    { query: 'tiktok', count: 1200000 },
    { query: 'reddit', count: 860000 },
    // Education
    { query: 'coursera', count: 480000 },
    { query: 'udemy', count: 560000 },
    { query: 'khan academy', count: 420000 },
    { query: 'edx courses', count: 280000 },
    { query: 'gate exam', count: 380000 },
    { query: 'upsc syllabus', count: 480000 },
    { query: 'jee mains', count: 420000 },
    { query: 'neet exam', count: 380000 },
    // News
    { query: 'news today', count: 980000 },
    { query: 'india news', count: 720000 },
    { query: 'world news', count: 640000 },
    { query: 'bbc news', count: 480000 },
    { query: 'weather today', count: 860000 },
    { query: 'weather forecast', count: 540000 },
  ];
}

module.exports = { loadDataset };
