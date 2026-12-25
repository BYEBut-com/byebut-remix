/**
 * Checks de la Escuadra — cada uno mide una "escuadra" distinta:
 * código ↔ contratos ↔ docs ↔ config ↔ schema.
 *
 * Tres familias:
 *  A) Estáticos: leen el último reporte en reports/ (cero spawn).
 *  B) Live: probes a :8084 (contracts, smoke) con x-sidecar-key.
 *  C) Repo: alineación docs↔disco y referencias de contratos↔filesystem.
 *
 * Regla de honestidad: fuente ausente o stale → status 'unknown',
 * nunca 'down'. 'unknown' no castiga el squareness global.
 */

import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from '../batteryStats.js';
import { resolveAutonomousSidecarUrl } from '../activeSidecar.js';
import type { CheckStatus, SquareCheck, SquareFinding } from './types.js';

const REPORTS_DIR = () => path.join(repoRoot(), 'reports');
const STALE_HOURS = 72;

// ─── Helpers de reportes ──────────────────────────────────────────────

interface LatestReport {
  /** Path relativo al repo root (evidence). */
  file: string;
  data: Record<string, unknown>;
  age_hours: number;
}

/**
 * Último reporte que matchee `re` dentro de reports/ (orden lexicográfico
 * = cronológico para nombres con fecha). Desenvuelve wrapper `{result}`.
 */
function latestReport(re: RegExp): LatestReport | null {
  try {
    const dir = REPORTS_DIR();
    if (!fs.existsSync(dir)) return null;
    const files = fs
      .readdirSync(dir)
      .filter((f) => re.test(f))
      .sort();
    if (!files.length) return null;
    const name = files[files.length - 1]!;
    const full = path.join(dir, name);
    const raw = JSON.parse(fs.readFileSync(full, 'utf8')) as Record<string, unknown>;
    const data =
      raw?.result && typeof raw.result === 'object' && !raw.summary
        ? (raw.result as Record<string, unknown>)
        : raw;
    const mtime = fs.statSync(full).mtimeMs;
    return {
      file: `reports/${name}`,
      data,
      age_hours: (Date.now() - mtime) / 3_600_000,
    };
  } catch {
    return null;
  }
}

function stalePenalty(ageHours: number | undefined): CheckStatus | null {
  if (ageHours !== undefined && ageHours > STALE_HOURS) return 'degraded';
  return null;
}

function finding(
  id: string,
  severity: SquareFinding['severity'],
  title: string,
  detail: string,
  evidence: string
): SquareFinding {
  return { id, severity, title, detail, evidence };
}

function mkCheck(
  id: string,
  label: string,
  weight: number,
  source: string,
  status: CheckStatus,
  score: number,
  findings: SquareFinding[],
  reportAgeHours?: number
): SquareCheck {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  // Consistencia score↔status: un check "ok" no puede tener score <70.
  // 'down' queda reservado a findings critical (regla de cada check).
  const normalized = status === 'ok' && clamped < 70 ? 'degraded' : status;
  return {
    id,
    label,
    weight,
    source,
    status: normalized,
    score: clamped,
    findings,
    report_age_hours:
      reportAgeHours !== undefined ? Math.round(reportAgeHours * 10) / 10 : undefined,
  };
}

function unknownCheck(id: string, label: string, weight: number, source: string): SquareCheck {
  return mkCheck(id, label, weight, source, 'unknown', 0, [
    finding(
      'source-missing',
      'info',
      'Fuente no disponible',
      'El reporte/probe no existe o no se pudo leer.',
      source
    ),
  ]);
}

// ─── A) Checks estáticos (reports/) ───────────────────────────────────

/** Métricas del wiring-contract que no pueden subir vs baseline. */
const CONTRACT_RATCHET_KEYS = [
  'rust_orphans_total',
  'rust_dead_items_real',
  'express_routes_uncalled_by_frontend',
  'env_vars_missing',
  'dead_file_candidates',
] as const;

