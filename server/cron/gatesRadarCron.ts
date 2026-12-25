/**
 * Gates Radar Cron — corre los gates de verdad que hoy son manuales.
 *
 * Antes: claims:verify, legal:check, keep:honest, docs:verify y
 * hmac:coverage solo corrían cuando un humano/agente se acordaba.
 * Ahora corren cada 30 min dentro del API y persisten
 * .local-runtime/gates-radar-latest.json — el Chat Hub y session:next
 * lo leen sin re-ejecutar nada.
 *
 * Un gate "degrada" cuando aparece un FAIL nuevo o sube un contador
 * respecto de la corrida anterior → queda en `alerts` del artefacto.
 * Nunca rompe el API: cada gate tiene timeout y errores se registran.
 */

import nodeCron from 'node-cron';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { logger } from '../services/logger.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT_PATH = join(ROOT, '.local-runtime', 'gates-radar-latest.json');
const SCAN_PATH = join(ROOT, '.local-runtime', 'automation-radar.json');
const SCAN_INTERVAL_MS = 20 * 3600 * 1000; // scan de automatización ~1x/día
const GATE_TIMEOUT_MS = 180_000;

interface GateResult {
  status: 'pass' | 'warn' | 'fail' | 'error';
  exit_code: number | null;
  duration_ms: number;
  summary: string;
  detail?: unknown;
}

interface GateDef {
  name: string;
  args: string[];
  /** Extrae veredicto + resumen del stdout JSON. null = usar exit code. */
  parse?: (json: any) => { status: GateResult['status']; summary: string; detail?: unknown };
}

const GATES: GateDef[] = [
  {
    name: 'claims',
    args: ['scripts/claims/verify-claims.mjs', '--json'],
    parse: (j) => ({
      status:
        (j.counts?.FAIL ?? 0) > 0
          ? 'fail'
          : (j.counts?.WARN ?? 0) > 0 || (j.counts?.STALE ?? 0) > 0
            ? 'warn'
            : 'pass',
      summary: `PASS ${j.counts?.PASS ?? 0} WARN ${j.counts?.WARN ?? 0} FAIL ${j.counts?.FAIL ?? 0} SKIP ${j.counts?.SKIP ?? 0} STALE ${j.counts?.STALE ?? 0}`,
      detail: {
        fails: j.results?.filter((r: any) => r.verdict === 'FAIL').map((r: any) => r.id) ?? [],
      },
    }),
  },
  {
    name: 'legal',
    args: ['scripts/legal/legal-check.mjs', '--json'],
    parse: (j) => {
      const pending = (j.rows ?? []).filter(
        (r: any) => r.verdict === 'pending' || r.verdict === 'missing'
      ).length;
      return {
        status: pending > 0 ? 'warn' : 'pass', // legal es warn-only hasta decisión humana
        summary: `pending/missing: ${pending} · ${JSON.stringify(j.counts ?? {})}`,
        detail: { global_pending: j.global_pending ?? [] },
      };
    },
  },
  {
    name: 'keep-honest',
    args: ['scripts/keep-honest/keep-honest.mjs', '--json'],
    parse: (j) => ({
      status: (j.bad?.length ?? j.summary?.bad ?? 0) > 0 ? 'fail' : 'pass',
      summary: `bad: ${j.bad?.length ?? j.summary?.bad ?? 0}`,
      detail: j.summary ?? undefined,
    }),
  },
  {
    name: 'docs-verify',
    args: ['scripts/docs/verify-docs.mjs'],
    // Sin --json: exit 0 = pass, 1 = fail, 2 = error.
  },
  {
    name: 'hmac-coverage',
    args: ['scripts/security/hmac-coverage.mjs', '--json'],
    parse: (j) => {
      const senders = j.senders ?? j.matrix?.senders ?? [];
      const legacy = senders.filter((s: any) => s.status === 'legacy').length;
      const signed = senders.filter((s: any) => String(s.status).startsWith('signed')).length;
      return {
        status: legacy > 0 ? 'warn' : 'pass', // migración en curso: warn, no fail
        summary: `signed ${signed} · legacy ${legacy} · total ${senders.length}`,
        detail: {
          legacy_files: senders.filter((s: any) => s.status === 'legacy').map((s: any) => s.file),
        },
      };
    },
  },
];

