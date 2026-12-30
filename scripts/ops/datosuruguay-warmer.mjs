#!/usr/bin/env node
/**
 * Keep-alive de datosuruguay.com (Heroku free dyno duerme tras ~30min idle).
 * Los oráculos uy_* y GET /api/v1/uy/indicators fetchean con timeout 10s —
 * si el dyno está dormido, el wake-up tarda más y todas las llamadas fallan
 * ("error sending request"). Un ping cada 20min mantiene el dyno despierto.
 * Corre como cron pm2 (autorestart:false), un request por path, limit=1.
 */
const BASE = 'https://datosuruguay.com/api/v1/';
const PATHS = [
  'inflation',
  'labor-statistics',
  'monetary-policy-rate',
  'gdp',
  'exchange-rates',
];

const results = [];
for (const p of PATHS) {
  try {
    const res = await fetch(`${BASE}${p}?limit=1`, {
      signal: AbortSignal.timeout(25_000),
      headers: { 'user-agent': 'byebut-warmer/0.1' },
    });
    results.push(`${p}:${res.status}`);
  } catch (e) {
    results.push(`${p}:ERR(${(e && e.message) || e})`);
  }
}
console.log(`[datosuruguay-warmer] ${new Date().toISOString()} ${results.join(' ')}`);
