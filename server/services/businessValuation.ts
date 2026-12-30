/**
 * businessValuation.ts — Motor de Tasación de Activos Digitales (Prior Flippa + k-NN Comps + BrokerAI Suite)
 *
 * Basado en:
 *   - `.agents/data/tasacion/flippa-comps-2026-12-29.json` (14 deals en vivo, asking multiples)
 *   - Algoritmia k-NN z-normalizada alineada con `rust-prediction-sidecar/src/prediction_modules/contrafactual.rs`
 *   - Sensores S13 (deuda), S14 (claims), S15 (readiness) y hash-chain `.agents/data/tasacion/chain.jsonl`
 *
 * Regla de honestidad:
 *   - Si el activo es pre-revenue (revenue = 0 y profit = 0), NO aplica múltiplos de Flippa.
 *   - Si la muestra de comps tiene n < 5, declara `evidence: "low"`.
 *   - Siempre etiqueta `benchmark_prior` / `asking_not_closing`.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

export const AssetTypeSchema = z.enum(['saas', 'ios_app', 'ecommerce', 'kdp_content']);
export type AssetType = z.infer<typeof AssetTypeSchema>;

export const BusinessValuationInputSchema = z.object({
  business_name: z.string().min(1).max(160).optional(),
  asset_type: AssetTypeSchema,
  niche: z.string().max(100).optional(),
  country: z.string().max(80).optional(),
  annual_revenue_usd: z.number().min(0).default(0),
  arr_usd: z.number().min(0).optional(),
  monthly_net_profit_usd: z.number().min(0).default(0),
  owner_addbacks_annual_usd: z.number().min(0).optional().default(0),
  age_years: z.number().min(0).max(100).default(1),
  growth_yoy_pct: z.number().min(-100).max(1000).optional(),
  churn_rate_pct: z.number().min(0).max(100).optional(),
  annual_plans_pct: z.number().min(0).max(100).optional(),
  owner_hours_per_week: z.number().min(0).max(100).optional(),
  monthly_page_views: z.number().min(0).optional(),
  has_trademark_or_ip: z.boolean().optional().default(false),
  single_channel_risk: z.boolean().optional().default(false),
  debt_risk_score: z.number().min(0).max(100).optional(),
  claims_verified_ratio: z.number().min(0).max(1).optional(),
  currency: z.enum(['USD', 'EUR', 'UYU']).optional().default('USD'),
});

export type BusinessValuationInput = z.infer<typeof BusinessValuationInputSchema>;

interface RawCompDeal {
  id: string;
  asking_usd: number;
  asset_type: string;
  niche: string;
  monthly_profit_usd: number;
  annual_profit_usd: number;
  profit_multiple: number;
  revenue_multiple: number;
  implied_annual_revenue_usd: number;
  implied_net_margin_pct: number;
  age_years: number;
  country: string;
  status: string;
}

interface CompsDataset {
  schema_version: string;
  source: string;
  captured_at: string;
  disclaimer: string;
  stats_by_asset_type: Record<
    string,
    {
      count: number;
      asking_min_usd: number;
      asking_max_usd: number;
      profit_multiple: { min: number; median: number; avg: number; max: number };
      revenue_multiple: { min: number; median: number; avg: number; max: number };
      implied_net_margin_pct: { min: number; median: number; avg: number; max: number };
      loi_count: number;
    }
  >;
  live_deals: RawCompDeal[];
}

const ASSET_TYPE_MAP: Record<AssetType, string> = {
  saas: 'SaaS',
  ios_app: 'iOS App',
  ecommerce: 'Ecommerce',
  kdp_content: 'Amazon KDP',
};

let cachedComps: { data: CompsDataset; loadedAt: number } | null = null;
const COMPS_CACHE_TTL_MS = 5 * 60 * 1000;

function loadCompsDataset(): CompsDataset | null {
  if (cachedComps && Date.now() - cachedComps.loadedAt < COMPS_CACHE_TTL_MS) {
    return cachedComps.data;
  }
  const candidates = [
    path.resolve(process.cwd(), '.agents/data/tasacion/flippa-comps-2026-12-29.json'),
    path.resolve(process.cwd(), '../.agents/data/tasacion/flippa-comps-2026-12-29.json'),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const parsed = JSON.parse(fs.readFileSync(p, 'utf8')) as CompsDataset;
        cachedComps = { data: parsed, loadedAt: Date.now() };
        return parsed;
      }
    } catch {
      // ignore and try next
    }
  }
  return null;
}

/**
 * k-NN sobre deals comparables (mismo principio de distancia euclídea z-normalizada
 * que `rust-prediction-sidecar/src/prediction_modules/contrafactual.rs`).
 */