function checkWiringContract(): SquareCheck {
  const id = 'wiring_contract';
  const label = 'Wiring contract (ratchet de deuda)';
  const weight = 1.5;
  const contract = latestReport(/^wiring-contract-latest\.json$/);
  if (!contract) return unknownCheck(id, label, weight, 'reports/wiring-contract-latest.json');

  const metrics = (contract.data.metrics ?? {}) as Record<string, number>;
  const baselinePath = path.join(repoRoot(), 'scripts', 'wiring-contract', 'baseline.json');
  let baseline: Record<string, number> = {};
  try {
    baseline =
      (JSON.parse(fs.readFileSync(baselinePath, 'utf8')) as { metrics?: Record<string, number> })
        .metrics ?? {};
  } catch {
    /* sin baseline → solo reporte absoluto */
  }

  const findings: SquareFinding[] = [];
  let penalty = 0;
  let critical = false;

  // Regla absoluta del gate: frontend→backend faltante nunca puede ser >0.
  const missingBackend = metrics.frontend_calls_missing_backend ?? 0;
  if (missingBackend > 0) {
    critical = true;
    penalty += 50;
    findings.push(
      finding(
        'missing-backend',
        'critical',
        `${missingBackend} llamadas frontend sin backend`,
        'frontend_calls_missing_backend > 0 — regla absoluta del wiring gate.',
        'reports/wiring-contract-latest.json'
      )
    );
  }

  for (const key of CONTRACT_RATCHET_KEYS) {
    const cur = metrics[key];
    const base = baseline[key];
    if (cur === undefined) continue;
    if (base !== undefined && cur > base) {
      const excess = cur - base;
      penalty += Math.min(30, excess * 2);
      findings.push(
        finding(
          `ratchet-${key}`,
          'warning',
          `${key}: ${cur} (baseline ${base}, +${excess})`,
          'La deuda de wiring aumentó respecto al baseline — el gate fallaría.',
          'scripts/wiring-contract/baseline.json'
        )
      );
    } else if (base === undefined && cur > 0) {
      findings.push(
        finding(
          `metric-${key}`,
          'info',
          `${key}: ${cur} (sin baseline)`,
          'Métrica reportada sin baseline para comparar.',
          'reports/wiring-contract-latest.json'
        )
      );
    }
  }

  const score = Math.max(0, 100 - penalty);
  const stale = stalePenalty(contract.age_hours);
  const status: CheckStatus = critical
    ? 'down'
    : findings.some((f) => f.severity === 'warning')
      ? 'degraded'
      : (stale ?? 'ok');
  return mkCheck(id, label, weight, contract.file, status, score, findings, contract.age_hours);
}

function checkWiringAudit(): SquareCheck {
  const id = 'wiring_audit';
  const label = 'Wiring audit (conexiones reales)';
  const weight = 1.5;
  const report = latestReport(/^wiring-audit-\d{4}-\d{2}-\d{2}\.json$/);
  if (!report) return unknownCheck(id, label, weight, 'reports/wiring-audit-*.json');

  const s = (report.data.summary ?? {}) as Record<string, number>;
  const findings: SquareFinding[] = [];
  let penalty = 0;

  const missingBackend = s.frontend_calls_missing_backend ?? 0;
  if (missingBackend > 0) {
    penalty += 50;
    findings.push(
      finding(
        'missing-backend',
        'critical',
        `${missingBackend} endpoints frontend sin backend`,
        'Llamadas del frontend a rutas inexistentes.',
        report.file
      )
    );
  }
  const uncalled = s.express_routes_uncalled_by_frontend ?? 0;
  if (uncalled > 500) {
    penalty += Math.min(25, Math.round(uncalled / 100));
    findings.push(
      finding(
        'uncalled-routes',
        'warning',
        `${uncalled} rutas Express sin consumidor frontend`,
        'Posible superficie muerta o proxies internos.',
        report.file
      )
    );
  }
  const envMissing = s.env_vars_missing ?? 0;
  if (envMissing > 0) {
    penalty += Math.min(20, Math.round(envMissing / 20));
    findings.push(
      finding(
        'env-missing',
        'warning',
        `${envMissing} env vars referenciadas sin definir`,
        '',
        report.file
      )
    );
  }
  const rustOrphans = s.rust_orphan_items_total ?? 0;
  if (rustOrphans > 8000) {
    penalty += 10;
    findings.push(
      finding(
        'rust-orphans',
        'info',
        `${rustOrphans} items Rust huérfanos`,
        'Acumulado histórico — el ratchet está en wiring_contract.',
        report.file
      )
    );
  }

  const score = Math.max(0, 100 - penalty);
  const stale = stalePenalty(report.age_hours);
  const status: CheckStatus =
    missingBackend > 0
      ? 'down'
      : findings.some((f) => f.severity === 'warning')
        ? 'degraded'
        : (stale ?? 'ok');
  return mkCheck(id, label, weight, report.file, status, score, findings, report.age_hours);
}

