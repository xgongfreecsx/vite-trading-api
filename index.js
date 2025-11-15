import axios from 'axios';

// MEXC Contract API Base URL
const BASE_URL = 'https://contract.mexc.com';

// Create axios instance
const mexcContractApi = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  }
});

// ============= ENHANCED API FUNCTIONS =============

async function getKline(symbol, interval = 'Min15') {
  try {
    const response = await mexcContractApi.get(`/api/v1/contract/kline/${symbol}`, { 
      params: { interval } 
    });
    return response.data;
  } catch (error) {
    console.error(`Error fetching kline for ${symbol}:`, error.message);
    return null;
  }
}

async function getTicker(symbol) {
  try {
    const response = await mexcContractApi.get('/api/v1/contract/ticker', { 
      params: { symbol } 
    });
    return response.data;
  } catch (error) {
    console.error(`Error fetching ticker for ${symbol}:`, error.message);
    return null;
  }
}

async function getFundingRate(symbol) {
  try {
    const response = await mexcContractApi.get(`/api/v1/contract/funding_rate/${symbol}`);
    return response.data;
  } catch (error) {
    console.error(`Error fetching funding rate for ${symbol}:`, error.message);
    return null;
  }
}

async function getDepth(symbol) {
  try {
    const response = await mexcContractApi.get(`/api/v1/contract/depth/${symbol}`);
    return response.data;
  } catch (error) {
    console.error(`Error fetching depth for ${symbol}:`, error.message);
    return null;
  }
}

async function getRecentTrades(symbol, limit = 100) {
  try {
    const response = await mexcContractApi.get(`/api/v1/contract/deals/${symbol}`, {
      params: { limit }
    });
    return response.data;
  } catch (error) {
    console.error(`Error fetching trades for ${symbol}:`, error.message);
    return null;
  }
}

// ============= RSI CALCULATION =============

function calculateRSI(prices, period = 14) {
  if (prices.length < period + 1) return null;

  const changes = [];
  for (let i = 1; i < prices.length; i++) {
    changes.push(prices[i] - prices[i - 1]);
  }

  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 0; i < period; i++) {
    if (changes[i] > 0) {
      avgGain += changes[i];
    } else {
      avgLoss += Math.abs(changes[i]);
    }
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
  const rsi = 100 - (100 / (1 + rs));

  return rsi;
}

// ============= MACD CALCULATION =============

function calculateMACD(prices, fastPeriod = 12, slowPeriod = 26, signalPeriod = 9) {
  if (prices.length < slowPeriod) return null;

  const emaFast = [];
  const emaSlow = [];
  
  let fastEMA = prices[0];
  const kFast = 2 / (fastPeriod + 1);
  for (let i = 0; i < prices.length; i++) {
    if (i === 0) {
      fastEMA = prices[i];
    } else {
      fastEMA = prices[i] * kFast + fastEMA * (1 - kFast);
    }
    emaFast.push(fastEMA);
  }
  
  let slowEMA = prices[0];
  const kSlow = 2 / (slowPeriod + 1);
  for (let i = 0; i < prices.length; i++) {
    if (i === 0) {
      slowEMA = prices[i];
    } else {
      slowEMA = prices[i] * kSlow + slowEMA * (1 - kSlow);
    }
    emaSlow.push(slowEMA);
  }
  
  const macdLine = [];
  for (let i = 0; i < prices.length; i++) {
    macdLine.push(emaFast[i] - emaSlow[i]);
  }
  
  let signalEMA = macdLine[0];
  const kSignal = 2 / (signalPeriod + 1);
  const signalLine = [];
  
  for (let i = 0; i < macdLine.length; i++) {
    if (i === 0) {
      signalEMA = macdLine[i];
    } else {
      signalEMA = macdLine[i] * kSignal + signalEMA * (1 - kSignal);
    }
    signalLine.push(signalEMA);
  }
  
  const histogram = macdLine[macdLine.length - 1] - signalLine[signalLine.length - 1];
  
  return {
    macd: macdLine[macdLine.length - 1],
    signal: signalLine[signalLine.length - 1],
    histogram: histogram
  };
}

// ============= BOLLINGER BANDS CALCULATION =============

