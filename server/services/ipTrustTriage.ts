/**
 * IP Trust — triage swarm (fan-out paralelo de lentes).
 *
 * Cada reporte dispara N análisis en PARALELO contra el sidecar
 * autónomo (:8084) — no un pipeline secuencial: todas las combinaciones
 * de lentes a la vez. Cada resultado se persiste como evento hasheado
 * en ip_report_events (evidencia) y un resumen en ip_reports.triage.
 *
 * Costos acotados (regla anti-abuso del usuario):
 *  - Auto-triage al intake: solo los 3 lentes baratos (doc_verify,
 *    web_search, compliance), con cap diario global via Redis.
 *  - Deep review (duo_facts, N agentes × rondas LLM): SOLO admin,
 *    nunca automático — un flood de reportes no puede quemar el swarm.
 *  - Sidecar caído → status 'triage_unavailable' honesto, el reporte
 *    queda received/under_review para revisión humana. Nunca 5xx al
 *    denunciante por culpa del swarm.
 */

import axios from 'axios';
import { supabaseAdmin } from './supabaseClient.js';
import { logger } from './logger.js';
import { appendEvent } from './ipTrust.js';
import { agentVcHeaders } from './agentVc.js';
import { cacheIncrement } from '../lib/redis.js';

const SIDECAR_URLS = Array.from(
  new Set(
    [process.env.RUST_AUTONOMOUS_SIDECAR_URL, 'http://127.0.0.1:8084', 'http://localhost:8084']
      .filter((u): u is string => Boolean(u && u.trim()))
      .map((u) => u!.trim().replace(/\/$/, ''))
  )
);

const EXECUTE_TIMEOUT_MS = 90_000;
const DAILY_CAP_KEY = 'byebut:iptrust:triage:daily';
const DEFAULT_DAILY_CAP = 10;

interface LensSpec {
  lens: string;
  task_type: string;
  parameters: Record<string, unknown>;
  required_capability?: string;
}

function buildClaimContext(report: Record<string, unknown>): string {
  return JSON.stringify({
    right_type: report.right_type,
    right_holder: report.right_holder,
    work_description: report.work_description,
    work_reference_url: report.work_reference_url,
    infringement_nature: report.infringement_nature,
    infringing_urls: report.infringing_urls,
    accused: report.accused,
  }).slice(0, 6000);
}

function lensSpecs(report: Record<string, unknown>): LensSpec[] {
  const claim = buildClaimContext(report);
  return [
    {
      lens: 'factcheck',
      task_type: 'doc_verify',
      required_capability: 'factcheck',
      parameters: {
        claims: [
          `Reporte PI ${report.id}: ${String(report.work_description).slice(0, 500)}`,
          `URLs denunciadas: ${JSON.stringify(report.infringing_urls).slice(0, 1000)}`,
        ],
        mode: 'fast',
        max_claims: 4,
      },
    },
    {
      lens: 'web_evidence',
      task_type: 'research_web',
      parameters: {
        query:
          `verify existence and first publication of: ${String(report.work_description).slice(0, 300)} ${String(report.work_reference_url ?? '')}`.slice(
            0,
            400
          ),
        context: claim,
      },
    },
    {
      lens: 'compliance',
      task_type: 'compliance',
      parameters: {
        goal: `Evaluar prima facie este reporte de infracción de PI bajo marco legal uruguayo/internacional (Ley 9.739, CMPI, DMCA-like notice&counter-notice). Claim: ${claim}`,
      },
    },
  ];
}

async function callSidecarExecute(
  spec: LensSpec,
  reportId: string
): Promise<{ lens: string; ok: boolean; status: number; data: unknown }> {
  const client = axios.create({
    timeout: EXECUTE_TIMEOUT_MS,
    headers: {
      ...(process.env.SIDECAR_API_KEY && { 'x-sidecar-key': process.env.SIDECAR_API_KEY }),
      ...agentVcHeaders(),
    },
  });

  let lastErr: unknown = null;
  for (const base of SIDECAR_URLS) {
    try {
      const res = await client.post(`${base}/api/v1/autonomous/execute`, {
        task_id: `iptrust-${spec.lens}-${reportId}-${Date.now()}`,
        task_type: spec.task_type,
        parameters: spec.parameters,
        required_capability: spec.required_capability,
        background: false,
      });
      return { lens: spec.lens, ok: res.status === 200, status: res.status, data: res.data };
    } catch (err) {
      lastErr = err;
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status && status < 500) {
        return { lens: spec.lens, ok: false, status, data: { error: 'rejected_by_sidecar' } };
      }
    }
  }
  return {
    lens: spec.lens,
    ok: false,
    status: 0,
    data: { error: lastErr instanceof Error ? lastErr.message : 'sidecar_unreachable' },
  };
}