function checkMockAudit(): SquareCheck {
  const id = 'mock_audit';
  const label = 'Mock audit (honestidad de producción)';
  const weight = 2.0;
  const report = latestReport(/^mock-audit-\d{4}-\d{2}-\d{2}\.json$/);
  if (!report) return unknownCheck(id, label, weight, 'reports/mock-audit-*.json');

  const s = (report.data.summary ?? {}) as Record<string, unknown>;
  const bySeverity = (s.by_severity ?? {}) as Record<string, number>;
  const critical = bySeverity.critical ?? 0;
  const high = bySeverity.high ?? 0;
  const medium = bySeverity.medium ?? 0;
  const info = bySeverity.info ?? 0;

  const findings: SquareFinding[] = [];
  if (critical > 0) {
    findings.push(
      finding(
        'critical-mocks',
        'critical',
        `${critical} mocks en paths críticos`,
        'Math.random/placeholders en auth, billing, wallet, secrets.',
        report.file
      )
    );
  }
  if (high > 0) {
    findings.push(
      finding('high-mocks', 'warning', `${high} hallazgos high (Math.random)`, '', report.file)
    );
  }
  if (medium + info > 0) {
    findings.push(
      finding(
        'other-mocks',
        'info',
        `${medium + info} hallazgos medium/info`,
        'Placeholders y flags simulated en producción.',
        report.file
      )
    );
  }

  // Score: critical arrastra a 0-40; el resto penaliza con cap (los
  // totales son acumulados históricos — saturar a 0 escondería la
  // distancia real al baseline limpio).
  const score =
    critical > 0
      ? Math.max(0, 40 - critical * 10)
      : Math.max(0, 100 - Math.min(85, high * 1.5 + medium * 0.4 + info * 0.15));
  const stale = stalePenalty(report.age_hours);
  const status: CheckStatus = critical > 0 ? 'down' : high > 20 || stale ? 'degraded' : 'ok';
  return mkCheck(id, label, weight, report.file, status, score, findings, report.age_hours);
}

function checkDocFreshness(): SquareCheck {
  const id = 'doc_freshness';
  const label = 'Doc freshness (docs vs. realidad)';
  const weight = 1.0;
  const report = latestReport(/^doc-freshness-.*\.json$/);
  if (!report) return unknownCheck(id, label, weight, 'reports/doc-freshness-*.json');

  const t = (report.data.totals ?? report.data.summary ?? {}) as Record<string, number>;
  const staleDocs = t.docs_stale ?? 0;
  const brokenRefs = t.docs_broken_refs ?? 0;
  const missingDate = t.docs_missing_date ?? 0;
  const audited = t.docs_audited ?? 0;

  const findings: SquareFinding[] = [];
  if (staleDocs > 0) {
    findings.push(
      finding(
        'stale-docs',
        'warning',
        `${staleDocs} docs stale (>30d sin revisión vs git)`,
        `de ${audited} auditados`,
        report.file
      )
    );
  }
  if (brokenRefs > 0) {
    findings.push(
      finding(
        'broken-refs',
        'warning',
        `${brokenRefs} referencias rotas en docs`,
        'Sidecars/puertos mencionados que no existen en disco.',
        report.file
      )
    );
  }
  if (missingDate > 0) {
    findings.push(
      finding('missing-date', 'info', `${missingDate} docs sin fecha de revisión`, '', report.file)
    );
  }

  const penalty = Math.min(60, staleDocs * 8 + brokenRefs * 4 + missingDate * 0.5);
  const score = Math.max(0, 100 - penalty);
  const stale = stalePenalty(report.age_hours);
  const status: CheckStatus =
    brokenRefs > 30 ? 'degraded' : staleDocs > 10 ? 'degraded' : (stale ?? 'ok');
  return mkCheck(id, label, weight, report.file, status, score, findings, report.age_hours);
}