function runGate(gate: GateDef): Promise<GateResult> {
  return new Promise((resolveGate) => {
    const started = Date.now();
    execFile(
      process.execPath,
      gate.args,
      { cwd: ROOT, timeout: GATE_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024, windowsHide: true },
      (err, stdout, stderr) => {
        const duration_ms = Date.now() - started;
        const exit_code = typeof err?.code === 'number' ? err.code : err ? null : 0;
        let parsed: any = null;
        try {
          parsed = JSON.parse(stdout);
        } catch {
          /* salida no-JSON */
        }
        if (gate.parse && parsed) {
          const p = gate.parse(parsed);
          resolveGate({
            status: p.status,
            exit_code,
            duration_ms,
            summary: p.summary,
            detail: p.detail,
          });
          return;
        }
        const status: GateResult['status'] =
          exit_code === 0 ? 'pass' : exit_code === null ? 'error' : 'fail';
        const tail = (stderr || stdout || '')
          .trim()
          .split('\n')
          .slice(-3)
          .join(' | ')
          .slice(0, 300);
        resolveGate({ status, exit_code, duration_ms, summary: tail || `exit ${exit_code}` });
      }
    );
  });
}

function readPrev(): any {
  try {
    return existsSync(OUT_PATH) ? JSON.parse(readFileSync(OUT_PATH, 'utf8')) : null;
  } catch {
    return null;
  }
}

async function runRadar(): Promise<void> {
  const started = Date.now();
  logger.info('[GatesRadar] corrida iniciada');
  const gates: Record<string, GateResult> = {};
  // Secuencial: el host ya está cargado, paralelizar los 5 gates saturaría CPU.
  for (const gate of GATES) {
    try {
      gates[gate.name] = await runGate(gate);
    } catch (e) {
      gates[gate.name] = {
        status: 'error',
        exit_code: null,
        duration_ms: Date.now() - started,
        summary: String(e instanceof Error ? e.message : e).slice(0, 300),
      };
    }
    const gateResult = gates[gate.name];
    if (gateResult) {
      logger.info(`[GatesRadar] ${gate.name}: ${gateResult.status} — ${gateResult.summary}`);
    }
  }

  // Deltas vs corrida anterior: un gate que empeora es alerta.
  const prev = readPrev();
  const alerts: string[] = [];
  for (const [name, g] of Object.entries(gates)) {
    const prevStatus = prev?.gates?.[name]?.status;
    const rank = { pass: 0, warn: 1, fail: 2, error: 3 } as const;
    if (prevStatus && rank[g.status] > rank[prevStatus as keyof typeof rank]) {
      alerts.push(`${name}: ${prevStatus} → ${g.status} (${g.summary})`);
    }
  }

  const artifact = {
    generated_at: new Date().toISOString(),
    duration_ms: Date.now() - started,
    gates,
    alerts,
    degraded: Object.entries(gates)
      .filter(([, g]) => g.status === 'fail' || g.status === 'error')
      .map(([name]) => name),
  };
  try {
    mkdirSync(dirname(OUT_PATH), { recursive: true });
    writeFileSync(OUT_PATH, JSON.stringify(artifact, null, 2));
  } catch (e) {
    logger.warn('[GatesRadar] no se pudo persistir artefacto', { error: String(e) });
  }
  if (alerts.length) {
    logger.warn('[GatesRadar] gates degradados', { alerts });
  } else {
    logger.info('[GatesRadar] corrida OK', { gates: Object.keys(gates).length });
  }

  // Radar de automatización: ~1x/día descubre gates manuales, scripts
  // huérfanos y artefactos stale (scripts/setup/automation-scan.mjs).
  try {
    const scanAge = existsSync(SCAN_PATH) ? Date.now() - statSync(SCAN_PATH).mtimeMs : Infinity;
    if (scanAge > SCAN_INTERVAL_MS) {
      execFile(
        process.execPath,
        ['scripts/setup/automation-scan.mjs'],
        {
          cwd: ROOT,
          timeout: 120_000,
          windowsHide: true,
        },
        (err) => {
          if (err) logger.warn('[GatesRadar] automation-scan falló', { error: String(err) });
          else logger.info('[GatesRadar] automation-scan actualizado');
        }
      );
    }
  } catch {
    /* noop */
  }
}

/**
 * Cada 30 min. Primera corrida a los ~3 min del boot para no competir
 * con el arranque del stack (host con CPU justa).
 */
export function startGatesRadarCron(): () => void {
  const cronJob = nodeCron.schedule('*/30 * * * *', () => {
    runRadar().catch((e) => logger.error('[GatesRadar] error inesperado', { error: String(e) }));
  });
  const bootTimer = setTimeout(
    () => {
      runRadar().catch((e) => logger.error('[GatesRadar] error inicial', { error: String(e) }));
    },
    3 * 60 * 1000
  );
  logger.info('[GatesRadar] Cron iniciado — gates cada 30min, primera corrida en 3min');
  return () => {
    cronJob.stop();
    clearTimeout(bootTimer);
  };
}