function calculateBollingerBands(prices, period = 20, stdDev = 2) {
  if (prices.length < period) return null;

  const recentPrices = prices.slice(-period);
  const sma = recentPrices.reduce((a, b) => a + b, 0) / period;
  
  const squaredDiffs = recentPrices.map(price => Math.pow(price - sma, 2));
  const variance = squaredDiffs.reduce((a, b) => a + b, 0) / period;
  const standardDeviation = Math.sqrt(variance);
  
  return {
    upper: sma + (standardDeviation * stdDev),
    middle: sma,
    lower: sma - (standardDeviation * stdDev),
    currentPrice: prices[prices.length - 1]
  };
}

// ============= SUPPORT/RESISTANCE CALCULATION =============

function findSupportResistance(highs, lows, closes, lookback = 50, threshold = 0.02) {
  if (highs.length < lookback) {
    return { supports: [], resistances: [] };
  }

  const recentHighs = highs.slice(-lookback);
  const recentLows = lows.slice(-lookback);
  const currentPrice = closes[closes.length - 1];
  
  const resistances = [];
  for (let i = 2; i < recentHighs.length - 2; i++) {
    if (recentHighs[i] > recentHighs[i - 1] &&
        recentHighs[i] > recentHighs[i - 2] &&
        recentHighs[i] > recentHighs[i + 1] &&
        recentHighs[i] > recentHighs[i + 2]) {
      resistances.push(recentHighs[i]);
    }
  }
  
  const supports = [];
  for (let i = 2; i < recentLows.length - 2; i++) {
    if (recentLows[i] < recentLows[i - 1] &&
        recentLows[i] < recentLows[i - 2] &&
        recentLows[i] < recentLows[i + 1] &&
        recentLows[i] < recentLows[i + 2]) {
      supports.push(recentLows[i]);
    }
  }
  
  const clusterLevels = (levels, threshold) => {
    if (levels.length === 0) return [];
    
    const sorted = [...levels].sort((a, b) => a - b);
    const clusters = [];
    let currentCluster = [sorted[0]];
    
    for (let i = 1; i < sorted.length; i++) {
      if (Math.abs(sorted[i] - sorted[i - 1]) / sorted[i - 1] < threshold) {
        currentCluster.push(sorted[i]);
      } else {
        clusters.push(currentCluster.reduce((a, b) => a + b) / currentCluster.length);
        currentCluster = [sorted[i]];
      }
    }
    clusters.push(currentCluster.reduce((a, b) => a + b) / currentCluster.length);
    
    return clusters;
  };
  
  const clusteredSupports = clusterLevels(supports, threshold);
  const clusteredResistances = clusterLevels(resistances, threshold);
  
  const nearbySupports = clusteredSupports
    .filter(s => s < currentPrice && s > currentPrice * 0.90)
    .sort((a, b) => b - a)
    .slice(0, 3);
    
  const nearbyResistances = clusteredResistances
    .filter(r => r > currentPrice && r < currentPrice * 1.10)
    .sort((a, b) => a - b)
    .slice(0, 3);
  
  return {
    supports: nearbySupports,
    resistances: nearbyResistances,
    currentPrice
  };
}

// ============= VOLUME ANALYSIS =============

function analyzeVolume(volumes) {
  if (volumes.length < 20) return null;
  
  const recentVols = volumes.slice(-20);
  const avgVol = recentVols.reduce((a, b) => a + b, 0) / recentVols.length;
  const currentVol = volumes[volumes.length - 1];
  const volumeRatio = currentVol / avgVol;
  
  let signal = 'Normal';
  let score = 0;
  
  if (volumeRatio > 2.5) {
    signal = 'EXPLOSIVE Volume';
    score = 3;
  } else if (volumeRatio > 1.8) {
    signal = 'HIGH Volume';
    score = 2;
  } else if (volumeRatio > 1.3) {
    signal = 'Above Average';
    score = 1;
  } else if (volumeRatio < 0.5) {
    signal = 'LOW Volume';
    score = -1;
  }
  
  return {
    current: currentVol,
    average: avgVol,
    ratio: volumeRatio,
    signal,
    score
  };
}

// ============= FUNDING RATE ANALYSIS =============

