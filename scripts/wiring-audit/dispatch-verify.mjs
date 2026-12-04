#!/usr/bin/env node
/**
 * dispatch-verify.mjs — Delegación de la verificación del wiring audit al
 * swarm de rust-autonomous-sidecar (:8084), con persistencia.
 *
 * Por cada hallazgo del último audit (reports/wiring-audit-*.json):
 *   - endpoint faltante  → RepoInspectorAgent busca el path en server/,
 *                          landing-next/ y los crates rust (¿existe en algún lado?)
 *   - env var faltante    → RepoInspectorAgent busca el nombre en todo el repo
 *                          (¿se define en .env/k8s/helm/compose o se usa?)
 *
 * Persistencia: cada tarea se reintenta hasta MAX_ATTEMPTS veces con backoff
 * exponencial si falla, da timeout o devuelve resultado inconcluso.
 *
 * Uso:
 *   node scripts/wiring-audit/dispatch-verify.mjs [--audit <json>] [--only endpoints|env|all]
 *     [--concurrency 4] [--attempts 3]
 *
 * Sale: reports/wiring-verify-YYYY-MM-DD.json + .md
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SIDECAR = process.env.RUST_AUTONOMOUS_SIDECAR_URL || 'http://127.0.0.1:8084';
// AgentCredential VC para el gate agent_vc de :8084 (scope subagents:execute).
function agentVc() {
  if (process.env.BYEBUT_AGENT_VC) return process.env.BYEBUT_AGENT_VC;
  try {
    const env = fs.readFileSync(path.join(ROOT, '.env'), 'utf8');
    const m = env.match(/^BYEBUT_AGENT_VC=(.+)$/m);
    return m ? m[1].trim() : '';
  } catch {
    return '';
  }
}
const AGENT_VC = agentVc();
const DATE = new Date().toISOString().slice(0, 10);

const args = process.argv.slice(2);
const argVal = (k, d) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : d;
};
const ONLY = argVal('--only', 'all');
const CONCURRENCY = Number(argVal('--concurrency', '4'));
const MAX_ATTEMPTS = Number(argVal('--attempts', '3'));
const AUDIT_PATH = argVal('--audit', null);

const SEARCH_ROOTS = ['server', 'landing-next/src', 'rust-sidecar/src', 'rust-sidecar-core/src',
  'rust-autonomous-sidecar/src', 'rust-media-sidecar/src', 'rust-prediction-sidecar/src',
  'rust-game-dev-sidecar/src', 'rust-dev-core-gateway/src', 'config', 'scripts', 'supabase',
  'k8s', 'helm', 'docker', 'blockchain', 'crates', 'device-agent', 'packages', 'lib', 'src'];

function latestAudit() {
  if (AUDIT_PATH) return AUDIT_PATH;
  const dir = path.join(ROOT, 'reports');
  const files = fs.readdirSync(dir).filter((f) => /^wiring-audit-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
  if (!files.length) throw new Error('No wiring-audit-*.json en reports/ — correr audit-wiring.mjs primero');
  return path.join(dir, files[files.length - 1]);
}

async function callAgent(taskId, agentName, parameters, timeoutMs = 240_000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(`${SIDECAR}/api/v1/subagents/execute`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(AGENT_VC ? { 'x-agent-vc': AGENT_VC } : {}),
      },
      body: JSON.stringify({
        task_id: taskId,
        agent_name: agentName,
        task_type: 'repo_inspect',
        parameters,
      }),
      signal: ctrl.signal,
    });
    const data = await resp.json().catch(() => ({}));
    return { http: resp.status, ...data };
  } finally {
    clearTimeout(t);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Ejecuta una tarea con persistencia: reintenta hasta éxito o MAX_ATTEMPTS. */
