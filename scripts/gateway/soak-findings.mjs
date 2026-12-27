#!/usr/bin/env node
/**
 * soak-findings.mjs — análisis offline del JSONL de findings GUARDIAN para
 * decidir si GATEWAY_ENFORCE_MODE=enforce es seguro.
 *
 * Lee `.agents/data/gateway/security-findings-*.jsonl` (todas las rotaciones),
 * agrupa por rule/path/method y estima falsos positivos con heurísticas:
 *
 *   - LEAKED_CREDENTIAL_* en rutas que legítimamente transportan tokens en
 *     body (auth, login, test-enforce, broadcasts internos) → probable FP.
 *   - PATH_TRAVERSAL en paths que nunca salen del router (/api/... literal) →
 *     el ".." suele venir de tests o clientes raros, no de traversal real.
 *   - PROMPT_INJECTION_PATTERN en endpoints de chat/LLM → es MEDIUM, no
 *     bloquea; se reporta aparte.
 *
 * Uso:
 *   node scripts/gateway/soak-findings.mjs [--dir .agents/data/gateway] [--json]
 *
 * Exit 0 siempre (es un reporte); el veredicto va en stdout:
 *   SAFE_TO_ENFORCE | REVIEW_REQUIRED | INSUFFICIENT_DATA
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function argValue(flag, fallback) {
  const i = process.argv.indexOf(flag);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const DIR = path.resolve(ROOT, argValue('--dir', '.agents/data/gateway'));
const AS_JSON = process.argv.includes('--json');
const FINDINGS_RE = /^security-findings-\d{4}-\d{2}-\d{2}\.jsonl$/;

// Rutas donde un "secreto en tránsito" es esperado por diseño:
// auth/login transportan credenciales; /broadcast y /api/v1/subagents/* son
// service-to-service con x-sidecar-key; /test-enforce es el banco de pruebas
// del propio enforce mode.
const EXPECTED_SECRET_PATHS = [
  /\/auth\//,
  /\/login/,
  /\/broadcast/,
  /\/api\/v1\/subagents\//,
  /\/test-enforce/,
  /\/api\/v1\/threats\//,
  // Frames WS: el JWT del usuario viaja dentro del frame (no hay headers
  // post-upgrade) — es transporte de credencial por diseño, igual que
  // /broadcast. Finding real del 2026-12-24 era el token de sesión del chat.
  /\/rust-ws\//,
  /\/ws\//,
];

// Endpoints de infra/sondas: nunca son superficie de usuario ni candidatos
// de enforce_paths — un finding ahí no informa la decisión de enforce
// (health checks, métricas internas, readiness). Probes deliberados de
// verificación (ghp_ fake en /health, 2026-12-27) caen acá.
const INFRA_PROBE_PATHS = [
  /\/health/,
  /\/healthz/,
  /\/ready/,
  /\/live/,
  /\/metrics/,
  /\/status/,
];

// Endpoints cuyo propósito ES recibir prompts de usuario (chat/LLM/studio):
// un patrón de inyección ahí es señal débil, no hallazgo bloqueante.
const PROMPT_SURFACE_PATHS = [
  /\/chat/,
  /\/api\/v1\/analyze/,
  /\/api\/v1\/content-generation/,
  /\/api\/v1\/arita/,
  /\/api\/v1\/speculative/,
  /\/api\/v1\/subagents\//,
  /\/api\/v1\/llm/,
  /\/api\/v1\/agent_learning/,
];

function isExpectedSecretPath(p) {
  return EXPECTED_SECRET_PATHS.some((re) => re.test(p ?? ''));
}
function isPromptSurface(p) {
  return PROMPT_SURFACE_PATHS.some((re) => re.test(p ?? ''));
}
function isInfraProbe(p) {
  return INFRA_PROBE_PATHS.some((re) => re.test(p ?? ''));
}

// Allowlist de FPs revisados a mano: `.agents/data/gateway/soak-fp-allowlist.json`
// — array de {request_id} o {rule, path} con justificación. Solo entra lo que
// un humano verificó como probe/FP real; nunca auto-puebla.
function loadFpAllowlist() {
  const p = path.join(DIR, 'soak-fp-allowlist.json');
  try {
    const j = JSON.parse(fs.readFileSync(p, 'utf8'));
    const rid = (e) => (typeof e === 'string' ? e : e?.request_id);
    const rp = (e) =>
      typeof e === 'string' ? e : `${e?.rule ?? ''}|${e?.path ?? ''}|${e?.method ?? '*'}`;
    return {
      requestIds: new Set((j.request_ids || []).map(rid).filter(Boolean).map(String)),
      rulePaths: new Set((j.rule_paths || []).map(rp).filter((s) => !s.startsWith('|'))),
    };
  } catch {
    return { requestIds: new Set(), rulePaths: new Set() };
  }
}
function isAllowlisted(f, allow) {
  if (f.request_id && allow.requestIds.has(String(f.request_id))) return true;
  const key = `${f.rule ?? ''}|${f.path ?? ''}|${f.method ?? '*'}`;
  return allow.rulePaths.has(key);
}

function classify(finding) {
  const rule = finding.rule ?? 'UNKNOWN';
  const p = finding.path ?? '';
  const severity = (finding.severity ?? '').toUpperCase();

  // Health/metrics/status nunca son superficie enforce — un finding ahí
  // (p.ej. nuestro probe ghp_ a /health) no cambia la decisión.
  if (isInfraProbe(p)) return 'infra_probe';

  if (rule === 'LEAKED_CREDENTIAL_IN_TRANSIT' || rule === 'LEAKED_CREDENTIAL_IN_HEADER') {
    if (isExpectedSecretPath(p)) return 'likely_false_positive';
    // Un JWT crudo en body de endpoints no-auth puede ser FP si el cliente
    // manda {token: jwt} para WS handshake u OAuth — heurística: status 200/403
    // y path con "token"/"auth"/"session".
    if (/token|auth|session|credential/i.test(p)) return 'possible_false_positive';
    return 'needs_review';
  }
  if (rule === 'PATH_TRAVERSAL') {
    // Requests que el propio gateway rechazó (403 enforce) o que pegaron a
    // rutas inexistentes (404) son scanners, no usuarios legítimos.
    if (finding.status === 403 || finding.status === 404) return 'likely_true_positive_noise';
    return 'needs_review';
  }
  if (rule === 'PROMPT_INJECTION_PATTERN') {
    return isPromptSurface(p) ? 'expected_on_prompt_surface' : 'needs_review';
  }
  return 'needs_review';
}

function main() {
  if (!fs.existsSync(DIR)) {
    console.log(JSON.stringify({ verdict: 'INSUFFICIENT_DATA', reason: `dir no existe: ${DIR}` }));
    process.exit(0);
  }
  const files = fs
    .readdirSync(DIR)
    .filter((n) => FINDINGS_RE.test(n))
    .sort();

  const findings = [];
  const allow = loadFpAllowlist();
  let malformed = 0;
  for (const file of files) {
    const raw = fs.readFileSync(path.join(DIR, file), 'utf8');
    for (const line of raw.split('\n')) {
      const t = line.trim();
      if (!t) continue;
      try {
        const f = JSON.parse(t);
        if (f.kind === 'security_finding') {
          if (isAllowlisted(f, allow)) f._allowlisted = true;
          findings.push(f);
        }
      } catch {
        malformed++;
      }
    }
  }

  const byRule = new Map();
  const byRulePath = new Map();
  const byClass = new Map();
  const bySeverity = new Map();
  const byDay = new Map();
  const blocking = { HIGH: 0, CRITICAL: 0 };

  for (const f of findings) {
    const rule = f.rule ?? 'UNKNOWN';
    const sev = (f.severity ?? 'UNKNOWN').toUpperCase();
    const cls = f._allowlisted ? 'reviewed_false_positive' : classify(f);
    const day = (f.timestamp ?? '').slice(0, 10) || 'unknown';

    byRule.set(rule, (byRule.get(rule) ?? 0) + 1);
    const rp = `${rule} ${f.method ?? '?'} ${f.path ?? '?'}`;
    byRulePath.set(rp, (byRulePath.get(rp) ?? 0) + 1);
    byClass.set(cls, (byClass.get(cls) ?? 0) + 1);
    bySeverity.set(sev, (bySeverity.get(sev) ?? 0) + 1);
    byDay.set(day, (byDay.get(day) ?? 0) + 1);
    if (blocking[sev] !== undefined) blocking[sev]++;
  }

  // Findings que enforce realmente bloquearía (HIGH/CRITICAL) y que NO son
  // FP probables según la heurística.
  const enforceCandidates = findings.filter((f) => {
    if (f._allowlisted) return false;
    const sev = (f.severity ?? '').toUpperCase();
    if (sev !== 'HIGH' && sev !== 'CRITICAL') return false;
    const cls = classify(f);
    return cls === 'needs_review' || cls === 'likely_true_positive_noise';
  });

  const reviewRequired = enforceCandidates.length > 0;
  const verdict =
    findings.length === 0
      ? 'INSUFFICIENT_DATA'
      : reviewRequired
        ? 'REVIEW_REQUIRED'
        : 'SAFE_TO_ENFORCE';

  const report = {
    verdict,
    dir: DIR,
    files: files.length,
    total_findings: findings.length,
    malformed_lines: malformed,
    by_day: Object.fromEntries([...byDay.entries()].sort()),
    by_severity: Object.fromEntries([...bySeverity.entries()].sort()),
    blocking_high_critical: blocking,
    by_rule: Object.fromEntries([...byRule.entries()].sort((a, b) => b[1] - a[1])),
    by_classification: Object.fromEntries([...byClass.entries()].sort((a, b) => b[1] - a[1])),
    top_rule_paths: [...byRulePath.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([k, v]) => ({ route: k, count: v })),
    enforce_blocking_candidates: enforceCandidates.length,
    enforce_candidate_sample: enforceCandidates.slice(0, 10).map((f) => ({
      rule: f.rule,
      severity: f.severity,
      method: f.method,
      path: f.path,
      status: f.status,
      timestamp: f.timestamp,
      request_id: f.request_id,
    })),
    recommendation:
      verdict === 'SAFE_TO_ENFORCE'
        ? 'Todos los findings HIGH/CRITICAL son FP probables o ruido de scanners. Se puede subir GATEWAY_ENFORCE_MODE=enforce con monitoreo.'
        : verdict === 'REVIEW_REQUIRED'
          ? `${enforceCandidates.length} findings HIGH/CRITICAL no están clasificados como FP. Revisar enforce_candidate_sample antes de subir a enforce — probable FP en rutas auth/token.`
          : 'No hay findings registrados todavía. Correr tráfico real antes de decidir enforce.',
  };

  if (AS_JSON) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`=== Soak GUARDIAN findings → enforce ===`);
    console.log(`Dir: ${DIR} (${files.length} archivos, ${findings.length} findings)`);
    console.log(`Días: ${JSON.stringify(report.by_day)}`);
    console.log(`Severidad: ${JSON.stringify(report.by_severity)}`);
    console.log(`Clasificación: ${JSON.stringify(report.by_classification)}`);
    console.log(`HIGH+CRITICAL (bloqueables): ${blocking.HIGH + blocking.CRITICAL}`);
    console.log(`Candidatos a bloqueo real: ${enforceCandidates.length}`);
    console.log(`Top rule+path:`);
    for (const { route, count } of report.top_rule_paths.slice(0, 10)) {
      console.log(`  ${String(count).padStart(5)}  ${route}`);
    }
    if (enforceCandidates.length > 0) {
      console.log(`\nMuestra de candidatos (revisar antes de enforce):`);
      for (const c of report.enforce_candidate_sample) {
        console.log(
          `  [${c.severity}] ${c.method} ${c.path} → ${c.status} (${c.timestamp}) req=${c.request_id}`
        );
      }
    }
    console.log(`\nVEREDICTO: ${verdict}`);
    console.log(report.recommendation);
  }
}

main();