function analyzeFundingRate(fundingRate, maxRate, minRate) {
  let signal = 'Neutral';
  let score = 0;
  
  const ratePercent = fundingRate * 100;
  
  if (fundingRate > maxRate * 0.7) {
    signal = 'EXTREME LONG Squeeze Risk';
    score = -3;
  } else if (fundingRate > maxRate * 0.4) {
    signal = 'High Long Funding';
    score = -2;
  } else if (fundingRate > maxRate * 0.2) {
    signal = 'Elevated Long Funding';
    score = -1;
  } else if (fundingRate < minRate * 0.7) {
    signal = 'EXTREME SHORT Squeeze Risk';
    score = 3;
  } else if (fundingRate < minRate * 0.4) {
    signal = 'High Short Funding';
    score = 2;
  } else if (fundingRate < minRate * 0.2) {
    signal = 'Elevated Short Funding';
    score = 1;
  }
  
  return {
    rate: ratePercent.toFixed(4),
    signal,
    score
  };
}

// ============= ORDER FLOW ANALYSIS =============

function analyzeOrderFlow(trades) {
  if (!trades || trades.length === 0) return null;
  
  let buyVolume = 0;
  let sellVolume = 0;
  
  trades.forEach(trade => {
    if (trade.T === 1) {
      buyVolume += trade.v;
    } else {
      sellVolume += trade.v;
    }
  });
  
  const totalVolume = buyVolume + sellVolume;
  const buyRatio = buyVolume / totalVolume;
  
  let signal = 'Balanced';
  let score = 0;
  
  if (buyRatio > 0.65) {
    signal = 'STRONG Buy Pressure';
    score = 2;
  } else if (buyRatio > 0.55) {
    signal = 'Buy Pressure';
    score = 1;
  } else if (buyRatio < 0.35) {
    signal = 'STRONG Sell Pressure';
    score = -2;
  } else if (buyRatio < 0.45) {
    signal = 'Sell Pressure';
    score = -1;
  }
  
  return {
    buyVolume,
    sellVolume,
    buyRatio: (buyRatio * 100).toFixed(1),
    signal,
    score
  };
}

// ============= ORDER BOOK DEPTH ANALYSIS =============

function analyzeDepth(depthData) {
  if (!depthData || !depthData.data) return null;
  
  const { asks, bids } = depthData.data;
  
  const bidVolume = bids.slice(0, 10).reduce((sum, bid) => sum + bid[1], 0);
  const askVolume = asks.slice(0, 10).reduce((sum, ask) => sum + ask[1], 0);
  
  const totalVolume = bidVolume + askVolume;
  const bidRatio = bidVolume / totalVolume;
  
  let signal = 'Balanced';
  let score = 0;
  
  if (bidRatio > 0.65) {
    signal = 'STRONG Bid Support';
    score = 2;
  } else if (bidRatio > 0.55) {
    signal = 'Bid Support';
    score = 1;
  } else if (bidRatio < 0.35) {
    signal = 'STRONG Ask Resistance';
    score = -2;
  } else if (bidRatio < 0.45) {
    signal = 'Ask Resistance';
    score = -1;
  }
  
  return {
    bidVolume,
    askVolume,
    bidRatio: (bidRatio * 100).toFixed(1),
    spread: (asks[0][0] - bids[0][0]).toFixed(2),
    signal,
    score
  };
}

// ============= ENHANCED CONFLUENCE ANALYSIS =============

