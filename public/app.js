// Configuration
const API_URL = ''; // Relative to origin
let searchMode = 'basic'; // 'basic' | 'enhanced'
let trendMode = 'enhanced';

// DOM Elements
const searchInput = document.getElementById('searchInput');
const suggestionsDropdown = document.getElementById('suggestions');
const suggestionsList = document.getElementById('suggestionsList');
const resultCard = document.getElementById('searchResult');
const resultMessage = document.getElementById('resultMessage');
const resultQuery = document.getElementById('resultQuery');
const statusIcon = document.getElementById('statusIcon');
const statusText = document.getElementById('statusText');
const modeIndicator = document.getElementById('modeIndicator');

// State
let selectedSuggestionIndex = -1;
let currentSuggestions = [];
let debounceTimer;

// ── Search & Suggestions ──────────────────────────────────────────────────────

// Debounced input handler
searchInput.addEventListener('input', (e) => {
  const query = e.target.value;
  
  clearTimeout(debounceTimer);
  
  if (query.trim().length === 0) {
    hideSuggestions();
    updateStatus('⚡', 'Ready — start typing for suggestions');
    return;
  }
  
  updateStatus('⏳', 'Fetching suggestions...');
  
  debounceTimer = setTimeout(() => {
    fetchSuggestions(query);
  }, 300); // 300ms debounce
});

// Keyboard navigation
searchInput.addEventListener('keydown', (e) => {
  if (currentSuggestions.length === 0) {
    if (e.key === 'Enter') submitSearch();
    return;
  }
  
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    selectedSuggestionIndex = Math.min(selectedSuggestionIndex + 1, currentSuggestions.length - 1);
    renderSuggestions();
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    selectedSuggestionIndex = Math.max(selectedSuggestionIndex - 1, -1);
    renderSuggestions();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (selectedSuggestionIndex >= 0) {
      searchInput.value = currentSuggestions[selectedSuggestionIndex];
      hideSuggestions();
    }
    submitSearch();
  } else if (e.key === 'Escape') {
    hideSuggestions();
  }
});

async function fetchSuggestions(prefix) {
  try {
    const start = performance.now();
    const res = await fetch(`${API_URL}/suggest?q=${encodeURIComponent(prefix)}&mode=${searchMode}`);
    if (!res.ok) throw new Error('API Error');
    const data = await res.json();
    const latency = Math.round(performance.now() - start);
    
    currentSuggestions = data;
    selectedSuggestionIndex = -1;
    
    if (data.length > 0) {
      renderSuggestions();
      showSuggestions();
      updateStatus('✅', `Found ${data.length} suggestions in ${latency}ms`);
    } else {
      hideSuggestions();
      updateStatus('🔍', 'No suggestions found');
    }
  } catch (err) {
    console.error(err);
    updateStatus('❌', 'Error fetching suggestions');
  }
}

function renderSuggestions() {
  suggestionsList.innerHTML = '';
  
  const prefix = searchInput.value.trim().toLowerCase();
  
  currentSuggestions.forEach((sug, idx) => {
    const li = document.createElement('li');
    li.className = `suggestion-item ${idx === selectedSuggestionIndex ? 'selected' : ''}`;
    
    // Highlight matching prefix
    const lowerSug = sug.toLowerCase();
    let displayHtml = sug;
    if (lowerSug.startsWith(prefix)) {
      displayHtml = `<strong>${sug.substring(0, prefix.length)}</strong>${sug.substring(prefix.length)}`;
    }
    
    li.innerHTML = `
      <div class="suggestion-icon">🔍</div>
      <div class="suggestion-text">${displayHtml}</div>
    `;
    
    li.addEventListener('click', () => {
      searchInput.value = sug;
      hideSuggestions();
      submitSearch();
    });
    
    suggestionsList.appendChild(li);
  });
}

function showSuggestions() {
  suggestionsDropdown.hidden = false;
  searchInput.setAttribute('aria-expanded', 'true');
  modeIndicator.textContent = searchMode === 'enhanced' ? '🔥 Trending' : '📊 Count';
}