function checkEnvmesh(): SquareCheck {
  const id = 'envmesh';
  const label = 'EnvMesh (config declarada vs. real)';
  const weight = 1.0;
  const report = latestReport(/^envmesh-.*\.json$/);
  if (!report) return unknownCheck(id, label, weight, 'reports/envmesh-*.json');

  const t = (report.data.totals ?? {}) as Record<string, number>;
  const missingRequired = t.missing_required ?? 0;
  const missingDeclared = t.missing_declared ?? 0;
  const undeclared = t.undeclared ?? 0;

  const findings: SquareFinding[] = [];
  if (missingRequired > 0) {
    findings.push(
      finding(
        'missing-required',
        'critical',
        `${missingRequired} env vars REQUIRED faltantes`,
        '',
        report.file
      )
    );
  }
  if (missingDeclared > 0) {
    findings.push(
      finding(
        'missing-declared',
        'warning',
        `${missingDeclared} vars declaradas sin definir`,
        'La mayoría suelen ser opcionales.',
        report.file
      )
    );
  }
  if (undeclared > 0) {
    findings.push(
      finding(
        'undeclared',
        'info',
        `${undeclared} vars en .env no declaradas en el schema`,
        '',
        report.file
      )
    );
  }

  // missing_declared son SIEMPRE vars opcionales (las required van a
  // missing_required) — que falten es esperable, no drift. Penalidad
  // reducida con tope bajo; el finding warning se mantiene para visibilidad.
  const score = Math.max(
    0,
    100 - missingRequired * 30 - Math.min(10, missingDeclared * 0.05) - undeclared * 0.5
  );
  const stale = stalePenalty(report.age_hours);
  const status: CheckStatus =
    missingRequired > 0 ? 'down' : missingDeclared > 100 || stale ? 'degraded' : 'ok';
  return mkCheck(id, label, weight, report.file, status, score, findings, report.age_hours);
}

function checkGroundTruth(): SquareCheck {
  const id = 'ground_truth';
  const label = 'Ground truth (valuación verificada)';
  const weight = 0.5;
  const file = path.join(REPORTS_DIR(), 'VALUATION_LATEST.json');
  if (!fs.existsSync(file)) return unknownCheck(id, label, weight, 'reports/VALUATION_LATEST.json');

  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8')) as {
      measured_at?: string;
      metrics?: { status?: string }[];
    };
    const metrics = data.metrics ?? [];
    const verified = metrics.filter((m) => m.status === 'verified').length;
    const claimed = metrics.filter((m) => m.status === 'claimed').length;
    const dead = metrics.filter((m) => m.status === 'dead' || m.status === 'simulated').length;
    const total = metrics.length || 1;
    const ratio = verified / total;

    const findings: SquareFinding[] = [];
    if (claimed > 0) {
      findings.push(
        finding(
          'claimed-metrics',
          'info',
          `${claimed} métricas claimed (fuera de la valuación)`,
          'Declaradas pero no verificadas — honestas pero no computan.',
          'reports/VALUATION_LATEST.json'
        )
      );
    }
    if (dead > 0) {
      findings.push(
        finding(
          'dead-metrics',
          'warning',
          `${dead} métricas dead/simulated`,
          '',
          'reports/VALUATION_LATEST.json'
        )
      );
    }

    const ageH = data.measured_at
      ? (Date.now() - Date.parse(data.measured_at)) / 3_600_000
      : undefined;
    const score = Math.round(ratio * 100);
    const stale = stalePenalty(ageH);
    const status: CheckStatus =
      dead > 5 ? 'degraded' : (stale ?? (ratio < 0.5 ? 'degraded' : 'ok'));
    return mkCheck(
      id,
      label,
      weight,
      'reports/VALUATION_LATEST.json',
      status,
      score,
      findings,
      ageH
    );
  } catch {
    return unknownCheck(id, label, weight, 'reports/VALUATION_LATEST.json');
  }
}

