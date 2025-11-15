import axios from 'axios';

const BASE_URL = 'https://contract.mexc.com';

const mexcContractApi = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  }
});

// ============= RATE LIMITER =============

class RateLimiter {
  constructor(maxRequests = 18, timeWindow = 2000) {
    this.maxRequests = maxRequests; // Stay under 20/2s limit
    this.timeWindow = timeWindow;
    this.requests = [];
  }

  async waitForSlot() {
    const now = Date.now();
    this.requests = this.requests.filter(time => now - time < this.timeWindow);
    
    if (this.requests.length >= this.maxRequests) {
      const oldestRequest = this.requests[0];
      const waitTime = this.timeWindow - (now - oldestRequest) + 100;
      await new Promise(resolve => setTimeout(resolve, waitTime));
      return this.waitForSlot();
    }
    
    this.requests.push(now);
  }
}

const rateLimiter = new RateLimiter(18, 2000);

// ============= OPTIMIZED API FUNCTIONS =============

async function apiCall(endpoint, params = {}) {
  await rateLimiter.waitForSlot();
  try {
    const response = await mexcContractApi.get(endpoint, { params });
    return response.data;
  } catch (error) {
    console.error(`API Error [${endpoint}]:`, error.message);
    return null;
  }
}

async function getKline(symbol, interval = 'Min15') {
  return await apiCall(`/api/v1/contract/kline/${symbol}`, { interval });
}

async function getTicker(symbol) {
  return await apiCall('/api/v1/contract/ticker', { symbol });
}

async function getFundingRate(symbol) {
  return await apiCall(`/api/v1/contract/funding_rate/${symbol}`);
}

// ============= BATCH PROCESSING =============

async function processBatch(symbols, batchSize = 50, callback) {
  const results = [];
  
  for (let i = 0; i < symbols.length; i += batchSize) {
    const batch = symbols.slice(i, i + batchSize);
    const batchNum = Math.floor(i / batchSize) + 1;
    const totalBatches = Math.ceil(symbols.length / batchSize);
    
    console.log(`\nProcessing batch ${batchNum}/${totalBatches} (${batch.length} symbols)...`);
    
    const batchResults = await Promise.all(
      batch.map(symbol => callback(symbol).catch(err => {
        console.error(`Error processing ${symbol}:`, err.message);
        return null;
      }))
    );
    
    results.push(...batchResults.filter(r => r !== null));
    
    if (i + batchSize < symbols.length) {
      console.log(`Batch ${batchNum} complete. Waiting before next batch...`);
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }
  
  return results;
}

// ============= LIGHTWEIGHT ANALYSIS (ESSENTIAL ONLY) =============

function calculateRSI(prices, period = 14) {
  if (prices.length < period + 1) return null;

  const changes = [];
  for (let i = 1; i < prices.length; i++) {
    changes.push(prices[i] - prices[i - 1]);
  }

  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 0; i < period; i++) {
    if (changes[i] > 0) avgGain += changes[i];
    else avgLoss += Math.abs(changes[i]);
  }

  avgGain /= period;
  avgLoss /= period;

  for (let i = period; i < changes.length; i++) {
    const change = changes[i];
    if (change > 0) {
      avgGain = (avgGain * (period - 1) + change) / period;
      avgLoss = (avgLoss * (period - 1)) / period;
    } else {
      avgGain = (avgGain * (period - 1)) / period;
      avgLoss = (avgLoss * (period - 1) + Math.abs(change)) / period;
    }
  }

  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - (100 / (1 + rs));
}

function calculateSimpleMA(prices, period) {
  if (prices.length < period) return null;
  const slice = prices.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / period;
}