function hideSuggestions() {
  suggestionsDropdown.hidden = true;
  searchInput.setAttribute('aria-expanded', 'false');
  currentSuggestions = [];
  selectedSuggestionIndex = -1;
}

async function submitSearch() {
  const query = searchInput.value.trim();
  if (!query) return;
  
  hideSuggestions();
  
  try {
    const res = await fetch(`${API_URL}/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query })
    });
    
    const data = await res.json();
    
    resultMessage.textContent = 'Search Submitted Successfully';
    resultQuery.textContent = data.query;
    resultCard.hidden = false;
    
    updateStatus('✅', 'Search query registered');
    showToast(`Search submitted: ${data.query}`);
    
    setTimeout(() => {
      resultCard.hidden = true;
    }, 4000);
    
  } catch (err) {
    console.error(err);
    showToast('Failed to submit search', true);
  }
}

function setMode(mode) {
  searchMode = mode;
  document.getElementById('modeBasic').classList.toggle('active', mode === 'basic');
  document.getElementById('modeEnhanced').classList.toggle('active', mode === 'enhanced');
  
  // Re-fetch if there's input
  if (searchInput.value.trim()) {
    fetchSuggestions(searchInput.value.trim());
  }
}

// ── Trending Tab ──────────────────────────────────────────────────────────────

function setTrendMode(mode) {
  trendMode = mode;
  document.getElementById('trendModeBasic').classList.toggle('active', mode === 'basic');
  document.getElementById('trendModeEnhanced').classList.toggle('active', mode === 'enhanced');
  loadTrending();
}

async function loadTrending() {
  const grid = document.getElementById('trendingGrid');
  grid.innerHTML = '<div class="loading-state"><div class="spinner"></div><span>Loading trending queries...</span></div>';
  
  try {
    const res = await fetch(`${API_URL}/trending?limit=12&mode=${trendMode}`);
    const data = await res.json();
    
    grid.innerHTML = '';
    
    if (data.length === 0) {
      grid.innerHTML = '<div class="loading-state">No trending data available yet.</div>';
      return;
    }
    
    data.forEach((item, idx) => {
      const el = document.createElement('div');
      el.className = 'trend-card';
      
      const scoreHtml = trendMode === 'enhanced' 
        ? `Score: ${item.score}` 
        : `Count: ${item.count.toLocaleString()}`;
        
      const badgeHtml = item.trending ? '<span class="trend-badge">Trending 🚀</span>' : '';
      
      el.innerHTML = `
        <div class="trend-rank">#${idx + 1}</div>
        <div class="trend-info">
          <div class="trend-query">${item.query}</div>
          <div class="trend-stats">${scoreHtml}</div>
        </div>
        ${badgeHtml}
      `;
      grid.appendChild(el);
    });
    
  } catch (err) {
    grid.innerHTML = '<div class="loading-state">Failed to load trending data.</div>';
  }
}

// ── Cache Tab ─────────────────────────────────────────────────────────────────

async function debugCacheRoute() {
  const prefix = document.getElementById('debugPrefix').value.trim();
  const resDiv = document.getElementById('debugResult');
  const outDiv = document.getElementById('debugOutput');
  
  if (!prefix) {
    showToast('Please enter a prefix to route', true);
    return;
  }
  
  resDiv.hidden = false;
  outDiv.textContent = 'Routing...';
  
  try {
    const res = await fetch(`${API_URL}/cache/debug?prefix=${encodeURIComponent(prefix)}`);
    const data = await res.json();
    outDiv.textContent = JSON.stringify(data, null, 2);
    
    // Highlight the assigned node in the ring legend if it exists
    if (data.assignedNode) {
      document.querySelectorAll('.legend-item').forEach(el => el.style.opacity = '0.5');
      const assigned = Array.from(document.querySelectorAll('.legend-item')).find(el => el.textContent.includes(data.assignedNode));
      if (assigned) assigned.style.opacity = '1';
    }
    
  } catch (err) {
    outDiv.textContent = 'Error fetching route data';
  }
}

async function loadCacheStats() {
  const grid = document.getElementById('nodesGrid');
  try {
    const res = await fetch(`${API_URL}/cache/stats`);
    const data = await res.json();
    
    grid.innerHTML = '';
    
    data.nodes.forEach(node => {
      const isUnhealthy = !node.healthy;
      const el = document.createElement('div');
      el.className = `node-card ${isUnhealthy ? 'unhealthy' : ''}`;
      
      el.innerHTML = `
        <div class="node-header">
          <div class="node-name">${node.name}</div>
          <div class="node-status ${isUnhealthy ? 'status-fail' : 'status-ok'}">
            ${isUnhealthy ? 'DOWN' : 'HEALTHY'}
          </div>
        </div>
        <div class="node-stat-row">
          <span class="node-stat-label">Hit Rate</span>
          <span class="node-stat-value">${node.hitRate}</span>
        </div>
        <div class="node-stat-row">
          <span class="node-stat-label">Keys Stored</span>
          <span class="node-stat-value">${node.keysStored}</span>
        </div>
        <div class="node-stat-row">
          <span class="node-stat-label">Total Hits</span>
          <span class="node-stat-value">${node.hits}</span>
        </div>
        <button class="node-action" onclick="toggleNodeState('${node.name}', ${node.healthy})">
          ${isUnhealthy ? '🔄 Restore Node' : '⚠️ Simulate Failure'}
        </button>
      `;
      grid.appendChild(el);
    });
    
    drawRing(data.nodes);
    
  } catch (err) {
    console.error(err);
  }
}

async function toggleNodeState(nodeName, isHealthy) {
  const endpoint = isHealthy ? '/cache/fail-node' : '/cache/recover-node';
  try {
    await fetch(`${API_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ node: nodeName })
    });
    showToast(`Node ${nodeName} ${isHealthy ? 'failed' : 'restored'}`);
    loadCacheStats();
  } catch (err) {
    showToast('Action failed', true);
  }
}

