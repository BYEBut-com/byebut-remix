/**
 * Strategy Alignment — el "north star" del compás.
 *
 * Lee `.harness/strategy/portfolio.json` (fuente de verdad del portfolio
 * estratégico) y lo cruza con el snapshot vivo:
 *  - north_star_metrics → NorthStarMetricState (objetivo vs medición real)
 *  - opportunities[]    → RankedOpportunity ordenadas por score ponderado
 *  - decision_policy.replan_triggers → trigger_candidates machine-checkables
 *
 * El portfolio define QUÉ importa; el snapshot define CÓMO vamos.
 */

import fs from 'node:fs';
import path from 'node:path';
import type {
  NetworkSnapshot,
  NorthStarMetricState,
  RankedOpportunity,
  ReplanProposal,
  StrategyAlignment,
} from './types.js';
import { repoRoot } from '../batteryStats.js';

interface PortfolioMetric {
  id: string;
  objective?: string;
  target?: string;
  [k: string]: unknown;
}

interface PortfolioOpportunity {
  id?: string;
  title?: string;
  status?: string;
  score?: number;
  axes?: Record<string, number>;
  recommended_option_id?: string;
  human_approval_required?: boolean;
  next_review_at?: string;
}

interface Portfolio {
  updated_at?: string;
  north_star_metrics?: PortfolioMetric[];
  objectives?: Record<string, number>;
  opportunities?: PortfolioOpportunity[];
  decision_policy?: { replan_triggers?: string[] };
}

function loadPortfolio(): Portfolio | null {
  try {
    const file = path.join(repoRoot(), '.harness', 'strategy', 'portfolio.json');
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8')) as Portfolio;
  } catch {
    return null;
  }
}

// ─── Medición viva de métricas north-star ─────────────────────────────
// Cada métrica del portfolio tiene un mapeo a una señal real del stack.
// Si no hay señal confiable → measured.value=null + status='unknown'.
// Honesto > inventado.

function measureMetric(
  metric: PortfolioMetric,
  snap: NetworkSnapshot
): NorthStarMetricState['measured'] {
  const dev = snap.swarm_dev as Record<string, any>;
  const capacity = dev.capacity as Record<string, any> | undefined;
  const verdict = dev.verdict as Record<string, any> | undefined;
  const id = metric.id.toLowerCase();

  // Heurística por keywords del id — el portfolio usa ids tipo
  // "agents_with_data", "smoke_pass_rate", etc. Se matchea por substring.
  const has = (...keys: string[]) => keys.some((k) => id.includes(k));

  if (has('agent') && has('data') && capacity && !('error' in capacity)) {
    const reg = capacity.agents_registered ?? 0;
    const withData = capacity.agents_with_data ?? 0;
    return {
      value: reg > 0 ? `${withData}/${reg}` : null,
      status: reg > 0 ? 'ok' : 'unknown',
      source: ':8084 /capacity',
    };
  }
  if (has('smoke') || has('probe')) {
    const smoke = dev.smoke as Record<string, any> | undefined;
    if (smoke && !('error' in smoke) && smoke.total) {
      return {
        value: `${smoke.passed}/${smoke.total}`,
        status: smoke.failed > 0 ? 'degraded' : 'ok',
        source: ':8084 /smoke/last',
      };
    }
  }
  if (has('verdict') || has('system')) {
    if (verdict && !('error' in verdict)) {
      return {
        value: verdict.verdict ?? null,
        status: verdict.verdict === 'green' ? 'ok' : 'degraded',
        source: ':8084 /verdict',
      };
    }
  }
  if (has('battery') || has('record')) {
    const repo = snap.repo as Record<string, any>;
    const b = repo.battery as Record<string, any> | undefined;
    if (b && !b.error) {
      return {
        value: `${b.total_files} files · ${(b.total_bytes / 1e6).toFixed(1)}MB`,
        status: 'ok',
        source: '.agents/training',
      };
    }
  }
  if (has('pending') || has('approval')) {
    if (verdict && !('error' in verdict)) {
      return {
        value: verdict.pending_approvals ?? 0,
        status: (verdict.pending_approvals ?? 0) > 0 ? 'degraded' : 'ok',
        source: ':8084 /verdict',
      };
    }
  }
  if (has('dataset') || has('example')) {
    const ds = dev.dataset as Record<string, any> | undefined;
    if (ds && !('error' in ds)) {
      const ex = ds.examples ?? ds.dataset_examples ?? ds.len ?? null;
      return {
        value: ex,
        status: typeof ex === 'number' && ex > 0 ? 'ok' : 'unknown',
        source: ':8084 /dataset',
      };
    }
  }

  return { value: null, status: 'unknown', source: 'sin señal mapeada' };
}

// ─── Ranking de oportunidades ─────────────────────────────────────────