function analyzeEnhancedConfluence(rsi, macd, bb, sr, volume, funding, orderFlow, depth) {
  const signals = {
    bullish: 0,
    bearish: 0,
    indicators: {}
  };
  
  if (rsi !== null) {
    if (rsi < 25) {
      signals.bullish += 3;
      signals.indicators.rsi = 'EXTREME Oversold';
    } else if (rsi < 30) {
      signals.bullish += 2;
      signals.indicators.rsi = 'OVERSOLD';
    } else if (rsi > 75) {
      signals.bearish += 3;
      signals.indicators.rsi = 'EXTREME Overbought';
    } else if (rsi > 70) {
      signals.bearish += 2;
      signals.indicators.rsi = 'OVERBOUGHT';
    } else if (rsi < 40) {
      signals.bullish += 1;
      signals.indicators.rsi = 'Slightly Oversold';
    } else if (rsi > 60) {
      signals.bearish += 1;
      signals.indicators.rsi = 'Slightly Overbought';
    } else {
      signals.indicators.rsi = 'Neutral';
    }
  }
  
  if (macd) {
    if (macd.histogram > 0 && macd.macd > macd.signal) {
      signals.bullish += 2;
      signals.indicators.macd = 'BULLISH Crossover';
    } else if (macd.histogram < 0 && macd.macd < macd.signal) {
      signals.bearish += 2;
      signals.indicators.macd = 'BEARISH Crossover';
    } else if (macd.histogram > 0) {
      signals.bullish += 1;
      signals.indicators.macd = 'Bullish';
    } else {
      signals.bearish += 1;
      signals.indicators.macd = 'Bearish';
    }
  }
  
  if (bb) {
    const pricePct = (bb.currentPrice - bb.lower) / (bb.upper - bb.lower);
    if (pricePct < 0.05) {
      signals.bullish += 3;
      signals.indicators.bb = 'TOUCHING Lower Band';
    } else if (pricePct < 0.15) {
      signals.bullish += 2;
      signals.indicators.bb = 'At Lower Band';
    } else if (pricePct > 0.95) {
      signals.bearish += 3;
      signals.indicators.bb = 'TOUCHING Upper Band';
    } else if (pricePct > 0.85) {
      signals.bearish += 2;
      signals.indicators.bb = 'At Upper Band';
    } else if (pricePct < 0.3) {
      signals.bullish += 1;
      signals.indicators.bb = 'Near Lower Band';
    } else if (pricePct > 0.7) {
      signals.bearish += 1;
      signals.indicators.bb = 'Near Upper Band';
    } else {
      signals.indicators.bb = 'Middle Range';
    }
  }
  
  if (sr && sr.supports.length > 0 && sr.resistances.length > 0) {
    const nearestSupport = sr.supports[0];
    const nearestResistance = sr.resistances[0];
    const distToSupport = (sr.currentPrice - nearestSupport) / sr.currentPrice;
    const distToResistance = (nearestResistance - sr.currentPrice) / sr.currentPrice;
    
    if (distToSupport < 0.005) {
      signals.bullish += 3;
      signals.indicators.sr = 'AT SUPPORT';
    } else if (distToResistance < 0.005) {
      signals.bearish += 3;
      signals.indicators.sr = 'AT RESISTANCE';
    } else if (distToSupport < 0.015) {
      signals.bullish += 2;
      signals.indicators.sr = 'Near Support';
    } else if (distToResistance < 0.015) {
      signals.bearish += 2;
      signals.indicators.sr = 'Near Resistance';
    } else {
      signals.indicators.sr = 'No nearby S/R';
    }
  }
  
  if (volume && volume.score !== 0) {
    signals.indicators.volume = volume.signal;
    if (volume.score > 0) {
      signals.bullish += volume.score;
    }
  }
  
  if (funding && funding.score !== 0) {
    signals.indicators.funding = funding.signal;
    if (funding.score > 0) {
      signals.bullish += funding.score;
    } else {
      signals.bearish += Math.abs(funding.score);
    }
  }
  
  if (orderFlow && orderFlow.score !== 0) {
    signals.indicators.orderFlow = orderFlow.signal;
    if (orderFlow.score > 0) {
      signals.bullish += orderFlow.score;
    } else {
      signals.bearish += Math.abs(orderFlow.score);
    }
  }
  
  if (depth && depth.score !== 0) {
    signals.indicators.depth = depth.signal;
    if (depth.score > 0) {
      signals.bullish += depth.score;
    } else {
      signals.bearish += Math.abs(depth.score);
    }
  }
  
  const diff = signals.bullish - signals.bearish;
  if (diff >= 8) {
    signals.overall = 'MEGA LONG';
    signals.confidence = 'VERY HIGH';
  } else if (diff >= 5) {
    signals.overall = 'STRONG LONG';
    signals.confidence = 'HIGH';
  } else if (diff >= 2) {
    signals.overall = 'LONG';
    signals.confidence = 'MEDIUM';
  } else if (diff <= -8) {
    signals.overall = 'MEGA SHORT';
    signals.confidence = 'VERY HIGH';
  } else if (diff <= -5) {
    signals.overall = 'STRONG SHORT';
    signals.confidence = 'HIGH';
  } else if (diff <= -2) {
    signals.overall = 'SHORT';
    signals.confidence = 'MEDIUM';
  } else {
    signals.overall = 'NEUTRAL';
    signals.confidence = 'LOW';
  }
  
  signals.score = diff;
  signals.bullishScore = signals.bullish;
  signals.bearishScore = signals.bearish;
  
  return signals;
}

