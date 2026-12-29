#!/usr/bin/env node

/**
 * Binance Breadth Probe
 *
 * Script de diagnóstico para medir la amplitud del mercado spot de Binance.
 * Mide el porcentaje de los principales pares USDT (por volumen) que subieron
 * en las últimas 24 horas.
 *
 * Espejo funcional del oráculo `finance_binance_breadth` del rust-prediction-sidecar.
 *
 * Uso:
 *   node scripts/oracles/binance-breadth-probe.mjs [--top-n <n>] [--pretty]
 */

import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    'top-n': { type: 'string', default: '100' },
    'pretty': { type: 'boolean', default: false },
  },
});

const TOP_N = parseInt(values['top-n'], 10) || 100;
const PRETTY = values['pretty'];
const BASE_URL = 'https://api.binance.com';
const ENDPOINT = '/api/v3/ticker/24hr';
const TIMEOUT_MS = 30000;

/**
 * Filtra si un símbolo es elegible para el cálculo de amplitud.
 * Debe terminar en USDT y no ser un token apalancado (UP, DOWN, BULL, BEAR).
 * @param {string} symbol
 * @returns {boolean}
 */
function isEligibleSymbol(symbol) {
  if (!symbol.endsWith('USDT')) return false;
  const upper = symbol.toUpperCase();
  return !(
    upper.includes('UPUSDT') ||
    upper.includes('DOWNUSDT') ||
    upper.includes('BULLUSDT') ||
    upper.includes('BEARUSDT')
  );
}

/**
 * Parsea el cuerpo de la respuesta de Binance.
 * @param {any} body
 * @returns {Array<{symbol: string, priceChangePercent: number, quoteVolume: number}>}
 */
function parseTickers(body) {
  if (!Array.isArray(body)) return [];

  return body
    .filter(t => {
      const symbol = t.symbol;
      return typeof symbol === 'string' && isEligibleSymbol(symbol);
    })
    .map(t => {
      // Binance devuelve strings numéricos, los parseamos a float
      const priceChangePercent = parseFloat(t.priceChangePercent) || 0;
      const quoteVolume = parseFloat(t.quoteVolume) || 0;
      return {
        symbol: t.symbol,
        priceChangePercent,
        quoteVolume
      };
    });
}

/**
 * Calcula la amplitud (breadth) y métricas auxiliares.
 * @param {Array<{symbol: string, priceChangePercent: number, quoteVolume: number}>} tickers
 * @param {number} topN
 * @returns {object}
 */
function computeBreadth(tickers, topN) {
  if (tickers.length === 0) {
    return {
      breadth: 0,
      universe_size: 0,
      up_count: 0,
      down_count: 0,
      flat_count: 0,
      top_symbols: []
    };
  }

  // Ordenar por quoteVolume descendente
  const sorted = [...tickers].sort((a, b) => b.quoteVolume - a.quoteVolume);
  const top = sorted.slice(0, topN);

  const upCount = top.filter(t => t.priceChangePercent > 0).length;
  const downCount = top.filter(t => t.priceChangePercent < 0).length;
  const flatCount = top.filter(t => t.priceChangePercent === 0).length;

  const breadth = top.length > 0 ? (upCount / top.length) * 100 : 0;

  // Primeros 10 símbolos para inspección
  const topSymbols = top.slice(0, 10).map(t => ({
    symbol: t.symbol,
    priceChangePercent: t.priceChangePercent
  }));

  return {
    breadth: Math.round(breadth * 100) / 100,
    top_n: topN,
    universe_size: tickers.length,
    up_count: upCount,
    down_count: downCount,
    flat_count: flatCount,
    top_symbols: topSymbols,
    timestamp: new Date().toISOString()
  };
}

async function main() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const url = `${BASE_URL}${ENDPOINT}`;
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'Accept': 'application/json'
      }
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    const tickers = parseTickers(data);

    if (tickers.length === 0) {
      throw new Error("No se encontraron tickers elegibles (USDT)");
    }

    const result = computeBreadth(tickers, TOP_N);

    const output = PRETTY ? JSON.stringify(result, null, 2) : JSON.stringify(result);
    console.log(output);

  } catch (error) {
    if (error.name === 'AbortError') {
      console.error(`Error: Timeout de ${TIMEOUT_MS}ms al conectar con Binance`);
    } else {
      console.error(`Error: ${error.message}`);
    }
    process.exit(1);
  } finally {
    clearTimeout(timeoutId);
  }
}

main();