function rankOpportunities(opps: PortfolioOpportunity[]): RankedOpportunity[] {
  const now = Date.now();
  return opps
    .map((o) => {
      const axes = o.axes ?? {};
      const score = o.score ?? Object.values(axes).reduce((a, b) => a + (b ?? 0), 0);
      const nextReview = o.next_review_at ? Date.parse(o.next_review_at) : NaN;
      return {
        id: o.id ?? o.title ?? 'unknown',
        title: o.title ?? o.id ?? 'sin título',
        status: o.status ?? 'unknown',
        score,
        axes,
        recommended_option_id: o.recommended_option_id,
        human_approval_required: o.human_approval_required ?? true,
        next_review_at: o.next_review_at,
        overdue: Number.isFinite(nextReview) && nextReview < now,
      } satisfies RankedOpportunity;
    })
    .sort((a, b) => b.score - a.score);
}

// ─── Trigger candidates (decision_policy → hechos machine-checkables) ──

function detectTriggers(snap: NetworkSnapshot): StrategyAlignment['trigger_candidates'] {
  const out: StrategyAlignment['trigger_candidates'] = [];
  const dev = snap.swarm_dev as Record<string, any>;
  const verdict = dev.verdict as Record<string, any> | undefined;

  if (verdict && !('error' in verdict)) {
    if (verdict.verdict === 'red' || verdict.verdict === 'yellow') {
      out.push({
        hint: 'A north_star_metric crosses its target or regresses / system health degrades',
        evidence: `verdict=${verdict.verdict} reasons=${(verdict.reasons ?? []).join('; ') || 'n/a'}`,
      });
    }
    if ((verdict.pending_approvals ?? 0) > 0) {
      out.push({
        hint: 'A decision requiring human_approval blocks an action',
        evidence: `pending_approvals=${verdict.pending_approvals}`,
      });
    }
  }

  const downCritical = snap.services.filter((s) => s.state === 'down' && !s.dormible);
  if (downCritical.length > 0) {
    out.push({
      hint: 'A north_star_metric crosses its target or regresses',
      evidence: `servicios críticos down: ${downCritical.map((s) => s.service).join(', ')}`,
    });
  }

  const repo = snap.repo as Record<string, any>;
  const b = repo.battery as Record<string, any> | undefined;
  if (b && !b.error && b.newest_mtime) {
    const ageH = (Date.now() - Date.parse(String(b.newest_mtime))) / 3_600_000;
    if (ageH > 72) {
      out.push({
        hint: 'A north_star_metric crosses its target or regresses',
        evidence: `battery sin writes en ${Math.round(ageH)}h — aprendizaje estancado`,
      });
    }
  }

  return out;
}

// ─── Replan proposals (portfolio vivo) ─────────────────────────────────
// El portfolio.json es la estrategia declarada; esto la convierte en
// estrategia VIVA: cada sweep propone re-planificaciones concretas
// cuando un trigger se cumple o una oportunidad vence su revisión.
// Las propuestas las decide un humano (o el evolution ledger) — el
// Compass nunca re-planifica solo.

function buildReplanProposals(
  opportunities: RankedOpportunity[],
  triggers: StrategyAlignment['trigger_candidates']
): ReplanProposal[] {
  const out: ReplanProposal[] = [];

  for (const t of triggers.slice(0, 3)) {
    out.push({
      id: `trigger-${out.length}`,
      type: 'replan_trigger',
      title: `Replan trigger activo: ${t.hint.slice(0, 80)}`,
      evidence: t.evidence,
      suggested_action:
        'Revisar decision_policy.replan_triggers del portfolio y decidir si corresponde re-priorizar oportunidades o metrics.',
    });
  }

  for (const o of opportunities) {
    if (out.length >= 6) break;
    if (!o.overdue) continue;
    if (o.status === 'done' || o.status === 'rejected' || o.status === 'archived') continue;
    if (o.score < 40) continue; // vencida pero de bajo valor — no molestar
    out.push({
      id: `opp-${o.id}`,
      type: 'opportunity_review',
      title: `Revisar oportunidad vencida: ${o.title}`,
      evidence: `score=${o.score} status=${o.status} next_review_at=${o.next_review_at ?? 'n/a'}`,
      suggested_action:
        'Decidir: renovar next_review_at, subir prioridad, o cerrar la oportunidad en portfolio.json.',
    });
  }

  return out;
}

// ─── API pública ───────────────────────────────────────────────────────

export function buildStrategyAlignment(snap: NetworkSnapshot): StrategyAlignment | null {
  const p = loadPortfolio();
  if (!p) return null;

  const metrics: NorthStarMetricState[] = (p.north_star_metrics ?? []).map((m) => ({
    id: m.id,
    objective: m.objective ?? String(m.target ?? ''),
    target: String(m.target ?? ''),
    portfolio_current: String(m.current ?? m.status ?? ''),
    measured: measureMetric(m, snap),
  }));

  const opportunities = rankOpportunities(p.opportunities ?? []);
  const triggers = detectTriggers(snap);

  return {
    portfolio_updated_at: p.updated_at ?? 'unknown',
    objectives: p.objectives ?? {},
    metrics,
    opportunities_ranked: opportunities,
    trigger_candidates: triggers,
    replan_proposals: buildReplanProposals(opportunities, triggers),
  };
}