async function callSidecarDuo(reportId: string, report: Record<string, unknown>) {
  const client = axios.create({
    timeout: 10 * 60 * 1000,
    headers: {
      ...(process.env.SIDECAR_API_KEY && { 'x-sidecar-key': process.env.SIDECAR_API_KEY }),
      ...agentVcHeaders(),
    },
  });
  for (const base of SIDECAR_URLS) {
    try {
      const res = await client.post(`${base}/api/v1/subagents/duo`, {
        task_id: `iptrust-duo-${reportId}-${Date.now()}`,
        task_type: 'duo_facts',
        parameters: {
          goal: `Debate de propiedad intelectual: ¿el reporte ${reportId} describe una infracción plausible? Proponer análisis del claim vs evidencia web/docs; verificar con fuentes reales. Claim: ${buildClaimContext(report)}`,
        },
        background: false,
      });
      return { ok: res.status === 200, status: res.status, data: res.data };
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status && status < 500) {
        return { ok: false, status, data: { error: 'duo_rejected' } };
      }
    }
  }
  return { ok: false, status: 0, data: { error: 'sidecar_unreachable' } };
}

export interface TriageResult {
  ran: boolean;
  reason?: string;
  lenses?: Array<{ lens: string; ok: boolean; status: number }>;
  duo?: { ok: boolean; final_verdict?: string };
}

/**
 * Auto-triage al intake: 3 lentes en paralelo + cap diario global.
 * Devuelve el resultado; el caller decide si lo espera o lo dispara
 * fire-and-forget.
 */
export async function runAutoTriage(report: Record<string, unknown>): Promise<TriageResult> {
  if (process.env.IP_TRUST_TRIAGE === 'off') {
    return { ran: false, reason: 'IP_TRUST_TRIAGE=off' };
  }
  const cap = Number(process.env.IP_TRUST_TRIAGE_DAILY_CAP ?? DEFAULT_DAILY_CAP);
  const used = await cacheIncrement(DAILY_CAP_KEY, 1, 86400).catch(() => cap + 1);
  if (used > cap) {
    return { ran: false, reason: 'daily_cap_reached' };
  }

  const reportId = String(report.id);
  await appendEvent({
    reportId,
    eventType: 'triage_started',
    actor: 'system',
    payload: { mode: 'auto', lenses: ['factcheck', 'web_evidence', 'compliance'] },
  });

  const specs = lensSpecs(report);
  const results = await Promise.allSettled(specs.map((spec) => callSidecarExecute(spec, reportId)));

  const lenses = results.map((r, i) => {
    const spec = specs[i]!;
    const value =
      r.status === 'fulfilled' ? r.value : { lens: spec.lens, ok: false, status: 0, data: {} };
    return { lens: spec.lens, ok: value.ok, status: value.status, task_type: spec.task_type };
  });

  for (const [i, r] of results.entries()) {
    const value = r.status === 'fulfilled' ? r.value : null;
    await appendEvent({
      reportId,
      eventType: 'triage_lens_result',
      actor: `swarm:${specs[i]!.lens}`,
      payload: {
        lens: specs[i]!.lens,
        task_type: specs[i]!.task_type,
        ok: value?.ok ?? false,
        status: value?.status ?? 0,
        // Resumen acotado — la evidencia completa vive en el sidecar/trace.
        result_excerpt: value ? JSON.stringify(value.data).slice(0, 2000) : 'lens_rejected',
      },
    });
  }

  const anyOk = lenses.some((l) => l.ok);
  await supabaseAdmin
    .from('ip_reports')
    .update({
      triage: { mode: 'auto', lenses, ran_at: new Date().toISOString() },
      status: anyOk ? 'triaged' : 'under_review',
      updated_at: new Date().toISOString(),
    })
    .eq('id', reportId);

  await appendEvent({
    reportId,
    eventType: 'triage_completed',
    actor: 'system',
    payload: {
      mode: 'auto',
      lenses_ok: lenses.filter((l) => l.ok).length,
      lenses_total: lenses.length,
    },
  });

  return { ran: true, lenses };
}

/**
 * Deep review admin: lentes + debate duo_facts (caro, solo manual).
 */
export async function runDeepTriage(report: Record<string, unknown>): Promise<TriageResult> {
  const base = await runAutoTriage(report);
  if (!base.ran) return base;

  const reportId = String(report.id);
  await appendEvent({
    reportId,
    eventType: 'duo_debate_started',
    actor: 'admin:deep_review',
    payload: { pair: 'facts-duo' },
  });

  const duo = await callSidecarDuo(reportId, report);
  const finalVerdict =
    duo.ok && typeof duo.data === 'object' && duo.data !== null
      ? ((duo.data as Record<string, unknown>).final_verdict as string | undefined)
      : undefined;

  await appendEvent({
    reportId,
    eventType: 'duo_debate_completed',
    actor: 'swarm:duo_facts',
    payload: {
      ok: duo.ok,
      status: duo.status,
      final_verdict: finalVerdict ?? null,
      trace_path:
        duo.ok && typeof duo.data === 'object' && duo.data !== null
          ? ((duo.data as Record<string, unknown>).trace_path as string | undefined)
          : null,
    },
  });

  await supabaseAdmin
    .from('ip_reports')
    .update({
      triage: {
        mode: 'auto',
        lenses: base.lenses,
        duo: { ok: duo.ok, final_verdict: finalVerdict ?? null },
      },
      updated_at: new Date().toISOString(),
    })
    .eq('id', reportId);

  return { ...base, duo: { ok: duo.ok, final_verdict: finalVerdict } };
}