// ─── B) Probes en vivo (:8084) ────────────────────────────────────────

const SIDECAR_KEY = process.env.SIDECAR_API_KEY?.trim() || undefined;
// Blue-green: resolver por llamada — el slot activo puede ser :9084.
const AUTONOMOUS_URL = () => resolveAutonomousSidecarUrl();

async function probeJson(
  url: string,
  timeoutMs = 8000
): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        ...(SIDECAR_KEY ? { 'x-sidecar-key': SIDECAR_KEY } : {}),
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    return { ok: true, data: await res.json() };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

async function checkAgentContracts(): Promise<SquareCheck> {
  const id = 'agent_contracts';
  const label = 'Agent contracts (:8084)';
  const weight = 1.5;
  const source = ':8084 /api/v1/subagents/contracts';
  const started = Date.now();

  const res = await probeJson(`${AUTONOMOUS_URL()}/api/v1/subagents/contracts`, 8000);
  if (!res.ok || !res.data || typeof res.data !== 'object') {
    return {
      ...unknownCheck(id, label, weight, source),
      findings: [
        finding(
          'probe-failed',
          'info',
          'Sidecar :8084 no responde',
          res.error ?? 'sin datos',
          source
        ),
      ],
      duration_ms: Date.now() - started,
    };
  }

  const data = res.data as {
    count?: number;
    contracts?: {
      agent?: string;
      write_scope?: string;
      stats?: { success_rate?: number; executions?: number } | null;
    }[];
  };
  const contracts = data.contracts ?? [];

  const findings: SquareFinding[] = [];
  let penalty = 0;
  let lowSuccess = 0;
  let neverRan = 0;

  for (const c of contracts) {
    const stats = c.stats;
    if (!stats || stats.executions === 0 || stats.executions === undefined) {
      neverRan++;
      continue;
    }
    const sr = stats.success_rate;
    if (typeof sr === 'number' && sr < 0.5) {
      lowSuccess++;
      findings.push(
        finding(
          `low-success-${c.agent}`,
          'warning',
          `${c.agent}: success_rate ${(sr * 100).toFixed(0)}%`,
          `${stats.executions} ejecuciones registradas.`,
          source
        )
      );
    }
  }
  if (neverRan > contracts.length * 0.5 && contracts.length > 0) {
    findings.push(
      finding(
        'never-ran',
        'info',
        `${neverRan}/${contracts.length} agentes sin ejecuciones`,
        'Contratos declarados que el swarm nunca ejercitó.',
        source
      )
    );
  }

  penalty = Math.min(60, lowSuccess * 15);
  const score = Math.max(0, 100 - penalty);
  const status: CheckStatus = lowSuccess > 0 ? 'degraded' : 'ok';
  const check = mkCheck(id, label, weight, source, status, score, findings);
  check.duration_ms = Date.now() - started;
  return check;
}