export function findComparableDeals(input: BusinessValuationInput, k = 3) {
  const dataset = loadCompsDataset();
  if (!dataset || !dataset.live_deals.length) {
    return {
      status: 'no_data' as const,
      n_neighbors: 0,
      low_evidence: true,
      neighbors: [],
      matched_features: [],
      mean_distance: null,
      nearest_distance: null,
    };
  }

  const targetType = ASSET_TYPE_MAP[input.asset_type];
  const sameType = dataset.live_deals.filter((d) => d.asset_type === targetType);
  const candidates = sameType.length >= 2 ? sameType : dataset.live_deals;

  const annualRevenue = Math.max(input.annual_revenue_usd, input.arr_usd ?? 0);
  const annualProfit = input.monthly_net_profit_usd * 12;
  const profitMarginPct = annualRevenue > 0 ? (annualProfit / annualRevenue) * 100 : null;

  const queryVec: Record<string, number> = {
    annual_profit_usd: annualProfit,
    age_years: input.age_years,
  };
  if (annualRevenue > 0) queryVec.implied_annual_revenue_usd = annualRevenue;
  if (profitMarginPct !== null) queryVec.implied_net_margin_pct = profitMarginPct;

  const keys = Object.keys(queryVec);
  const mean: Record<string, number> = {};
  const std: Record<string, number> = {};

  for (const key of keys) {
    const vals = candidates
      .map((c) => (c as unknown as Record<string, number>)[key])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    if (vals.length < 2) continue;
    const m = vals.reduce((a, b) => a + b, 0) / vals.length;
    const variance = vals.reduce((acc, v) => acc + (v - m) ** 2, 0) / vals.length;
    const s = Math.sqrt(variance);
    if (s > Number.EPSILON) {
      mean[key] = m;
      std[key] = s;
    }
  }

  const activeKeys = Object.keys(mean);
  if (activeKeys.length === 0) {
    return {
      status: 'insufficient_evidence' as const,
      n_neighbors: 0,
      low_evidence: true,
      neighbors: [],
      matched_features: [],
      mean_distance: null,
      nearest_distance: null,
    };
  }

  const scored = candidates
    .map((c) => {
      let acc = 0;
      let count = 0;
      for (const key of activeKeys) {
        const q = queryVec[key];
        const r = (c as unknown as Record<string, number>)[key];
        const mKey = mean[key];
        const sKey = std[key];
        if (
          typeof q !== 'number' ||
          typeof r !== 'number' ||
          !Number.isFinite(r) ||
          typeof mKey !== 'number' ||
          typeof sKey !== 'number'
        )
          continue;
        const z = (q - mKey) / sKey - (r - mKey) / sKey;
        acc += z * z;
        count += 1;
      }
      if (count === 0) return null;
      return {
        distance: Number(Math.sqrt(acc / count).toFixed(3)),
        deal: {
          asset_type: c.asset_type,
          niche: c.niche,
          age_years: c.age_years,
          profit_multiple: c.profit_multiple,
          revenue_multiple: c.revenue_multiple,
          implied_net_margin_pct: c.implied_net_margin_pct,
          status: c.status,
          country: c.country,
        },
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, Math.max(1, k));

  const n = scored.length;
  const meanDist =
    n > 0 ? Number((scored.reduce((a, b) => a + b.distance, 0) / n).toFixed(3)) : null;

  return {
    status: 'ok' as const,
    scope: sameType.length >= 2 ? 'same_asset_type' : 'cross_category_fallback',
    n_neighbors: n,
    low_evidence: n < 5,
    matched_features: activeKeys,
    nearest_distance: scored[0]?.distance ?? null,
    mean_distance: meanDist,
    neighbors: scored,
  };
}

function roundUsd(n: number): number {
  return Math.round(n);
}

/**
 * Calcula valoración por benchmark prior (Flippa) + ajustes observables + k-NN comps.
 */
export function computeBusinessValuation(input: BusinessValuationInput) {
  const dataset = loadCompsDataset();
  const annualRevenue = Math.max(input.annual_revenue_usd, input.arr_usd ?? 0);
  const annualProfit = input.monthly_net_profit_usd * 12;
  const sdeAnnual = annualProfit + (input.owner_addbacks_annual_usd ?? 0);

  if (annualRevenue <= 0 && annualProfit <= 0 && sdeAnnual <= 0) {
    return {
      status: 'pre_revenue' as const,
      asset_type: input.asset_type,
      evidence: 'pre_revenue' as const,
      message:
        'Activos pre-revenue no califican para múltiplos de ingresos o ganancia; usar piso por costo de replicación.',
      valuation_usd: null,
      multiples: null,
      adjustments: [],
      readiness_score: computeReadinessScore(input, 0),
      comparables: findComparableDeals(input, 3),
    };
  }

  const label = ASSET_TYPE_MAP[input.asset_type];
  const stat = dataset?.stats_by_asset_type?.[label];
  const baseLow = stat?.profit_multiple.min ?? 1.8;
  const baseMid = stat?.profit_multiple.median ?? 2.5;
  const baseHigh = stat?.profit_multiple.max ?? 3.5;
  const revLow = stat?.revenue_multiple.min ?? 0.5;
  const revMid = stat?.revenue_multiple.median ?? 1.0;
  const revHigh = stat?.revenue_multiple.max ?? 1.5;
  const sampleSize = stat?.count ?? 0;

  // Modificadores transparentes y acotados (no inflan sin evidencia)
  const adjustments: Array<{ factor: string; delta_multiple: number; rationale: string }> = [];
  let delta = 0;

  if (input.age_years >= 5) {
    delta += 0.35;
    adjustments.push({
      factor: 'age_years>=5',
      delta_multiple: 0.35,
      rationale: 'Track record consolidado (>=5 años)',
    });
  } else if (input.age_years >= 3) {
    delta += 0.15;
    adjustments.push({
      factor: 'age_years>=3',
      delta_multiple: 0.15,
      rationale: 'Operación madura (3–4 años)',
    });
  } else if (input.age_years < 1.5) {
    delta -= 0.25;
    adjustments.push({
      factor: 'age_years<1.5',
      delta_multiple: -0.25,
      rationale: 'Riesgo de activo joven (<18 meses)',
    });
  }

  if (typeof input.growth_yoy_pct === 'number') {
    if (input.growth_yoy_pct >= 50) {
      delta += 0.3;
      adjustments.push({
        factor: 'growth_yoy>=50%',
        delta_multiple: 0.3,
        rationale: 'Crecimiento acelerado YoY',
      });
    } else if (input.growth_yoy_pct < 0) {
      delta -= 0.35;
      adjustments.push({
        factor: 'growth_yoy<0%',
        delta_multiple: -0.35,
        rationale: 'Tendencia de ingresos en contracción',
      });
    }
  }

  if (typeof input.churn_rate_pct === 'number') {
    if (input.churn_rate_pct <= 5) {
      delta += 0.25;
      adjustments.push({
        factor: 'churn<=5%',
        delta_multiple: 0.25,
        rationale: 'Retención saludable (churn <=5%)',
      });
    } else if (input.churn_rate_pct >= 12) {
      delta -= 0.3;
      adjustments.push({
        factor: 'churn>=12%',
        delta_multiple: -0.3,
        rationale: 'Churn elevado (>=12%)',
      });
    }
  }

  if (typeof input.annual_plans_pct === 'number' && input.annual_plans_pct >= 50) {
    delta += 0.2;
    adjustments.push({
      factor: 'annual_plans>=50%',
      delta_multiple: 0.2,
      rationale: 'Alta previsibilidad por planes anuales',
    });
  }

  if (typeof input.owner_hours_per_week === 'number') {
    if (input.owner_hours_per_week <= 10) {
      delta += 0.2;
      adjustments.push({
        factor: 'owner_hours<=10',
        delta_multiple: 0.2,
        rationale: 'Baja dependencia operativa del fundador',
      });
    } else if (input.owner_hours_per_week >= 35) {
      delta -= 0.25;
      adjustments.push({
        factor: 'owner_hours>=35',
        delta_multiple: -0.25,
        rationale: 'Alta dependencia del fundador',
      });
    }
  }

  if (input.has_trademark_or_ip) {
    delta += 0.15;
    adjustments.push({
      factor: 'trademark_or_ip',
      delta_multiple: 0.15,
      rationale: 'Marca registrada o propiedad intelectual protegida',
    });
  }

  if (input.single_channel_risk) {
    delta -= 0.3;
    adjustments.push({
      factor: 'single_channel_risk',
      delta_multiple: -0.3,
      rationale: 'Concentración de tráfico/ingresos en un solo canal',
    });
  }

  if (typeof input.debt_risk_score === 'number' && input.debt_risk_score < 50) {
    delta -= 0.25;
    adjustments.push({
      factor: 'debt_risk<50',
      delta_multiple: -0.25,
      rationale: 'Deuda técnica/operativa elevada (S13)',
    });
  }

  if (typeof input.claims_verified_ratio === 'number' && input.claims_verified_ratio < 0.5) {
    delta -= 0.2;
    adjustments.push({
      factor: 'claims_verified<50%',
      delta_multiple: -0.2,
      rationale: 'Baja proporción de claims verificables (S14)',
    });
  }

  const clampedDelta = Math.max(-1.0, Math.min(1.0, Number(delta.toFixed(2))));
  const adjLow = Math.max(0.8, Number((baseLow + clampedDelta * 0.7).toFixed(2)));
  const adjMid = Math.max(1.0, Number((baseMid + clampedDelta).toFixed(2)));
  const adjHigh = Math.max(adjMid + 0.3, Number((baseHigh + clampedDelta * 1.1).toFixed(2)));

  const useProfitBase = sdeAnnual > 0;
  const valLow = useProfitBase ? sdeAnnual * adjLow : annualRevenue * revLow;
  const valMid = useProfitBase ? sdeAnnual * adjMid : annualRevenue * revMid;
  const valHigh = useProfitBase ? sdeAnnual * adjHigh : annualRevenue * revHigh;

  const profitMarginPct =
    annualRevenue > 0 ? Number(((annualProfit / annualRevenue) * 100).toFixed(1)) : null;
  const readinessScore = computeReadinessScore(input, profitMarginPct ?? 0);

  return {
    status: 'ok' as const,
    asset_type: input.asset_type,
    currency: input.currency ?? 'USD',
    evidence: sampleSize < 5 ? ('low' as const) : ('medium' as const),
    source_tag: 'benchmark_prior_asking_not_closing',
    sample_size: sampleSize,
    inputs_summary: {
      annual_revenue_usd: roundUsd(annualRevenue),
      annual_net_profit_usd: roundUsd(annualProfit),
      sde_annual_usd: roundUsd(sdeAnnual),
      profit_margin_pct: profitMarginPct,
      age_years: input.age_years,
    },
    valuation_usd: {
      low: roundUsd(valLow),
      mid: roundUsd(valMid),
      high: roundUsd(valHigh),
      basis: useProfitBase ? 'sde_profit_multiple' : 'revenue_multiple_fallback',
    },
    multiples: {
      profit_multiple_band: { low: adjLow, mid: adjMid, high: adjHigh },
      revenue_multiple_band: { low: revLow, mid: revMid, high: revHigh },
      base_profit_multiple_median: baseMid,
      net_adjustment: clampedDelta,
    },
    adjustments,
    readiness_score: readinessScore,
    comparables: findComparableDeals(input, 3),
    disclaimer:
      dataset?.disclaimer ??
      'Los múltiplos reflejan asking prices de referencia de mercado, no precios de cierre auditados.',
  };
}

function computeReadinessScore(input: BusinessValuationInput, profitMarginPct: number): number {
  let score = 40;
  if (input.age_years >= 3) score += 15;
  else if (input.age_years >= 1) score += 8;
  if (profitMarginPct >= 30) score += 10;
  if (input.has_trademark_or_ip) score += 10;
  if (!input.single_channel_risk) score += 8;
  if (typeof input.owner_hours_per_week === 'number' && input.owner_hours_per_week <= 15)
    score += 7;
  if (typeof input.churn_rate_pct === 'number' && input.churn_rate_pct <= 8) score += 5;
  if (typeof input.claims_verified_ratio === 'number')
    score += Math.round(input.claims_verified_ratio * 5);
  return Math.max(0, Math.min(100, score));
}

function readLatestChainHead(): { chain_hash: string; run_id: string; timestamp: string } | null {
  const candidates = [
    path.resolve(process.cwd(), '.agents/data/tasacion/chain.jsonl'),
    path.resolve(process.cwd(), '../.agents/data/tasacion/chain.jsonl'),
  ];
  for (const p of candidates) {
    try {
      if (!fs.existsSync(p)) continue;
      const lines = fs.readFileSync(p, 'utf8').trim().split('\n').filter(Boolean);
      if (lines.length === 0) continue;
      const lastLine = lines[lines.length - 1];
      if (!lastLine) continue;
      const last = JSON.parse(lastLine);
      if (last?.chain_hash) {
        return {
          chain_hash: String(last.chain_hash),
          run_id: String(last.run_id ?? 'unknown'),
          timestamp: String(last.timestamp ?? ''),
        };
      }
    } catch {
      // ignore
    }
  }
  return null;
}

function readSensorSummary() {
  const candidates = [
    path.resolve(process.cwd(), 'reports/VALUATION_LATEST.json'),
    path.resolve(process.cwd(), '../reports/VALUATION_LATEST.json'),
  ];
  for (const p of candidates) {
    try {
      if (!fs.existsSync(p)) continue;
      const snap = JSON.parse(fs.readFileSync(p, 'utf8'));
      return {
        debt_risk: snap?.debt_risk
          ? { score: snap.debt_risk.score, severity: snap.debt_risk.severity }
          : null,
        claims_audit: snap?.claims_audit
          ? {
              total: snap.claims_audit.total,
              verified: snap.claims_audit.verified,
              claimed: snap.claims_audit.claimed,
              superseded: snap.claims_audit.superseded,
            }
          : null,
        verticals_readiness: snap?.verticals_readiness
          ? {
              total: snap.verticals_readiness.total,
              avg_score: snap.verticals_readiness.avg_score,
            }
          : null,
      };
    } catch {
      // ignore
    }
  }
  return null;
}

/**
 * Suite "BrokerAI propio":
 *   1. P&L normalizado
 *   2. CIM (Confidential Information Memorandum)
 *   3. Data Room checklist + sello hash-chained
 */
export function buildBrokerAISuite(input: BusinessValuationInput) {
  const valuation = computeBusinessValuation(input);
  const annualRevenue = Math.max(input.annual_revenue_usd, input.arr_usd ?? 0);
  const annualProfit = input.monthly_net_profit_usd * 12;
  const impliedExpenses = Math.max(0, annualRevenue - annualProfit);
  const addbacks = input.owner_addbacks_annual_usd ?? 0;
  const sdeAnnual = annualProfit + addbacks;

  const pnl = {
    period: 'TTM (12 meses)',
    currency: 'USD',
    gross_revenue_usd: roundUsd(annualRevenue),
    operating_expenses_usd: roundUsd(impliedExpenses),
    net_profit_usd: roundUsd(annualProfit),
    owner_addbacks_usd: roundUsd(addbacks),
    sde_normalized_usd: roundUsd(sdeAnnual),
    net_margin_pct:
      annualRevenue > 0 ? Number(((annualProfit / annualRevenue) * 100).toFixed(1)) : 0,
    sde_margin_pct: annualRevenue > 0 ? Number(((sdeAnnual / annualRevenue) * 100).toFixed(1)) : 0,
  };

  const cim = {
    title: `CIM — ${input.business_name || input.asset_type.toUpperCase()}`,
    generated_at: new Date().toISOString(),
    executive_summary: `${input.business_name || 'Activo digital'} (${input.asset_type}${input.niche ? ` / ${input.niche}` : ''}) con ${input.age_years} año(s) de operación, ingresos anuales de USD ${roundUsd(annualRevenue).toLocaleString('en-US')} y SDE normalizado de USD ${roundUsd(sdeAnnual).toLocaleString('en-US')}.`,
    valuation_range_usd: valuation.valuation_usd,
    key_strengths: valuation.adjustments
      .filter((a) => a.delta_multiple > 0)
      .map((a) => a.rationale),
    key_risks: valuation.adjustments.filter((a) => a.delta_multiple < 0).map((a) => a.rationale),
    evidence_level: valuation.evidence,
  };

  const checklist = [
    { item: 'P&L normalizado 12–24 meses', status: annualRevenue > 0 ? 'ready' : 'missing' },
    {
      item: 'Verificación de churn y recurrencia',
      status: typeof input.churn_rate_pct === 'number' ? 'ready' : 'pending',
    },
    { item: 'Registro de marca / IP', status: input.has_trademark_or_ip ? 'ready' : 'pending' },
    {
      item: 'Diversificación de canales',
      status: !input.single_channel_risk ? 'ready' : 'attention',
    },
    {
      item: 'Auditoría de deuda técnica (S13)',
      status: typeof input.debt_risk_score === 'number' ? 'ready' : 'pending',
    },
    {
      item: 'Auditoría de claims (S14)',
      status: typeof input.claims_verified_ratio === 'number' ? 'ready' : 'pending',
    },
  ];

  const payloadForHash = JSON.stringify({
    input,
    pnl,
    valuation_usd: valuation.valuation_usd,
    checklist,
  });
  const contentHash = crypto.createHash('sha256').update(payloadForHash).digest('hex');
  const chainHead = readLatestChainHead();
  const parentHash = chainHead?.chain_hash ?? '0'.repeat(64);
  const sealHash = crypto
    .createHash('sha256')
    .update(parentHash + contentHash)
    .digest('hex');

  return {
    success: true,
    valuation,
    pnl,
    cim,
    data_room: {
      checklist,
      ready_count: checklist.filter((c) => c.status === 'ready').length,
      total_items: checklist.length,
      sensors_snapshot: readSensorSummary(),
      hash_chain_seal: {
        content_hash: contentHash,
        parent_hash: parentHash,
        seal_hash: sealHash,
        anchored_run_id: chainHead?.run_id ?? null,
      },
    },
  };
}