async function loadBuffer() {
  const wrap = document.getElementById('bufferTable');
  const statsDiv = document.getElementById('bufferStats');
  
  try {
    const res = await fetch(`${API_URL}/cache/buffer`);
    const data = await res.json();
    
    statsDiv.innerHTML = `
      <div style="margin-bottom: 16px; display: flex; gap: 16px; color: var(--text-muted); font-size: 0.9rem;">
        <span>Buffer Size: <strong style="color:var(--text-main)">${data.stats.bufferSize} queries</strong></span>
        <span>Writes Avoided: <strong style="color:var(--success)">${data.stats.totalDirectWritesAvoided}</strong></span>
        <span>Compression: <strong style="color:var(--primary)">${data.stats.compressionRatio}</strong></span>
      </div>
    `;
    
    if (data.buffer.length === 0) {
      wrap.innerHTML = '<div style="padding:20px;text-align:center;color:var(--text-muted)">Buffer is currently empty.</div>';
      return;
    }
    
    let html = `<table><tr><th>Query</th><th>Pending Delta</th></tr>`;
    data.buffer.slice(0, 10).forEach(item => {
      html += `<tr><td>${item.word}</td><td>+${item.pendingDelta}</td></tr>`;
    });
    if (data.buffer.length > 10) {
      html += `<tr><td colspan="2" style="text-align:center;color:var(--text-muted)">... and ${data.buffer.length - 10} more</td></tr>`;
    }
    html += `</table>`;
    
    wrap.innerHTML = html;
    
  } catch (err) {
    wrap.innerHTML = '<div style="padding:20px;color:var(--danger)">Failed to load buffer.</div>';
  }
}