async function checkSmoke(): Promise<SquareCheck> {
  const id = 'smoke';
  const label = 'Smoke probes (:8084)';
  const weight = 1.0;
  const source = ':8084 /api/v1/subagents/smoke/last';
  const started = Date.now();

  const res = await probeJson(`${AUTONOMOUS_URL()}/api/v1/subagents/smoke/last`, 8000);
  if (!res.ok || !res.data || typeof res.data !== 'object') {
    return {
      ...unknownCheck(id, label, weight, source),
      findings: [
        finding(
          'probe-failed',
          'info',
          'Smoke report no disponible',
          res.error ?? 'sin datos',
          source
        ),
      ],
      duration_ms: Date.now() - started,
    };
  }

  const data = res.data as {
    failed?: number;
    passed?: number;
    total?: number;
    timestamp?: string;
    results?: { agent?: string; ok?: boolean; error?: string | null }[];
  };
  const failed = data.failed ?? 0;
  const passed = data.passed ?? 0;
  const total = data.total ?? failed + passed;

  const findings: SquareFinding[] = [];
  for (const r of (data.results ?? []).filter((x) => x.ok === false).slice(0, 10)) {
    findings.push(
      finding(`smoke-${r.agent}`, 'warning', `${r.agent} falló smoke`, r.error ?? '', source)
    );
  }

  const ageH = data.timestamp ? (Date.now() - Date.parse(data.timestamp)) / 3_600_000 : undefined;
  const score = total > 0 ? Math.round((passed / total) * 100) : 0;
  const stale = stalePenalty(ageH);
  // 'down' solo si falla una fracción grande; pocas sondas rotas = degraded.
  const failRatio = total > 0 ? failed / total : 0;
  const status: CheckStatus = failRatio > 0.3 ? 'down' : failed > 0 ? 'degraded' : (stale ?? 'ok');
  const check = mkCheck(id, label, weight, source, status, score, findings, ageH);
  check.duration_ms = Date.now() - started;
  return check;
}

// ─── C) Checks de repo (alineación docs↔disco) ────────────────────────

/** Rutas /dashboard/* declaradas en AGENTS.md vs. dirs reales en app/dashboard. */
function checkDocRoutes(): SquareCheck {
  const id = 'doc_routes_alignment';
  const label = 'Rutas documentadas vs. disco';
  const weight = 0.5;
  const source = 'AGENTS.md ↔ landing-next/src/app/dashboard/';

  try {
    const agents = fs.readFileSync(path.join(repoRoot(), 'AGENTS.md'), 'utf8');
    const docRoutes = new Set<string>(
      [...agents.matchAll(/`(\/dashboard\/[a-z0-9-]*)`/g)]
        .map((m) => m[1])
        .filter((r): r is string => typeof r === 'string')
    );
    docRoutes.add('/dashboard');

    // Rutas documentadas como movidas a /admin/internal/* (líneas que
    // mencionan el destino) no son rutas vivas — no deben contar como
    // missing aunque ya no existan en app/dashboard.
    const movedRoutes: string[] = [];
    for (const line of agents.split('\n')) {
      if (!line.includes('/admin/internal')) continue;
      for (const m of line.matchAll(/`(\/dashboard\/[a-z0-9-]*)`/g)) {
        const r = m[1];
        if (r && docRoutes.delete(r)) movedRoutes.push(r);
      }
    }

    const dashDir = path.join(repoRoot(), 'landing-next', 'src', 'app', 'dashboard');
    const diskRoutes = new Set<string>();
    if (fs.existsSync(dashDir)) {
      for (const e of fs.readdirSync(dashDir, { withFileTypes: true })) {
        if (e.isDirectory()) diskRoutes.add(`/dashboard/${e.name}`);
      }
    }
    diskRoutes.add('/dashboard');

    const findings: SquareFinding[] = [];
    for (const r of docRoutes) {
      if (!diskRoutes.has(r)) {
        findings.push(
          finding(
            `doc-route-missing-${r}`,
            'warning',
            `AGENTS.md lista ${r} pero no existe en disco`,
            '',
            source
          )
        );
      }
    }
    for (const r of diskRoutes) {
      if (!docRoutes.has(r)) {
        findings.push(
          finding(
            `disk-route-undoc-${r}`,
            'info',
            `${r} existe pero no está en AGENTS.md`,
            '',
            source
          )
        );
      }
    }

    const missing = findings.filter((f) => f.severity === 'warning').length;
    const score = Math.max(
      0,
      100 - missing * 15 - findings.filter((f) => f.severity === 'info').length * 2
    );
    const status: CheckStatus = missing > 3 ? 'degraded' : missing > 0 ? 'degraded' : 'ok';
    const allFindings: SquareFinding[] = [...findings];
    if (movedRoutes.length > 0) {
      allFindings.push(
        finding(
          'doc-routes-moved',
          'info',
          `${movedRoutes.length} rutas documentadas como movidas a /admin/internal (viejas eliminadas): ${movedRoutes.join(', ')}`,
          '',
          source
        )
      );
    }
    return mkCheck(id, label, weight, source, status, score, allFindings);
  } catch {
    return unknownCheck(id, label, weight, source);
  }
}

