/**
 * ByeBut Bench — monitores de uptime (F2+).
 *
 * Un monitor registra un target http_endpoint y lo re-probea con la
 * suite "probe" (http_probe_v1) cada `interval_minutes`. Los resultados
 * quedan como runs normales (con monitor_id) en .agents/data/bench_runs/
 * y el histórico de uptime se deriva de ellos.
 *
 * Persistencia: .agents/data/bench_monitors/<monitor_id>.json
 * (BENCH_MONITORS_DIR override para tests).
 *
 * Scheduler: startBenchMonitorScheduler() corre un tick cada 60s dentro
 * del proceso Express. v1 single-instance — si el proceso se reinicia
 * los monitores persisten y retoman su schedule (next_due_at).
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import axios from 'axios';
import logger from './logger.js';
import {
  runProbeSuite,
  writeBenchRun,
  assertPublicTargetUrl,
  BenchTargetError,
} from './benchRunner.js';
import type { BenchHttpEndpointTarget } from './benchRunner.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const MONITORS_DIR = process.env.BENCH_MONITORS_DIR
  ? resolve(process.env.BENCH_MONITORS_DIR)
  : join(ROOT, '.agents', 'data', 'bench_monitors');

export const MIN_INTERVAL_MINUTES = 15;
export const MAX_MONITORS_PER_ORG = 20;
const TICK_MS = 60_000;

export interface BenchMonitor {
  monitor_id: string;
  organization_id: string;
  label?: string;
  target: BenchHttpEndpointTarget;
  interval_minutes: number;
  enabled: boolean;
  created_at: string;
  next_due_at: string;
  last_run_id?: string;
  last_status?: 'completed' | 'failed';
  last_score?: number | null;
  /** Estado derivado del último check: up = completed, down = failed. */
  state?: 'up' | 'down' | 'unknown';
  consecutive_failures?: number;
  /** Webhook HTTPS público que recibe un POST en cada transición de estado. */
  alert_webhook_url?: string;
}

function monitorPath(id: string): string {
  const safe = id.replace(/[^a-zA-Z0-9_-]/g, '');
  return join(MONITORS_DIR, `${safe}.json`);
}

export async function writeMonitor(m: BenchMonitor): Promise<void> {
  mkdirSync(MONITORS_DIR, { recursive: true });
  writeFileSync(monitorPath(m.monitor_id), JSON.stringify(m, null, 2), 'utf8');
}

export async function getMonitor(id: string): Promise<BenchMonitor | null> {
  const p = monitorPath(id);
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, 'utf8')) as BenchMonitor;
  } catch {
    return null;
  }
}

export async function deleteMonitor(id: string): Promise<boolean> {
  const p = monitorPath(id);
  if (!existsSync(p)) return false;
  const { unlinkSync } = await import('node:fs');
  unlinkSync(p);
  return true;
}