// Draw a visual representation of the consistent hash ring
function drawRing(nodes) {
  const canvas = document.getElementById('ringCanvas');
  const legend = document.getElementById('ringLegend');
  if (!canvas || !canvas.getContext) return;
  
  const ctx = canvas.getContext('2d');
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const radius = cx - 20;
  
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  // Draw ring background
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, 2 * Math.PI);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 4;
  ctx.stroke();
  
  const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];
  legend.innerHTML = '';
  
  nodes.forEach((node, idx) => {
    const color = node.healthy ? colors[idx % colors.length] : '#6b7280';
    
    // Add legend
    legend.innerHTML += `
      <div class="legend-item" id="legend-${node.name}">
        <div class="legend-color" style="background:${color}"></div>
        <span>${node.name}</span>
      </div>
    `;
    
    if (!node.healthy) return;
    
    // Draw pseudo-random virtual nodes (since we don't have the exact hash values here)
    // In reality, these would be distributed based on their actual hashes
    const vNodes = 30; // Just draw a subset for visualization
    for (let i = 0; i < vNodes; i++) {
      // Predictable random distribution for visualization
      const angle = ((Math.sin(idx * 100 + i * 10) + 1) / 2) * Math.PI * 2;
      
      const x = cx + Math.cos(angle) * radius;
      const y = cy + Math.sin(angle) * radius;
      
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, 2 * Math.PI);
      ctx.fillStyle = color;
      ctx.fill();
    }
  });
}

// ── Metrics Tab ───────────────────────────────────────────────────────────────

async function loadMetrics() {
  const grid = document.getElementById('metricsGrid');
  try {
    const res = await fetch(`${API_URL}/metrics`);
    const data = await res.json();
    
    const m = [
      { label: 'Latency p95', val: data.latency.p95, sub: 'Suggestion response time' },
      { label: 'Latency p50', val: data.latency.p50, sub: 'Median response time' },
      { label: 'Global Cache Hit Rate', val: data.cache.globalHitRate, sub: `${data.cache.totalHits} hits / ${data.cache.totalRequests} reqs` },
      { label: 'Trie Size', val: data.trie.size.toLocaleString(), sub: 'Total indexed prefixes' },
      { label: 'Write Compression', val: data.batchWriter.compressionRatio, sub: 'DB writes eliminated' },
      { label: 'Total Batch Flushes', val: data.batchWriter.flushCount, sub: 'Updates written to Trie' }
    ];
    
    grid.innerHTML = m.map(item => `
      <div class="metric-card">
        <div class="metric-label">${item.label}</div>
        <div class="metric-value">${item.val}</div>
        <div class="metric-sub">${item.sub}</div>
      </div>
    `).join('');
    
  } catch (err) {
    grid.innerHTML = '<div class="loading-state">Failed to load metrics.</div>';
  }
}

// ── App Navigation & Utils ────────────────────────────────────────────────────

function showTab(tabId) {
  // Update nav buttons
  document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
  document.getElementById(`nav${tabId.charAt(0).toUpperCase() + tabId.slice(1)}`).classList.add('active');
  
  // Update sections
  document.querySelectorAll('.tab-section').forEach(sec => {
    sec.classList.remove('active');
    sec.hidden = true;
  });
  
  const target = document.getElementById(`tab${tabId.charAt(0).toUpperCase() + tabId.slice(1)}`);
  target.classList.add('active');
  target.hidden = false;
  
  // Load tab-specific data
  if (tabId === 'trending') loadTrending();
  if (tabId === 'cache') {
    loadCacheStats();
    loadBuffer();
  }
  if (tabId === 'metrics') loadMetrics();
}

function updateStatus(icon, text) {
  statusIcon.textContent = icon;
  statusText.textContent = text;
}

function showToast(message, isError = false) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.style.borderLeftColor = isError ? 'var(--danger)' : 'var(--primary)';
  toast.classList.add('show');
  
  setTimeout(() => {
    toast.classList.remove('show');
  }, 3000);
}

// Init
document.addEventListener('DOMContentLoaded', () => {
  // Hide dropdown when clicking outside
  document.addEventListener('click', (e) => {
    if (!searchInput.contains(e.target) && !suggestionsDropdown.contains(e.target)) {
      hideSuggestions();
    }
  });
});