function calculateQuickSignal(closes, highs, lows, volumes) {
  if (closes.length < 50) return null;
  
  const rsi = calculateRSI(closes, 14);
  const currentPrice = closes[closes.length - 1];
  const ma20 = calculateSimpleMA(closes, 20);
  const ma50 = calculateSimpleMA(closes, 50);
  
  // Volume spike
  const avgVol = calculateSimpleMA(volumes.slice(-20), 20);
  const currentVol = volumes[volumes.length - 1];
  const volRatio = currentVol / avgVol;
  
  // Price position
  const recentHigh = Math.max(...highs.slice(-20));
  const recentLow = Math.min(...lows.slice(-20));
  const pricePosition = (currentPrice - recentLow) / (recentHigh - recentLow);
  
  let score = 0;
  
  // RSI signals
  if (rsi < 25) score += 3;
  else if (rsi < 30) score += 2;
  else if (rsi < 35) score += 1;
  else if (rsi > 75) score -= 3;
  else if (rsi > 70) score -= 2;
  else if (rsi > 65) score -= 1;
  
  // MA signals
  if (currentPrice > ma20 && ma20 > ma50) score += 2;
  else if (currentPrice < ma20 && ma20 < ma50) score -= 2;
  
  // Volume confirmation
  if (volRatio > 2.0) score += 2;
  else if (volRatio > 1.5) score += 1;
  
  // Price position
  if (pricePosition < 0.1) score += 2;
  else if (pricePosition > 0.9) score -= 2;
  
  return {
    rsi: rsi ? rsi.toFixed(2) : null,
    price: currentPrice,
    ma20: ma20 ? ma20.toFixed(2) : null,
    ma50: ma50 ? ma50.toFixed(2) : null,
    volRatio: volRatio.toFixed(2),
    score
  };
}

// ============= FAST SCANNING =============

async function quickScan(symbol) {
  const [klineData, tickerData, fundingData] = await Promise.all([
    getKline(symbol, 'Min15'),
    getTicker(symbol),
    getFundingRate(symbol)
  ]);
  
  if (!klineData?.success || !klineData.data) return null;
  
  const { close, high, low, vol } = klineData.data;
  if (close.length < 50) return null;
  
  const signal = calculateQuickSignal(close, high, low, vol);
  if (!signal) return null;
  
  const ticker = tickerData?.data;
  const funding = fundingData?.data;
  
  // Add funding rate signal
  if (funding) {
    const fundingPercent = funding.fundingRate * 100;
    if (fundingPercent < -0.05) signal.score += 2;
    else if (fundingPercent > 0.05) signal.score -= 2;
  }
  
  return {
    symbol,
    ...signal,
    volume24h: ticker ? (ticker.volume24 / 1000000).toFixed(1) : 'N/A',
    change24h: ticker ? (ticker.riseFallRate * 100).toFixed(2) : 'N/A',
    fundingRate: funding ? (funding.fundingRate * 100).toFixed(4) : 'N/A'
  };
}

// ============= DISPLAY FUNCTIONS =============