/** Loop de distillation (harvest + gate + promoción a battery). */
function checkDistillLoop(): SquareCheck {
  const id = 'distill_loop';
  const label = 'Distillation loop (knowledge harvesting)';
  const weight = 1.0;
  const report = latestReport(/^distill-loop\.json$/);
  if (!report) return unknownCheck(id, label, weight, 'reports/distill-loop.json');

  const h = report.data.harvest as Record<string, unknown> | undefined;
  const g = report.data.gate as Record<string, unknown> | undefined;
  const p = report.data.promotion as Record<string, unknown> | undefined;
  const hlth = report.data.health as { status?: string; reason?: string } | undefined;

  const findings: SquareFinding[] = [];
  let penalty = 0;

  // Cobertura de dominios
  const coverage = h?.coverage_ratio as number | undefined;
  if (coverage !== undefined && coverage < 0.5) {
    findings.push(
      finding(
        'low-coverage',
        'warning',
        `Cobertura baja de dominios (${(coverage * 100).toFixed(0)}%)`,
        `Solo ${h?.domains_covered}/${h?.domains_total} dominios cosechados.`,
        report.file
      )
    );
    penalty += 15;
  }

  // Errores de promoción
  const promoErrors = p?.errors as number | undefined;
  if (promoErrors && promoErrors > 0) {
    findings.push(
      finding(
        'promo-errors',
        'warning',
        `${promoErrors} errores de promoción al backend`,
        (p?.error_details as string) || '',
        report.file
      )
    );
    penalty += promoErrors * 10;
  }

  // Latencia del gate (más de 10 min = warning)
  const latency = g?.latency_ms as number | undefined;
  if (latency && latency > 600_000) {
    findings.push(
      finding(
        'high-latency',
        'info',
        `Gate lento (${(latency / 1000 / 60).toFixed(1)} min)`,
        'Harvest → gate tardó más de 10 min.',
        report.file
      )
    );
    penalty += 5;
  }

  // Health status del loop
  const healthStatus = hlth?.status;
  const healthReason = hlth?.reason;
  if (healthStatus === 'degraded') {
    findings.push(
      finding(
        'loop-degraded',
        'warning',
        'Loop degradado',
        healthReason || 'estado degradado',
        report.file
      )
    );
    penalty += 20;
  } else if (healthStatus === 'stale') {
    findings.push(
      finding(
        'loop-stale',
        'warning',
        'Loop stale',
        healthReason || 'sin gate reciente',
        report.file
      )
    );
    penalty += 15;
  } else if (healthStatus === 'idle') {
    findings.push(
      finding('loop-idle', 'info', 'Loop idle', healthReason || 'sin datos', report.file)
    );
    penalty += 5;
  }

  const score = Math.max(0, 100 - penalty);
  const stale = stalePenalty(report.age_hours);
  const status: CheckStatus = healthStatus === 'degraded' ? 'degraded' : (stale ?? 'ok');
  return mkCheck(id, label, weight, report.file, status, score, findings, report.age_hours);
}