// ============= COMPREHENSIVE ANALYSIS =============

async function calculateComprehensiveAnalysis(symbol, interval = 'Min15') {
  const [klineData, tickerData, fundingData, depthData, tradesData] = await Promise.all([
    getKline(symbol, interval),
    getTicker(symbol),
    getFundingRate(symbol),
    getDepth(symbol),
    getRecentTrades(symbol, 100)
  ]);
  
  if (!klineData || !klineData.success || !klineData.data) {
    console.error(`Failed to get kline data for ${symbol}`);
    return null;
  }

  const closes = klineData.data.close;
  const highs = klineData.data.high;
  const lows = klineData.data.low;
  const volumes = klineData.data.vol;
  const times = klineData.data.time;
  
  if (closes.length < 50) {
    console.error(`Not enough data for ${symbol}`);
    return null;
  }

  const rsi = calculateRSI(closes, 14);
  const macd = calculateMACD(closes);
  const bb = calculateBollingerBands(closes);
  const sr = findSupportResistance(highs, lows, closes);
  const volume = analyzeVolume(volumes);
  
  const funding = fundingData?.data ? analyzeFundingRate(
    fundingData.data.fundingRate,
    fundingData.data.maxFundingRate,
    fundingData.data.minFundingRate
  ) : null;
  
  const orderFlow = tradesData?.data ? analyzeOrderFlow(tradesData.data) : null;
  const depth = analyzeDepth(depthData);
  
  const ticker = tickerData?.data || null;
  
  const confluence = analyzeEnhancedConfluence(rsi, macd, bb, sr, volume, funding, orderFlow, depth);
  
  return {
    symbol,
    price: closes[closes.length - 1],
    timestamp: times[times.length - 1],
    ticker,
    indicators: {
      rsi: rsi ? rsi.toFixed(2) : null,
      macd: macd ? {
        macd: macd.macd.toFixed(4),
        signal: macd.signal.toFixed(4),
        histogram: macd.histogram.toFixed(4)
      } : null,
      bb: bb ? {
        upper: bb.upper.toFixed(2),
        middle: bb.middle.toFixed(2),
        lower: bb.lower.toFixed(2)
      } : null,
      sr: sr,
      volume: volume,
      funding: funding,
      orderFlow: orderFlow,
      depth: depth
    },
    confluence
  };
}

// ============= DISPLAY FUNCTIONS =============

function displaySignalDetails(analysis) {
  console.log(`${analysis.symbol} @ $${analysis.price} | Score: ${analysis.confluence.score} (Bull: ${analysis.confluence.bullishScore}, Bear: ${analysis.confluence.bearishScore})`);
  
  if (analysis.ticker) {
    console.log(`  24h: ${(analysis.ticker.riseFallRate * 100).toFixed(2)}% | Vol: ${(analysis.ticker.volume24 / 1000000).toFixed(1)}M | OI: ${(analysis.ticker.holdVol / 1000000).toFixed(1)}M`);
  }
  
  console.log(`  RSI: ${analysis.indicators.rsi} - ${analysis.confluence.indicators.rsi}`);
  console.log(`  MACD: ${analysis.confluence.indicators.macd}`);
  console.log(`  BB: ${analysis.confluence.indicators.bb}`);
  console.log(`  S/R: ${analysis.confluence.indicators.sr}`);
  
  if (analysis.indicators.volume) {
    console.log(`  Volume: ${analysis.indicators.volume.signal} (${analysis.indicators.volume.ratio.toFixed(2)}x avg)`);
  }
  
  if (analysis.indicators.funding) {
    console.log(`  Funding: ${analysis.indicators.funding.signal} (${analysis.indicators.funding.rate}%)`);
  }
  
  if (analysis.indicators.orderFlow) {
    console.log(`  Order Flow: ${analysis.indicators.orderFlow.signal} (Buy: ${analysis.indicators.orderFlow.buyRatio}%)`);
  }
  
  if (analysis.indicators.depth) {
    console.log(`  Depth: ${analysis.indicators.depth.signal} (Bid: ${analysis.indicators.depth.bidRatio}%)`);
  }
  
  if (analysis.indicators.sr.supports.length > 0 || analysis.indicators.sr.resistances.length > 0) {
    console.log(`  LEVELS:`);
    if (analysis.indicators.sr.supports.length > 0) {
      console.log(`     Support: ${analysis.indicators.sr.supports.map(s => '$' + s.toFixed(2)).join(', ')}`);
    }
    if (analysis.indicators.sr.resistances.length > 0) {
      console.log(`     Resistance: ${analysis.indicators.sr.resistances.map(r => '$' + r.toFixed(2)).join(', ')}`);
    }
  }
  
  console.log('');
}