export async function listMonitors(organizationId: string): Promise<BenchMonitor[]> {
  if (!existsSync(MONITORS_DIR)) return [];
  const out: BenchMonitor[] = [];
  for (const f of readdirSync(MONITORS_DIR).filter((f) => f.endsWith('.json'))) {
    try {
      const m = JSON.parse(readFileSync(join(MONITORS_DIR, f), 'utf8')) as BenchMonitor;
      if (m.organization_id === organizationId) out.push(m);
    } catch {
      // corrupto — se saltea
    }
  }
  return out.sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export async function countOrgMonitors(organizationId: string): Promise<number> {
  return (await listMonitors(organizationId)).length;
}

/**
 * Ejecuta el probe de un monitor y registra el run. Actualiza
 * last_run_id/last_status/last_score y agenda el próximo due.
 */
export async function runMonitorOnce(m: BenchMonitor): Promise<void> {
  const run_id = randomUUID();
  const prevState = m.state ?? 'unknown';
  try {
    await assertPublicTargetUrl(m.target.base_url);
    const result = await runProbeSuite({ target: m.target, run_id });
    await writeBenchRun({
      ...result,
      organization_id: m.organization_id,
      status: 'completed',
      monitor_id: m.monitor_id,
      created_at: m.next_due_at,
    });
    m.last_run_id = run_id;
    m.last_status = 'completed';
    m.last_score = result.score;
    m.state = 'up';
    m.consecutive_failures = 0;
  } catch (e) {
    logger.warn('[BenchMonitor] probe failed', {
      monitor_id: m.monitor_id,
      error: e instanceof Error ? e.message : String(e),
    });
    await writeBenchRun({
      run_id,
      organization_id: m.organization_id,
      status: 'failed',
      suite: 'probe',
      target: {
        type: m.target.type,
        base_url: m.target.base_url,
        path: m.target.path,
        expected_status: m.target.expected_status,
        label: m.target.label,
      },
      monitor_id: m.monitor_id,
      error:
        e instanceof BenchTargetError
          ? `${e.code}: ${e.message}`
          : e instanceof Error
            ? e.message
            : String(e),
      created_at: m.next_due_at,
    }).catch(() => undefined);
    m.last_run_id = run_id;
    m.last_status = 'failed';
    m.last_score = null;
    m.state = 'down';
    m.consecutive_failures = (m.consecutive_failures ?? 0) + 1;
  }
  // Alerta por webhook solo en TRANSICIÓN de estado (up↔down) — no spamea
  // en cada check fallido. Fire-and-forget con timeout: una alerta caída
  // nunca rompe el monitoreo.
  if (m.alert_webhook_url && m.state && m.state !== prevState) {
    void sendMonitorAlert(m, prevState).catch((e) => {
      logger.warn('[BenchMonitor] alert webhook failed', {
        monitor_id: m.monitor_id,
        error: e instanceof Error ? e.message : String(e),
      });
    });
  }
  m.next_due_at = new Date(Date.now() + m.interval_minutes * 60_000).toISOString();
  await writeMonitor(m);
}

/**
 * POST del evento de transición al webhook del monitor. Re-valida la URL
 * con el SSRF guard en cada envío (DNS rebinding: la IP pudo cambiar
 * desde la creación del monitor).
 */
async function sendMonitorAlert(m: BenchMonitor, fromState: string): Promise<void> {
  const url = m.alert_webhook_url;
  if (!url) return;
  await assertPublicTargetUrl(url);
  await axios.post(
    url,
    {
      event: 'bench_monitor_state',
      monitor_id: m.monitor_id,
      label: m.label ?? null,
      target: {
        type: m.target.type,
        base_url: m.target.base_url,
        path: m.target.path ?? null,
        expected_status: m.target.expected_status ?? null,
      },
      from_state: fromState,
      to_state: m.state,
      consecutive_failures: m.consecutive_failures ?? 0,
      last_run_id: m.last_run_id ?? null,
      last_score: m.last_score ?? null,
      at: new Date().toISOString(),
    },
    { timeout: 10_000, headers: { 'content-type': 'application/json' } }
  );
  logger.info('[BenchMonitor] alert sent', {
    monitor_id: m.monitor_id,
    from: fromState,
    to: m.state,
  });
}

let schedulerStarted = false;

/** Tick cada 60s: ejecuta los monitores vencidos (enabled + next_due_at <= now). */
export function startBenchMonitorScheduler(): void {
  if (schedulerStarted) return;
  schedulerStarted = true;
  const timer = setInterval(() => {
    void (async () => {
      if (!existsSync(MONITORS_DIR)) return;
      const now = Date.now();
      for (const f of readdirSync(MONITORS_DIR).filter((f) => f.endsWith('.json'))) {
        try {
          const m = JSON.parse(readFileSync(join(MONITORS_DIR, f), 'utf8')) as BenchMonitor;
          if (!m.enabled || Date.parse(m.next_due_at) > now) continue;
          // Marcar como corriendo antes de ejecutar para no duplicar en
          // el próximo tick si el probe tarda más de 60s.
          m.next_due_at = new Date(now + m.interval_minutes * 60_000).toISOString();
          await writeMonitor(m);
          await runMonitorOnce(m);
        } catch (e) {
          logger.warn('[BenchMonitor] tick error', {
            file: f,
            error: e instanceof Error ? e.message : String(e),
          });
        }
      }
    })();
  }, TICK_MS);
  timer.unref?.();
  logger.info('[BenchMonitor] scheduler started (tick 60s)');
}