/** Referencias `references:` de agent_contracts.rs vs. filesystem. */
function checkContractReferences(): SquareCheck {
  const id = 'contract_references';
  const label = 'Referencias de contratos vs. disco';
  const weight = 0.5;
  const source = 'rust-autonomous-sidecar/src/agent_contracts.rs';

  try {
    const file = path.join(repoRoot(), 'rust-autonomous-sidecar', 'src', 'agent_contracts.rs');
    const src = fs.readFileSync(file, 'utf8');

    // Resolver constantes `const X: &str = "path"` y strings inline en
    // los arrays `references: &[...]`.
    const consts = new Map<string, string>();
    for (const m of src.matchAll(/const\s+(\w+):\s*&str\s*=\s*"([^"]+)"/g)) {
      if (m[1] && m[2]) consts.set(m[1], m[2]);
    }

    const refs = new Set<string>();
    for (const m of src.matchAll(/references:\s*&\[([^\]]*)\]/gs)) {
      if (!m[1]) continue;
      for (const tok of m[1].matchAll(/"([^"]+)"|(\w+)/g)) {
        const lit = tok[1];
        const ident = tok[2];
        if (lit && /\.(md|json|jsonl|ts|rs)$/.test(lit)) refs.add(lit);
        else if (ident && consts.has(ident)) refs.add(consts.get(ident)!);
      }
    }

    const findings: SquareFinding[] = [];
    let broken = 0;
    for (const ref of refs) {
      if (!fs.existsSync(path.join(repoRoot(), ref))) {
        broken++;
        findings.push(
          finding(
            `broken-ref-${ref}`,
            'warning',
            `Referencia muerta: ${ref}`,
            'Un contrato apunta a un doc/archivo que no existe.',
            source
          )
        );
      }
    }

    const score = Math.max(0, 100 - broken * 20);
    const status: CheckStatus = broken > 0 ? 'degraded' : 'ok';
    return mkCheck(id, label, weight, source, status, score, findings);
  } catch {
    return unknownCheck(id, label, weight, source);
  }
}

// ─── Registro y ejecución ─────────────────────────────────────────────

interface CheckRunner {
  id: string;
  label: string;
  weight: number;
  run: () => Promise<SquareCheck> | SquareCheck;
}

export const CHECKS: CheckRunner[] = [
  {
    id: 'wiring_contract',
    label: 'Wiring contract (ratchet de deuda)',
    weight: 1.5,
    run: () => checkWiringContract(),
  },
  {
    id: 'wiring_audit',
    label: 'Wiring audit (conexiones reales)',
    weight: 1.5,
    run: () => checkWiringAudit(),
  },
  {
    id: 'mock_audit',
    label: 'Mock audit (honestidad de producción)',
    weight: 2.0,
    run: () => checkMockAudit(),
  },
  {
    id: 'doc_freshness',
    label: 'Doc freshness (docs vs. realidad)',
    weight: 1.0,
    run: () => checkDocFreshness(),
  },
  {
    id: 'envmesh',
    label: 'EnvMesh (config declarada vs. real)',
    weight: 1.0,
    run: () => checkEnvmesh(),
  },
  {
    id: 'ground_truth',
    label: 'Ground truth (valuación verificada)',
    weight: 0.5,
    run: () => checkGroundTruth(),
  },
  {
    id: 'distill_loop',
    label: 'Distillation loop (knowledge harvesting)',
    weight: 1.0,
    run: () => checkDistillLoop(),
  },
  {
    id: 'agent_contracts',
    label: 'Agent contracts (:8084)',
    weight: 1.5,
    run: () => checkAgentContracts(),
  },
  { id: 'smoke', label: 'Smoke probes (:8084)', weight: 1.0, run: () => checkSmoke() },
  {
    id: 'doc_routes_alignment',
    label: 'Rutas documentadas vs. disco',
    weight: 0.5,
    run: () => checkDocRoutes(),
  },
  {
    id: 'contract_references',
    label: 'Referencias de contratos vs. disco',
    weight: 0.5,
    run: () => checkContractReferences(),
  },
];

export async function runAllChecks(): Promise<SquareCheck[]> {
  // Paralelo con tope — los live probes son los lentos (~8s timeout c/u).
  return Promise.all(CHECKS.map((c) => c.run()));
}

export function findCheck(id: string): CheckRunner | undefined {
  return CHECKS.find((c) => c.id === id);
}