async function displayHighConfidenceSignals(symbols, interval = 'Min15') {
  console.log(`\n${'='.repeat(120)}`);
  console.log(`HIGH CONFIDENCE TRADING SIGNALS - ${new Date().toLocaleString()}`);
  console.log(`Timeframe: ${interval}`);
  console.log(`${'='.repeat(120)}\n`);

  const megaLongs = [];
  const strongLongs = [];
  const megaShorts = [];
  const strongShorts = [];

  for (const symbol of symbols) {
    const analysis = await calculateComprehensiveAnalysis(symbol, interval);
    
    if (analysis) {
      if (analysis.confluence.overall.includes('MEGA LONG')) {
        megaLongs.push(analysis);
      } else if (analysis.confluence.overall.includes('STRONG LONG')) {
        strongLongs.push(analysis);
      } else if (analysis.confluence.overall.includes('MEGA SHORT')) {
        megaShorts.push(analysis);
      } else if (analysis.confluence.overall.includes('STRONG SHORT')) {
        strongShorts.push(analysis);
      }
    }
    
    await new Promise(resolve => setTimeout(resolve, 300));
  }

  if (megaLongs.length > 0) {
    console.log('\x1b[42m\x1b[30m MEGA LONG OPPORTUNITIES (VERY HIGH CONFIDENCE) \x1b[0m\n');
    megaLongs.forEach(a => displaySignalDetails(a));
  }

  if (strongLongs.length > 0) {
    console.log('\x1b[32mSTRONG LONG OPPORTUNITIES (HIGH CONFIDENCE)\x1b[0m\n');
    strongLongs.forEach(a => displaySignalDetails(a));
  }

  if (megaShorts.length > 0) {
    console.log('\x1b[41m\x1b[37m MEGA SHORT OPPORTUNITIES (VERY HIGH CONFIDENCE) \x1b[0m\n');
    megaShorts.forEach(a => displaySignalDetails(a));
  }

  if (strongShorts.length > 0) {
    console.log('\x1b[31mSTRONG SHORT OPPORTUNITIES (HIGH CONFIDENCE)\x1b[0m\n');
    strongShorts.forEach(a => displaySignalDetails(a));
  }

  if (megaLongs.length === 0 && strongLongs.length === 0 && megaShorts.length === 0 && strongShorts.length === 0) {
    console.log('No high-confidence signals detected at this time.\n');
  }

  console.log(`${'='.repeat(120)}\n`);
  
  return { megaLongs, strongLongs, megaShorts, strongShorts };
}

async function displayFullMarketOverview(symbols, interval = 'Min15') {
  console.log(`\n${'='.repeat(120)}`);
  console.log(`COMPLETE MARKET OVERVIEW - ${new Date().toLocaleString()}`);
  console.log(`Timeframe: ${interval}`);
  console.log(`${'='.repeat(120)}\n`);

  const results = [];

  for (const symbol of symbols) {
    const analysis = await calculateComprehensiveAnalysis(symbol, interval);
    
    if (analysis) {
      results.push(analysis);
      
      let signalColor = '\x1b[0m';
      if (analysis.confluence.overall.includes('LONG')) signalColor = '\x1b[32m';
      else if (analysis.confluence.overall.includes('SHORT')) signalColor = '\x1b[31m';
      else signalColor = '\x1b[33m';
      
      console.log(`${symbol.padEnd(20)} ${String(analysis.price).padEnd(12)} ${signalColor}${analysis.confluence.overall.padEnd(25)}\x1b[0m Score: ${analysis.confluence.score}`);
      console.log(`  RSI: ${analysis.indicators.rsi?.padEnd(6)} | ${analysis.confluence.indicators.rsi || 'N/A'}`);
      
      if (analysis.indicators.volume) {
        console.log(`  Vol: ${analysis.indicators.volume.signal} (${analysis.indicators.volume.ratio.toFixed(2)}x)`);
      }
      
      if (analysis.indicators.funding) {
        console.log(`  Funding: ${analysis.indicators.funding.rate}% - ${analysis.indicators.funding.signal}`);
      }
      
      console.log('');
    }
    
    await new Promise(resolve => setTimeout(resolve, 300));
  }

  console.log(`${'='.repeat(120)}\n`);
  
  return results;
}