async function runPersistent(kind, id, parameters, classify) {
  let lastErr = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const res = await callAgent(`verify-${kind}-${id}-a${attempt}`, 'RepoInspectorAgent', parameters);
      if (res.success === false || res.error) {
        lastErr = res.error || `http ${res.http}`;
      } else {
        const verdict = classify(res.result || {});
        if (verdict.verdict !== 'inconclusive' || attempt === MAX_ATTEMPTS) {
          return { id, kind, attempts: attempt, ...verdict, result: res.result || null, raw_error: null };
        }
        lastErr = 'inconclusive';
      }
    } catch (e) {
      lastErr = e.name === 'AbortError' ? 'timeout' : String(e.message || e);
    }
    if (attempt < MAX_ATTEMPTS) await sleep(1000 * attempt);
  }
  return { id, kind, attempts: MAX_ATTEMPTS, verdict: 'unresolved', detail: lastErr, raw_error: lastErr };
}

// ── clasificadores ───────────────────────────────────────────────────────────

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Regex que exige el path COMPLETO entre comillas — evita que
 *  '/api/v1/energy/simulate' matchee '/api/v1/energy/simulate-physics'. */
function exactPathRegex(callPath) {
  let p = callPath.split('?')[0].replace(/\/+$/, '');
  // :param → wildcard de segmento
  p = p.split('/').map((seg) => (seg.startsWith(':') ? '[^/\'"`]+' : escapeRe(seg))).join('/');
  return `['"\`]${p}['"\`/?]`;
}

