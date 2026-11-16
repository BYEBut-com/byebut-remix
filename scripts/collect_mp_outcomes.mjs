#!/usr/bin/env node
/**
 * collect_mp_outcomes.mjs — Ground truth de billing desde Mercado Pago.
 *
 * Consulta la API real de MP (/v1/payments/search) y registra un record en
 * el knowledge battery (:8087 /api/v1/battery/record) con los outcomes
 * observables de los últimos 7 días: cantidad de pagos, aprobados y
 * revenue real en USD.
 *
 * Limpieza del dataset (reglas duras):
 * - source "mp:api" + confidence 0.9 → cuenta como verified en el quality gate.
 * - dedup_key "mp:payments:YYYY-MM-DD" → un record por día; re-correr el
 *   mismo día actualiza en vez de duplicar (el primer write gana en dedup,
 *   así que correr una vez al día alcanza).
 * - Si la API falla o no hay token → NO se graba nada (nunca se fabrica).
 * - Ventana móvil de 7 días: el "output" describe el estado actual, no un
 *   evento inmutable — por eso el dedup es por día de corrida.
 *
 * Uso:  node scripts/collect_mp_outcomes.mjs
 * Env:  MERCADOPAGO_ACCESS_TOKEN (de .env), BYEBUT_BATTERY_URL (default :8087)
 */
import { config as dotenvConfig } from 'dotenv';
import { existsSync } from 'node:fs';

// .env.local tiene el token real (APP_USR-...); .env solo tiene placeholder.
dotenvConfig({ path: existsSync('.env.local') ? '.env.local' : '.env' });

const TOKEN = process.env.MERCADOPAGO_ACCESS_TOKEN;
const BASE = (process.env.BYEBUT_BATTERY_URL || 'http://127.0.0.1:8087').replace(/\/$/, '');
const WINDOW_DAYS = 7;

if (!TOKEN) {
  console.error('[mp-outcomes] MERCADOPAGO_ACCESS_TOKEN no configurado — sin datos reales no se graba nada.');
  process.exit(1);
}

// MP /payments/search no acepta range+begin_date de forma estable →
// traemos los últimos 100 ordenados por fecha y filtramos client-side.
const sinceMs = Date.now() - WINDOW_DAYS * 24 * 3600 * 1000;
const url = 'https://api.mercadopago.com/v1/payments/search?sort=date_created&criteria=desc&limit=100';

let payments;
try {
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${TOKEN}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!resp.ok) {
    console.error(`[mp-outcomes] MP API HTTP ${resp.status} — no se graba nada.`);
    process.exit(1);
  }
  const data = await resp.json();
  const all = data.results || [];
  // date_created viene como "2026-11-15T10:20:30.000-03:00" — parsear a ms.
  payments = all.filter((p) => {
    const t = Date.parse(p.date_created || '');
    return Number.isFinite(t) && t >= sinceMs;
  });
} catch (e) {
  console.error(`[mp-outcomes] MP API inalcanzable: ${e.message} — no se graba nada.`);
  process.exit(1);
}

const byStatus = {};
let approvedRevenue = 0;
let approvedCount = 0;
for (const p of payments) {
  const s = p.status || 'unknown';
  byStatus[s] = (byStatus[s] || 0) + 1;
  if (s === 'approved') {
    approvedCount += 1;
    approvedRevenue += Number(p.transaction_amount || 0);
  }
}

const today = new Date().toISOString().slice(0, 10);
const payload = {
  query: `Mercado Pago real outcomes — últimos ${WINDOW_DAYS} días: ${payments.length} pagos, ${approvedCount} aprobados, revenue aprobado $${approvedRevenue.toFixed(2)} USD`,
  output: {
    window_days: WINDOW_DAYS,
    total_payments: payments.length,
    approved_payments: approvedCount,
    approved_revenue_usd: Number(approvedRevenue.toFixed(2)),
    by_status: byStatus,
    newest_payment: payments[0]?.date_created || null,
    currency_note: 'transaction_amount en moneda original del pago; MP devuelve amounts heterogéneos — tratar revenue como indicador, no contable',
  },
  domain: 'billing:mp_payments',
  confidence: 0.9,
  source: 'mp:api',
  dedup_key: `mp:payments:${today}`,
  metadata: {
    type: 'external_outcome',
    provider: 'mercadopago',
    collected_at: new Date().toISOString(),
  },
};

try {
  const resp = await fetch(`${BASE}/api/v1/battery/record`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });
  const text = await resp.text();
  console.log(`[mp-outcomes] battery/record HTTP ${resp.status}: ${text.slice(0, 200)}`);
  if (!resp.ok) process.exit(1);
} catch (e) {
  console.error(`[mp-outcomes] battery ingest falló: ${e.message}`);
  process.exit(1);
}