async function displayTopOpportunities(symbols, topN = 20) {
  const startTime = Date.now();
  
  console.log(`\n${'='.repeat(120)}`);
  console.log(`FAST SCAN MODE - Analyzing ${symbols.length} symbols...`);
  console.log(`${'='.repeat(120)}\n`);
  
  const results = await processBatch(symbols, 50, quickScan);
  
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\n✅ Scan complete in ${elapsed}s | Found ${results.length} valid signals\n`);
  
  // Sort by score
  results.sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
  
  const topLongs = results.filter(r => r.score >= 4).slice(0, topN);
  const topShorts = results.filter(r => r.score <= -4).slice(0, topN);
  
  if (topLongs.length > 0) {
    console.log(`\n🟢 TOP ${topLongs.length} LONG OPPORTUNITIES:\n`);
    console.log('Rank  Symbol            Price        RSI    Score  Vol24h   Change24h  Funding%');
    console.log('-'.repeat(120));
    
    topLongs.forEach((r, i) => {
      const scoreColor = r.score >= 7 ? '\x1b[32m' : '\x1b[33m';
      console.log(
        `${String(i + 1).padStart(2)}.   ` +
        `${r.symbol.padEnd(15)} ` +
        `$${String(r.price).padEnd(10)} ` +
        `${String(r.rsi).padEnd(6)} ` +
        `${scoreColor}${String(r.score).padStart(3)}\x1b[0m    ` +
        `${String(r.volume24h + 'M').padEnd(8)} ` +
        `${String(r.change24h + '%').padEnd(9)} ` +
        `${r.fundingRate}%`
      );
    });
  }
  
  if (topShorts.length > 0) {
    console.log(`\n🔴 TOP ${topShorts.length} SHORT OPPORTUNITIES:\n`);
    console.log('Rank  Symbol            Price        RSI    Score  Vol24h   Change24h  Funding%');
    console.log('-'.repeat(120));
    
    topShorts.forEach((r, i) => {
      const scoreColor = r.score <= -7 ? '\x1b[31m' : '\x1b[33m';
      console.log(
        `${String(i + 1).padStart(2)}.   ` +
        `${r.symbol.padEnd(15)} ` +
        `$${String(r.price).padEnd(10)} ` +
        `${String(r.rsi).padEnd(6)} ` +
        `${scoreColor}${String(r.score).padStart(3)}\x1b[0m    ` +
        `${String(r.volume24h + 'M').padEnd(8)} ` +
        `${String(r.change24h + '%').padEnd(9)} ` +
        `${r.fundingRate}%`
      );
    });
  }
  
  if (topLongs.length === 0 && topShorts.length === 0) {
    console.log('\n⚪ No strong signals found. Market may be ranging.\n');
  }
  
  console.log(`\n${'='.repeat(120)}\n`);
  
  return { topLongs, topShorts, allResults: results };
}

// ============= WATCHLIST MODE =============

async function monitorWatchlist(watchlist, interval = 'Min15', refreshInterval = 60000) {
  console.log(`\n🔄 Starting watchlist monitor (${watchlist.length} symbols)`);
  console.log(`Refresh interval: ${refreshInterval / 1000}s\n`);
  
  async function scan() {
    const results = await processBatch(watchlist, 20, quickScan);
    
    console.log(`\n${'='.repeat(100)}`);
    console.log(`WATCHLIST UPDATE - ${new Date().toLocaleString()}`);
    console.log(`${'='.repeat(100)}\n`);
    
    results.sort((a, b) => b.score - a.score);
    
    results.forEach(r => {
      let color = '\x1b[0m';
      if (r.score >= 5) color = '\x1b[32m';
      else if (r.score <= -5) color = '\x1b[31m';
      else color = '\x1b[33m';
      
      console.log(
        `${r.symbol.padEnd(15)} $${String(r.price).padEnd(10)} ` +
        `RSI: ${String(r.rsi).padEnd(6)} ` +
        `${color}Score: ${String(r.score).padStart(3)}\x1b[0m ` +
        `Vol: ${r.volRatio}x`
      );
    });
    
    console.log(`\n${'='.repeat(100)}\n`);
  }
  
  await scan();
  setInterval(scan, refreshInterval);
}

// ============= GET ALL SYMBOLS =============

async function getAllActiveSymbols() {
  console.log('Fetching all active contracts...');
  
  const contractData = await apiCall('/api/v1/contract/detail');
  
  if (!contractData?.success) {
    console.error('Failed to fetch contract list');
    return [];
  }
  
  // If single contract, wrap in array
  const contracts = Array.isArray(contractData.data) ? contractData.data : [contractData.data];
  
  const activeSymbols = contracts
    .filter(c => c.state === 0 && c.symbol.endsWith('_USDT'))
    .map(c => c.symbol)
    .sort();
  
  console.log(`✅ Found ${activeSymbols.length} active USDT perpetual contracts\n`);
  
  return activeSymbols;
}

// ============= MAIN =============

async function main() {
  console.log('\x1b[36m%s\x1b[0m', `
╔════════════════════════════════════════════════════════════════════════════════════════════════════════╗
║                      MEXC SCALABLE TRADING MONITOR v3.0                                                ║
║                                                                                                        ║
║  ⚡ Optimized for 800+ symbols with rate limiting and batch processing                                ║
║  🚀 Fast scanning mode: ~10-15 minutes for 800 symbols                                                ║
╚════════════════════════════════════════════════════════════════════════════════════════════════════════╝
  `);

  // OPTION 1: Scan specific symbols
  const manualSymbols = [
    'BTC_USDT', 'ETH_USDT', 'SOL_USDT', 'XRP_USDT', 'DOGE_USDT',
    'ADA_USDT', 'AVAX_USDT', 'DOT_USDT', 'LINK_USDT', 'MATIC_USDT'
  ];
  
  // OPTION 2: Scan ALL active symbols (uncomment to use)
  const allSymbols = await getAllActiveSymbols();
  
  // Choose your mode:
//   const symbolsToScan = manualSymbols;
  const symbolsToScan = allSymbols; // Use this for 800+ symbols
  
  // MODE 1: Fast scan - show top opportunities
  await displayTopOpportunities(symbolsToScan, 20);
  
  // MODE 2: Continuous watchlist monitoring (uncomment to enable)
//   await monitorWatchlist(symbolsToScan, 'Min15', 600000);
}

main();

export {
  quickScan,
  displayTopOpportunities,
  monitorWatchlist,
  getAllActiveSymbols,
  processBatch
};