async function displayMarketHeatmap(symbols, interval = 'Min15') {
  console.log(`\n${'='.repeat(120)}`);
  console.log(`MARKET HEATMAP - Confluence Scores - ${new Date().toLocaleString()}`);
  console.log(`Timeframe: ${interval}`);
  console.log(`${'='.repeat(120)}\n`);

  const results = [];

  for (const symbol of symbols) {
    const analysis = await calculateComprehensiveAnalysis(symbol, interval);
    
    if (analysis) {
      results.push({
        symbol: analysis.symbol,
        price: analysis.price,
        score: analysis.confluence.score,
        signal: analysis.confluence.overall,
        confidence: analysis.confluence.confidence
      });
    }
    
    await new Promise(resolve => setTimeout(resolve, 300));
  }

  results.sort((a, b) => b.score - a.score);

  console.log('BULLISH RANKINGS:\n');
  results.filter(r => r.score > 0).forEach((r, i) => {
    const bar = '█'.repeat(Math.min(r.score, 20));
    console.log(`${String(i + 1).padStart(2)}. ${r.symbol.padEnd(20)} ${bar.padEnd(20)} Score: ${String(r.score).padStart(3)} | ${r.signal}`);
  });

  console.log('\n\nBEARISH RANKINGS:\n');
  results.filter(r => r.score < 0).slice().reverse().forEach((r, i) => {
    const bar = '█'.repeat(Math.min(Math.abs(r.score), 20));
    console.log(`${String(i + 1).padStart(2)}. ${r.symbol.padEnd(20)} ${bar.padEnd(20)} Score: ${String(r.score).padStart(3)} | ${r.signal}`);
  });

  console.log(`\n${'='.repeat(120)}\n`);
  
  return results;
}

async function main() {
  const symbols = [
    'BTC_USDT',
    'ETH_USDT',
    'SOL_USDT',
    'XRP_USDT',
    'DOGE_USDT',
    'ADA_USDT',
    'AVAX_USDT',
    'DOT_USDT',
    'LINK_USDT',
    'MATIC_USDT',
    'UNI_USDT',
    'LTC_USDT',
    'BCH_USDT',
    'NEAR_USDT',
    'ATOM_USDT'
  ];

  const config = {
    interval: 'Min15',
  };

  console.log('\x1b[36m%s\x1b[0m', `
╔════════════════════════════════════════════════════════════════════════════════════════════════════════════════════╗
║                           MEXC PROFESSIONAL TRADING MONITOR v2.0                                                   ║
║                                                                                                                    ║
║  Multi-Indicator Confluence System with Market Microstructure Analysis                                            ║
║                                                                                                                    ║
║  Indicators: RSI • MACD • Bollinger Bands • Support/Resistance • Volume • Funding Rate • Order Flow • Depth      ║
╚════════════════════════════════════════════════════════════════════════════════════════════════════════════════════╝
  `);

  // MODE 1: High confidence signals only (RECOMMENDED FOR TRADING)
  await displayHighConfidenceSignals(symbols, config.interval);

  // MODE 2: Full market overview (ALL PAIRS)
  // await displayFullMarketOverview(symbols, config.interval);

  // MODE 3: Market heatmap (RANKED BY STRENGTH)
  // await displayMarketHeatmap(symbols, config.interval);
}

main();

export {
  calculateRSI,
  calculateMACD,
  calculateBollingerBands,
  findSupportResistance,
  analyzeVolume,
  analyzeFundingRate,
  analyzeOrderFlow,
  analyzeDepth,
  analyzeEnhancedConfluence,
  calculateComprehensiveAnalysis,
  displayHighConfidenceSignals,
  displayFullMarketOverview,
  displayMarketHeatmap
};