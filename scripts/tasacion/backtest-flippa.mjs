#!/usr/bin/env node
/**
 * backtest-flippa.mjs — Backtest leave-one-in de calibración del tasador de
 * activos digitales contra los 14 comps Flippa (asking prices).
 *
 * Para cada deal: construye un BusinessValuationInput con los campos
 * observables del deal (profit, edad, revenue implícito) y compara
 * valuation_usd.mid vs asking_usd real.
 *
 * CAVEAT: las bandas de múltiplos se calcularon sobre los 14 deals (in-sample).
 * Sirve para medir qué tan "ajustado" está el prior, no como validación
 * out-of-sample real.
 *
 * Uso: node --import tsx scripts/tasacion/backtest-flippa.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeBusinessValuation } from '../../server/services/businessValuation.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const COMPS = path.join(ROOT, '.agents/data/tasacion/flippa-comps-2026-12-29.json');

const TYPE_MAP = {
  SaaS: 'saas',
  'iOS App': 'ios_app',
  Ecommerce: 'ecommerce',
  'Amazon KDP': 'kdp_content',
};

const dataset = JSON.parse(fs.readFileSync(COMPS, 'utf8'));
const deals = dataset.live_deals;

const rows = [];
for (const d of deals) {
  const input = {
    asset_type: TYPE_MAP[d.asset_type] ?? 'ecommerce',
    niche: d.niche,
    country: d.country,
    annual_revenue_usd: d.implied_annual_revenue_usd ?? 0,
    monthly_net_profit_usd: d.monthly_profit_usd ?? d.annual_profit_usd / 12,
    age_years: d.age_years ?? 1,
  };
  const out = computeBusinessValuation(input);
  const mid = out.valuation_usd?.mid ?? null;
  const low = out.valuation_usd?.low ?? null;
  const high = out.valuation_usd?.high ?? null;
  const asking = d.asking_usd;
  const errPct = mid ? ((mid - asking) / asking) * 100 : null;
  const within = mid != null && low != null && high != null && asking >= low && asking <= high;
  rows.push({
    id: d.id,
    type: d.asset_type,
    niche: d.niche,
    asking,
    predicted_mid: mid,
    band: [low, high],
    err_pct: errPct == null ? null : Number(errPct.toFixed(1)),
    within_band: within,
    basis: out.valuation_usd?.basis,
    evidence: out.evidence,
    adj: out.multiples?.net_adjustment,
  });
}

const errs = rows.map((r) => r.err_pct).filter((e) => e != null);
const absErrs = errs.map(Math.abs);
const meanAbs = absErrs.reduce((a, b) => a + b, 0) / absErrs.length;
const medianAbs = [...absErrs].sort((a, b) => a - b)[Math.floor(absErrs.length / 2)];
const withinCount = rows.filter((r) => r.within_band).length;
const signedMean = errs.reduce((a, b) => a + b, 0) / errs.length;

console.log(JSON.stringify({
  n_deals: rows.length,
  metric: 'asking_usd vs valuation_usd.mid (in-sample bands)',
  mean_signed_error_pct: Number(signedMean.toFixed(1)),
  mean_abs_error_pct: Number(meanAbs.toFixed(1)),
  median_abs_error_pct: Number(medianAbs.toFixed(1)),
  within_band_pct: Number(((withinCount / rows.length) * 100).toFixed(0)),
  rows,
}, null, 2));