function isBackendFile(f) {
  const n = f.replace(/\\/g, '/');
  // Next.js API routes SÍ son backend; el resto de landing-next es caller.
  if (n.includes('landing-next/src/app/api/')) return true;
  if (/landing-next\/src\//.test(n)) return false;
  return true; // server/, rust-*/, supabase/, crates/, etc.
}

function classifyEndpoint(result, callerFiles = []) {
  const matches = result.matches || [];
  const files = [...new Set(matches.map((m) => m.file.replace(/\\/g, '/')))];
  // evidencia útil = archivos backend (no callers frontend ni reports)
  const real = files.filter((f) =>
    isBackendFile(f) && !f.includes('reports/') && !f.includes('wiring-audit'));
  if (!real.length) {
    return { verdict: 'confirmed_missing', detail: 'sin definición en backend', evidence: files.slice(0, 8) };
  }
  return { verdict: 'exists_elsewhere', detail: `${real.length} archivo(s) backend`, evidence: real.slice(0, 10) };
}

function classifyEnv(result, varName) {
  const matches = result.matches || [];
  const files = [...new Set(matches.map((m) => m.file))];
  const definedIn = files.filter((f) =>
    /\.env|env\.example|docker-compose|compose\.ya?ml|\.yaml$|\.yml$/.test(f) &&
    !/src\/|server\/routes/.test(f));
  const usedIn = files.filter((f) => !definedIn.includes(f));
  if (definedIn.length) {
    return { verdict: 'defined', detail: `definida en ${definedIn[0]}`, evidence: definedIn.slice(0, 5) };
  }
  if (usedIn.length) {
    return { verdict: 'used_no_default_found', detail: `usada en ${usedIn.length} archivo(s), sin definición`, evidence: usedIn.slice(0, 8) };
  }
  return { verdict: 'inconclusive', detail: '0 matches', evidence: [] };
}

// ── construcción de tareas ───────────────────────────────────────────────────

function buildTasks(audit) {
  const tasks = [];
  if (ONLY === 'all' || ONLY === 'endpoints') {
    for (const m of audit.frontend_missing_endpoints || []) {
      tasks.push({
        kind: 'endpoint',
        id: m.call,
        files: m.files,
        parameters: {
          pattern: exactPathRegex(m.call),
          regex_mode: true,
          paths: SEARCH_ROOTS,
          file_glob: '',
          max_results: 40,
        },
      });
    }
  }
  if (ONLY === 'all' || ONLY === 'env') {
    // env vars en chunks de regex (25 por tarea) — el agente devuelve matches
    // por línea; el dispatcher mapea var → archivos.
    const vars = audit.env_vars?.missing || [];
    const CHUNK = 15;
    for (let i = 0; i < vars.length; i += CHUNK) {
      const chunk = vars.slice(i, i + CHUNK);
      const pattern = chunk.map((v) => `\\b${v.name}\\b`).join('|');
      tasks.push({
        kind: 'env_chunk',
        id: `env-${i / CHUNK}`,
        chunk,
        parameters: {
          pattern,
          regex_mode: true,
          paths: ['.'],
          file_glob: '',
          max_results: 900,
        },
      });
    }
  }
  return tasks;
}

async function runPool(items, worker, concurrency) {
  const results = new Array(items.length);
  let idx = 0;
  async function next() {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await worker(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, next));
  return results;
}

async function main() {
  const auditPath = latestAudit();
  const audit = JSON.parse(fs.readFileSync(auditPath, 'utf8'));
  console.log(`Audit: ${path.relative(ROOT, auditPath)}`);
  console.log(`Sidecar: ${SIDECAR} | only=${ONLY} concurrency=${CONCURRENCY} attempts=${MAX_ATTEMPTS}`);

  // health check del sidecar
  try {
    const h = await fetch(`${SIDECAR}/health`, { signal: AbortSignal.timeout(5000) });
    if (!h.ok) throw new Error(`health ${h.status}`);
  } catch (e) {
    console.error(`Sidecar no responde en ${SIDECAR}: ${e.message}`);
    process.exit(2);
  }

  const tasks = buildTasks(audit);
  console.log(`Tareas de verificación: ${tasks.length}`);

  const endpointResults = [];
  const envChunkResults = [];

  await runPool(tasks, async (t) => {
    if (t.kind === 'endpoint') {
      const r = await runPersistent('endpoint', t.id, t.parameters,
        (res) => classifyEndpoint(res, t.files));
      r.call = t.id;
      r.frontend_files = t.files;
      endpointResults.push(r);
      console.log(`[endpoint] ${r.verdict.padEnd(18)} ${t.id} (${r.attempts} intento/s)`);
    } else {
      const r = await runPersistent('env', t.id, t.parameters, () => ({ verdict: 'ok' }));
      envChunkResults.push({ chunk_id: t.id, chunk: t.chunk.map((v) => v.name), result: r.result, error: r.raw_error });
      console.log(`[env chunk ${t.id}] ${r.verdict} (${r.attempts} intento/s)`);
    }
  }, CONCURRENCY);

  // mapear env chunks → veredicto por variable
  const envVerdicts = {};
  for (const v of audit.env_vars?.missing || []) envVerdicts[v.name] = { verdict: 'unresolved' };
  for (const chunkRes of envChunkResults) {
    if (!chunkRes.result?.matches) continue;
    for (const v of chunkRes.chunk) {
      const hits = chunkRes.result.matches.filter((m) =>
        new RegExp(`\\b${v}\\b`).test(m.text));
      const files = [...new Set(hits.map((h) => h.file))];
      const defined = files.filter((f) => /\.env|docker-compose|compose\.ya?ml|\.yaml$|\.yml$/.test(f));
      envVerdicts[v] = defined.length
        ? { verdict: 'defined', evidence: defined.slice(0, 5) }
        : files.length
          ? { verdict: 'used_no_default_found', evidence: files.slice(0, 8) }
          : { verdict: 'no_match', evidence: [] };
    }
  }

  const summary = {
    generated_at: new Date().toISOString(),
    audit_source: path.relative(ROOT, auditPath),
    sidecar: SIDECAR,
    endpoints: {
      total: endpointResults.length,
      confirmed_missing: endpointResults.filter((r) => r.verdict === 'confirmed_missing').length,
      exists_elsewhere: endpointResults.filter((r) => r.verdict === 'exists_elsewhere').length,
      unresolved: endpointResults.filter((r) => r.verdict === 'unresolved' || r.verdict === 'inconclusive').length,
    },
    env_vars: {
      total: Object.keys(envVerdicts).length,
      defined: Object.values(envVerdicts).filter((v) => v.verdict === 'defined').length,
      used_no_default_found: Object.values(envVerdicts).filter((v) => v.verdict === 'used_no_default_found').length,
      no_match: Object.values(envVerdicts).filter((v) => v.verdict === 'no_match').length,
      unresolved: Object.values(envVerdicts).filter((v) => v.verdict === 'unresolved').length,
    },
  };

  // merge con corrida previa del mismo día si --only filtró una sección
  const jsonPath = path.join(ROOT, 'reports', `wiring-verify-${DATE}.json`);
  const fresh = {
    ...summary,
    endpoint_results: endpointResults,
    env_var_verdicts: envVerdicts,
  };
  let merged = fresh;
  if (ONLY !== 'all' && fs.existsSync(jsonPath)) {
    try {
      const prev = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      merged = {
        ...fresh,
        summary: {
          ...fresh.summary,
          endpoints: ONLY === 'env' ? prev.summary?.endpoints : fresh.summary.endpoints,
          env_vars: ONLY === 'endpoints' ? prev.summary?.env_vars : fresh.summary.env_vars,
        },
        endpoint_results: ONLY === 'env' ? prev.endpoint_results : fresh.endpoint_results,
        env_var_verdicts: ONLY === 'endpoints' ? prev.env_var_verdicts : fresh.env_var_verdicts,
      };
    } catch { /* keep fresh */ }
  }
  fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
  fs.writeFileSync(jsonPath, JSON.stringify(merged, null, 2));

  // markdown (sobre datos mergeados)
  const mdSummary = merged.summary || summary;
  const mdEndpoints = merged.endpoint_results || [];
  const mdEnv = merged.env_var_verdicts || {};
  const L = [`# Wiring Verify — ${DATE}`, '', '## Resumen', '',
    `| Área | Total | Resultado |`, `|---|---|---|`,
    `| Endpoints "faltantes" | ${mdSummary.endpoints?.total ?? 0} | ${mdSummary.endpoints?.confirmed_missing ?? 0} confirmados faltantes · ${mdSummary.endpoints?.exists_elsewhere ?? 0} existen en otro lado · ${mdSummary.endpoints?.unresolved ?? 0} sin resolver |`,
    `| Env vars | ${mdSummary.env_vars?.total ?? 0} | ${mdSummary.env_vars?.defined ?? 0} definidas · ${mdSummary.env_vars?.used_no_default_found ?? 0} usadas sin definición · ${mdSummary.env_vars?.no_match ?? 0} sin match · ${mdSummary.env_vars?.unresolved ?? 0} sin resolver |`, '',
    '## Endpoints', ''];
  for (const r of mdEndpoints) {
    L.push(`- \`${r.call}\` → **${r.verdict}** (${r.attempts} intento/s) ${r.evidence?.length ? '— ' + r.evidence.slice(0, 3).join(', ') : ''}`);
  }
  L.push('', '## Env vars usadas sin definición (top 60)', '');
  const missingEnv = Object.entries(mdEnv).filter(([, v]) => v.verdict === 'used_no_default_found');
  for (const [name, v] of missingEnv.slice(0, 60)) {
    L.push(`- \`${name}\` — ${v.evidence?.slice(0, 2).join(', ')}`);
  }
  const mdPath = path.join(ROOT, 'reports', `WIRING_VERIFY_${DATE}.md`);
  fs.writeFileSync(mdPath, L.join('\n'));

  console.log('\n' + JSON.stringify(summary, null, 2));
  console.log(`\nJSON: reports/wiring-verify-${DATE}.json\nMD:   reports/WIRING_VERIFY_${DATE}.md`);
}

main().catch((e) => { console.error(e); process.exit(1); });
