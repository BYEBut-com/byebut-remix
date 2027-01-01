#!/usr/bin/env node
// SCRIBE session-proof — evidencia de cierre de sesión para el hook Stop.
//
// Reemplaza el checklist de honor system por un veredicto determinista:
// lee el event stream (.agents/data/event_stream/events-*.jsonl), filtra
// los PostToolUse de la session_id y decide:
//
//   pass  — sin writes que requieran check, o hubo verify exitoso posterior
//           al último write, o la sesión solo delegó al swarm.
//   block — hubo writes de código/docs-vivos y NINGUNA verificación exitosa
//           después del último write.
//
// También exporta las regex de verificación compartidas con verify.mjs
// (single source — verify.mjs las importa de acá, no las duplica).
//
// Uso CLI (dry-run / auditoría):
//   node scripts/agent-observer/session-proof.mjs --session <id> [--json]
//   node scripts/agent-observer/session-proof.mjs --session <id> --days 3
//
// Nunca rompe al caller: computeSessionProof devuelve verdict 'pass' con
// note de error si el stream no se puede leer (el hook hace fallback al
// checklist legacy en ese caso).

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const STREAM_DIR = join(ROOT, '.agents', 'data', 'event_stream');
const HOOKS_DIR = join(ROOT, '.local-runtime', 'session-hooks');
export const HARNESS_DIR = join(ROOT, '.harness');
export const SESSION_LAST_WRITES_PATH = join(HARNESS_DIR, 'session', 'last-writes.json');
export const SESSIONS_DIR = join(HARNESS_DIR, 'sessions');
export const TASKS_DIR = join(HARNESS_DIR, 'tasks');
const MAX_FILE_BYTES = 64 * 1024 * 1024;

// ── Regex compartidas (verify.mjs las importa de acá) ──────────────────

// Comandos que cuentan como "verificación" de trabajo de código.
// verify.mjs usa esta misma regex para scoring de turnos.
export const VERIFY_CMD =
  /(cargo\s+(test|check|clippy|build)|npm\s+(test|run\s+build|run\s+lint)|pnpm\s+(test|build)|yarn\s+(test|build)|pytest|vitest|jest|tsc\b|go\s+test|mypy|eslint|next\s+build)/i;

// Subset: fallos que señalan turno roto con más fuerza (verify.mjs).
export const BUILD_FAIL_STRONG =
  /(cargo\s+test|npm\s+test|pytest|vitest|jest|go\s+test|next\s+build)/i;

// Set extendido para el gate de sesión: suma las verificaciones propias
// del repo (docs, wiring, smoke, typecheck unificado). Una sesión que
// solo tocó docs y corrió `docs:verify` NO debe ser bloqueada.
export const SESSION_VERIFY_CMD = new RegExp(
  `${VERIFY_CMD.source}|` +
    [
      'npm\\s+run\\s+(type-check|docs:verify|docs:check|keep:honest|session:check|verify|verify:tsc|verify:wiring|wiring:gate|smoke:health|smoke:all|test:smoke|ground-truth|config:check|validate:config)',
      'npm\\s+(run\\s+)?test(:\\w+)?\\b',
      'node\\s+--check\\b',
      'cargo\\s+fmt\\s+--check',
      'python\\s+-m\\s+(pytest|compileall|py_compile)',
    ].join('|'),
  'i',
);

// Tools que mutan archivos directamente.
export const WRITE_TOOLS = new Set(['edit', 'write', 'notebook_edit']);

// Comandos exec que mutan el repo. Conservador: solo mutaciones evidentes.
// `2>`/`&>` redirects de fd quedan excluidos por la clase [^&\d] antes del >.
// `git commit` NO cuenta: los archivos ya fueron write por edit/exec;
// el commit es estado git, no contenido. `git apply/checkout --/restore/
// clean/reset --hard` sí mutan el working tree.
// El redirect `>` excluye `=>`, `>=` y fd redirects (`2>`) vía las clases
// de exclusión antes y después del operador.
export const WRITE_CMD =
  /(sed\s+-i|perl\s+-pi|perl\s+-i|cat\s+>{1,2}|tee\s+[^|]|git\s+(apply|checkout\s+--|restore|clean|reset\s+--hard)|npm\s+(i|install|add|remove|uninstall|update)\b|pnpm\s+(add|install|remove)\b|yarn\s+(add|remove)\b|cargo\s+add\b|apply_patch|(?:^|[^&\d=])>>?\s*[^\s&|=]+|mv\s+\S|cp\s+\S)/i;

// Delegación al swarm (regla SWARM-FIRST): trabajo que no requiere
// verificación local — la evidencia vive en el task/Nervio.
export const SWARM_DELEGATE_CMD =
  /(\/api\/v1\/(subagents|goals|duo|missions)\/|nervio\s+(intent|promise|done|verify|handoff))/i;

// Tools de solo lectura / navegación: nunca writes.
const READ_ONLY_TOOLS = new Set([
  'read', 'grep', 'find_file_by_name', 'code_search', 'web_search', 'webfetch',
  'read_page_content', 'notebook_read', 'todo_write', 'ask_user_question',
  'get_output', 'browser_preview', 'close_browser_preview', 'skill',
  'mcp_list_tools', 'mcp_list_servers', 'mcp_read_resource',
]);

// ── Clasificación de paths → check sugerido ────────────────────────────

function normalizePath(p) {
  return String(p || '').replace(/\\/g, '/');
}

const ROOT_NORM = normalizePath(ROOT).toLowerCase() + '/';

// Devuelve { category, command } o null si el path no requiere check.
export function classifyWritePath(rawPath) {
  let p = normalizePath(rawPath).toLowerCase();
  // Las tools devuelven paths absolutos del OS — relativizar al repo.
  if (p.startsWith(ROOT_NORM)) p = p.slice(ROOT_NORM.length);
  p = p.replace(/^\.?\//, '');
  if (!p || p === 'unknown') return { category: 'generic', command: 'correr el test/typecheck del paquete afectado' };

  // Datos volátiles / estado / reportes / outputs de pipelines: no compilan.
  if (
    p.startsWith('.local-runtime/') ||
    p.startsWith('reports/') ||
    p.startsWith('.agents/data/') ||
    p.startsWith('.agents/training/') ||
    p.startsWith('logs/') ||
    p.endsWith('.jsonl') ||
    p.endsWith('.log') ||
    p === 'docs/state.md' ||
    p.startsWith('docs/state_') ||
    p.startsWith('docs/archive/')
  ) {
    return null;
  }

  // Docs vivos: AGENTS.md, manuales, reglas/skills de agentes, harness, hooks.
  if (
    p === 'agents.md' ||
    p === 'claude.md' ||
    p.startsWith('docs/manuales/') ||
    p.startsWith('.harness/') ||
    p.startsWith('.agents/rules/') ||
    p.startsWith('.agents/skills/') ||
    p.startsWith('.agents/missions/') ||
    p.startsWith('.devin/')
  ) {
    return { category: 'docs', command: 'npm run docs:verify' };
  }

  // Resto de docs/*.md (no manuales ni STATE): prosa, no requiere check.
  if (p.startsWith('docs/') && p.endsWith('.md')) return null;
  if (/^README[^/]*\.md$/i.test(p) || p.endsWith('.md')) {
    // .md fuera de docs/: casi siempre prosa; AGENTS.md ya fue capturado arriba.
    return null;
  }

  // Frontend Next.js
  if (p.startsWith('landing-next/')) {
    const needsBrowser = /landing-next\/src\/(app|components)\//.test(p);
    return {
      category: 'frontend',
      command: 'cd landing-next && npx tsc --noEmit',
      ...(needsBrowser ? { extra: 'smoke browser/Playwright de la ruta afectada' } : {}),
    };
  }

  // Backend Express
  if (p.startsWith('server/') || p.startsWith('packages/')) {
    return { category: 'backend', command: p.startsWith('server/') ? 'cd server && npx tsc --noEmit' : 'npm run type-check' };
  }

  // Sidecars / crates Rust
  const rustDir = p.match(/(^|\/)(rust-[a-z0-9-]+|device-agent-rs)\//);
  if (rustDir || /(^|\/)Cargo\.(toml|lock)$/.test(p) || p.startsWith('rust-sidecar/')) {
    const dir = rustDir ? rustDir[2] : p.split('/')[0];
    return { category: 'rust', command: `cd ${dir} && cargo test` };
  }

  // Migraciones de DB
  if (p.startsWith('supabase/migrations/')) {
    return { category: 'db', command: 'npm run docs:verify (y revisar la migración contra schema vigente)' };
  }

  // Scripts del repo: syntax check directo (.ts necesita tsc, no node)
  if (p.startsWith('scripts/')) {
    if (/\.(ts|tsx|mts|cts)$/.test(p)) {
      return { category: 'scripts', command: 'npm run type-check' };
    }
    return { category: 'scripts', command: `node --check ${p}` };
  }

  // Device agent Python
  if (p.startsWith('device-agent/')) {
    return { category: 'python', command: 'cd device-agent && python -m compileall . -q' };
  }

  // package.json raíz / configs: typecheck unificado
  if (p === 'package.json' || p === 'package-lock.json' || p.endsWith('tsconfig.json')) {
    return { category: 'config', command: 'npm run type-check' };
  }

  // Cualquier otro archivo de código no clasificado: check genérico.
  if (/\.(ts|tsx|js|jsx|rs|py|go|sql|prisma)$/.test(p)) {
    return { category: 'generic', command: 'correr el test/typecheck del paquete afectado' };
  }

  return null;
}

// Quita strings entre comillas antes de matchear WRITE_CMD/VERIFY_CMD:
// un `grep -E '>pattern'` o un `grep "cargo test"` no son write ni verify.
// Conservador: puede dejar pasar un `echo "x" > f` con el > adentro de
// comillas (raro), pero elimina la clase entera de falsos positivos.
function dequote(cmd) {
  return String(cmd).replace(/"[^"\n]*"|'[^'\n]*'/g, ' ');
}

// Intenta extraer un path del repo desde un comando exec que muta archivos.
function extractPathFromCommand(cmd, workdir) {
  const m = String(cmd).match(
    /((?:landing-next|server|rust-[a-z0-9-]+|supabase|scripts|docs|\.agents|\.harness|\.devin|device-agent|packages|_attic)\/[A-Za-z0-9_./\\-]+)/i
  );
  if (m) return normalizePath(m[1]).replace(/[.,;:)'"`]+$/, '');
  const f = String(cmd).match(/\b([A-Za-z0-9_.-]+\.(?:ts|tsx|js|jsx|rs|py|sql|toml|json|md))\b/);
  if (f) {
    // Filename pelado: resolver contra workdir si está dentro del repo.
    if (workdir) {
      const wd = normalizePath(workdir);
      if (wd.toLowerCase().startsWith(ROOT_NORM)) {
        const rel = wd.slice(ROOT_NORM.length).replace(/[\\/]+$/, '');
        return rel ? `${rel}/${f[1]}` : f[1];
      }
    }
    return f[1];
  }
  return 'unknown';
}

// ── Núcleo ─────────────────────────────────────────────────────────────

function* iterEvents(files) {
  for (const file of files) {
    let raw;
    try {
      raw = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    for (const line of raw.split('\n')) {
      const t = line.trim();
      if (!t) continue;
      try {
        yield JSON.parse(t);
      } catch {
        /* línea corrupta — skip */
      }
    }
  }
}

// Archivos candidates según started_at registrado por session-hook.
// Fallback: hoy + ayer (cubre sesiones que cruzan medianoche).
function candidateFiles(sessionId, streamDir) {
  let startDate = null;
  try {
    const state = JSON.parse(readFileSync(join(HOOKS_DIR, `${sessionId}.json`), 'utf8'));
    if (state.started_at) startDate = new Date(state.started_at);
  } catch { /* sin estado → fallback */ }

  const dates = [];
  const today = new Date();
  const pushDay = (d) => dates.push(d.toISOString().slice(0, 10));
  if (startDate && !Number.isNaN(startDate.getTime())) {
    // Desde 1 día antes del start (por si el archivo del día anterior
    // tiene los primeros eventos) hasta hoy.
    const d = new Date(startDate.getTime() - 24 * 3600 * 1000);
    while (d <= today) {
      pushDay(d);
      d.setUTCDate(d.getUTCDate() + 1);
    }
  } else {
    pushDay(new Date(today.getTime() - 24 * 3600 * 1000));
    pushDay(today);
  }
  // Dedup preservando orden + incluir cualquier events-* más reciente por si acaso.
  const seen = new Set();
  const files = [];
  for (const day of dates) {
    const f = join(streamDir, `events-${day}.jsonl`);
    if (!seen.has(f) && existsSync(f)) {
      seen.add(f);
      files.push(f);
    }
  }
  return files;
}

/**
 * computeSessionProof(sessionId, opts) → verdict object.
 * opts: { streamDir, files } — files pisa candidateFiles (dry-run).
 */
export function computeSessionProof(sessionId, opts = {}) {
  const streamDir = opts.streamDir || STREAM_DIR;
  const out = {
    session_id: sessionId,
    verdict: 'pass',
    writes: [],
    qualifying_writes: 0,
    verifies: [],
    delegated: [],
    last_write_ts: null,
    last_verify_ts: null,
    suggested_checks: [],
    note: null,
    error: null,
  };
  if (!sessionId || sessionId === 'unknown') {
    out.note = 'sin session_id — proof no aplica';
    return out;
  }

  const files = opts.files || candidateFiles(sessionId, streamDir);
  if (files.length === 0) {
    out.note = 'sin event stream para la sesión';
    return out;
  }

  // Si el archivo es gigante lo skimamos igual — el budget del hook es 5s
  // y un JSON.parse por línea de ~20k eventos entra cómodo.
  for (const rec of iterEvents(files)) {
    if (rec.session_id !== sessionId) continue;
    if (rec.hook_event_name !== 'PostToolUse' || !rec.tool_name) continue;
    const ts = rec.ts || '';
    const tool = rec.tool_name;
    const input = rec.tool_input || {};
    const success = rec.tool_response?.success !== false;

    // Verify primero: un comando de verificación no cuenta como write
    // aunque tenga un redirect (npm test > out.txt). Los regex corren sobre
    // el comando SIN strings entre comillas — un grep 'patrón > x' o un
    // grep "cargo test" no son write ni verify.
    if (tool === 'exec' && typeof input.command === 'string') {
      const cmd = input.command;
      const bare = dequote(cmd);
      if (SESSION_VERIFY_CMD.test(bare)) {
        out.verifies.push({ ts, cmd: cmd.slice(0, 160), success });
        if (success && (!out.last_verify_ts || ts > out.last_verify_ts)) out.last_verify_ts = ts;
        continue;
      }
      // Delegate se testea sobre el comando CRUDO: la URL del endpoint
      // va entre comillas en curl (`-H "..."`, `"http://.../api/v1/..."`)
      // y dequote la borraría.
      if (SWARM_DELEGATE_CMD.test(cmd)) {
        out.delegated.push({ ts, cmd: cmd.slice(0, 160) });
        // Un delegate call no es write ni verify — sigue el scan.
      }
      if (WRITE_CMD.test(bare)) {
        const path = extractPathFromCommand(bare, input.workdir);
        out.writes.push({ ts, tool: 'exec', path, cmd: cmd.slice(0, 160) });
      }
      continue;
    }

    if (WRITE_TOOLS.has(tool)) {
      const path = typeof input.file_path === 'string' ? input.file_path : 'unknown';
      out.writes.push({ ts, tool, path });
    }
    // READ_ONLY_TOOLS y cualquier otro tool: ignorados.
  }

  // Clasificar writes: solo los que requieren check cuentan para el gate.
  const checks = new Map(); // command → {category, extra?}
  let lastWriteTs = null;
  for (const w of out.writes) {
    const cls = classifyWritePath(w.path);
    if (!cls) continue; // doc/dato volátil — no requiere check
    out.qualifying_writes++;
    w.category = cls.category;
    w.check = cls.command;
    checks.set(cls.command, cls);
    if (!lastWriteTs || w.ts > lastWriteTs) lastWriteTs = w.ts;
    if (cls.extra) checks.set(cls.extra, { category: 'note', command: cls.extra });
  }
  out.last_write_ts = lastWriteTs;
  out.suggested_checks = [...checks.values()].map((c) => c.command);

  if (out.qualifying_writes === 0) {
    out.verdict = 'pass';
    out.note = out.writes.length
      ? `${out.writes.length} writes pero todos doc/dato volátil (no requieren check)`
      : out.delegated.length
        ? `sesión de delegación al swarm (${out.delegated.length} calls) — sin writes locales`
        : 'sin writes en la sesión';
    return out;
  }

  // Verify exitoso POSTERIOR al último write que califica.
  const passing = out.verifies.filter((v) => v.success && v.ts >= (lastWriteTs || ''));
  const failedAfter = out.verifies.filter((v) => !v.success && v.ts >= (lastWriteTs || ''));

  if (passing.length > 0) {
    out.verdict = 'pass';
    out.note = `verify post-write: ${passing[passing.length - 1].cmd.slice(0, 80)}`;
    return out;
  }

  out.verdict = 'block';
  const bits = [];
  bits.push(`${out.qualifying_writes} write(s) sin verificación posterior`);
  if (failedAfter.length) {
    bits.push(`último verify FALLÓ: ${failedAfter[failedAfter.length - 1].cmd.slice(0, 80)}`);
  }
  bits.push(`checks sugeridos: ${out.suggested_checks.join(' · ') || 'ninguno mapeado'}`);
  out.reason =
    `Session-proof: ${bits.join(' · ')}. ` +
    `Corré el check más específico del cambio (o respondé una línea si no aplica — el próximo stop pasa).`;
  return out;
}

// ── Persistencia de sesión y cierre de loop ────────────────────────────

function formatTimestampFolder(date = new Date()) {
  return date.toISOString().replace(/[:.]/g, '-');
}

/**
 * Persiste los artefactos de evidencia de una sesión:
 * - .harness/session/last-writes.json
 * - .harness/sessions/{timestamp}/session-manifest.json
 * - .harness/sessions/{timestamp}/files-modified.json
 * - .harness/sessions/{timestamp}/verification-report.json
 * - .harness/sessions/latest (symlink/junction; fallback a copia en Windows sin privilegios)
 */
export function persistSessionArtifacts(proof, opts = {}) {
  const harnessDir = opts.harnessDir || HARNESS_DIR;
  const sessionDir = join(harnessDir, 'session');
  const sessionsDir = join(harnessDir, 'sessions');
  const tsFolder = opts.timestamp || formatTimestampFolder();
  const runDir = join(sessionsDir, tsFolder);
  const latestLink = join(sessionsDir, 'latest');

  mkdirSync(sessionDir, { recursive: true });
  mkdirSync(runDir, { recursive: true });

  const nowIso = new Date().toISOString();
  const lastWrites = {
    session_id: proof.session_id,
    updated_at: nowIso,
    count: proof.writes.length,
    qualifying_count: proof.qualifying_writes,
    files: proof.writes.map((w) => ({
      path: w.path,
      tool: w.tool,
      ts: w.ts,
      category: w.category || null,
      check: w.check || null,
    })),
  };
  writeFileSync(join(sessionDir, 'last-writes.json'), JSON.stringify(lastWrites, null, 2));

  const manifest = {
    timestamp: nowIso,
    session_id: proof.session_id,
    agent: opts.agent || process.env.BYEBUT_AGENT_NAME || 'agent',
    tasks: opts.tasks || [],
    results: {
      verdict: proof.verdict,
      qualifying_writes: proof.qualifying_writes,
      verifies_count: proof.verifies.length,
      delegated_count: proof.delegated.length,
      note: proof.note || null,
      reason: proof.reason || null,
    },
  };
  const verificationReport = {
    timestamp: nowIso,
    session_id: proof.session_id,
    verdict: proof.verdict,
    qualifying_writes: proof.qualifying_writes,
    last_write_ts: proof.last_write_ts,
    last_verify_ts: proof.last_verify_ts,
    verifies: proof.verifies,
    suggested_checks: proof.suggested_checks,
    note: proof.note || null,
    reason: proof.reason || null,
  };

  writeFileSync(join(runDir, 'session-manifest.json'), JSON.stringify(manifest, null, 2));
  writeFileSync(join(runDir, 'files-modified.json'), JSON.stringify(lastWrites.files, null, 2));
  writeFileSync(join(runDir, 'verification-report.json'), JSON.stringify(verificationReport, null, 2));

  try {
    if (existsSync(latestLink)) {
      rmSync(latestLink, { recursive: true, force: true });
    }
    symlinkSync(runDir, latestLink, process.platform === 'win32' ? 'junction' : 'dir');
  } catch {
    try {
      cpSync(runDir, latestLink, { recursive: true });
    } catch {
      /* best-effort */
    }
  }

  return { runDir, latestLink, lastWritesPath: join(sessionDir, 'last-writes.json') };
}

/**
 * Escribe .harness/tasks/{taskId}/status.json para cierre de loop.
 */
export function recordTaskStatus(taskId, payload = {}, opts = {}) {
  if (!taskId || typeof taskId !== 'string') {
    throw new Error('taskId requerido');
  }
  const safeId = taskId.replace(/[^a-zA-Z0-9._-]/g, '-');
  const tasksDir = opts.tasksDir || TASKS_DIR;
  const dir = join(tasksDir, safeId);
  mkdirSync(dir, { recursive: true });
  const record = {
    task_id: safeId,
    status: payload.status || 'completed',
    updated_at: new Date().toISOString(),
    ...(payload.evidence !== undefined ? { evidence: payload.evidence } : {}),
    ...(payload.error !== undefined ? { error: payload.error } : {}),
  };
  const filePath = join(dir, 'status.json');
  writeFileSync(filePath, JSON.stringify(record, null, 2));
  return { filePath, record };
}

// ── CLI ────────────────────────────────────────────────────────────────

function argValue(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : null;
}

const isMain =
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const sessionId = argValue('--session');
  const asJson = process.argv.includes('--json');
  const noPersist = process.argv.includes('--no-persist');
  const mode = (process.env.SESSION_PROOF || 'block').toLowerCase();
  if (!sessionId) {
    console.error('uso: session-proof.mjs --session <id> [--json] [--days N] [--no-persist]');
    process.exit(2);
  }
  const proof = computeSessionProof(sessionId);
  if (!noPersist) {
    try {
      persistSessionArtifacts(proof);
    } catch {
      /* no romper CLI si falla persistencia */
    }
  }
  if (asJson) {
    console.log(JSON.stringify(proof, null, 2));
  } else {
    console.log(`=== Session-proof ${sessionId} ===`);
    console.log(`veredicto: ${proof.verdict.toUpperCase()}${proof.note ? ` (${proof.note})` : ''}`);
    console.log(`writes: ${proof.writes.length} total · ${proof.qualifying_writes} que requieren check`);
    console.log(`verifies: ${proof.verifies.length} · delegates: ${proof.delegated.length}`);
    if (proof.suggested_checks.length) {
      console.log(`checks sugeridos:`);
      for (const c of proof.suggested_checks) console.log(`  - ${c}`);
    }
    if (proof.reason) console.log(`\n${proof.reason}`);
  }
  if (proof.verdict === 'block' && mode === 'off') {
    console.warn('[WARN] SESSION_PROOF=off — degradado a advertencia (no bloquea).');
    process.exit(0);
  }
  process.exit(proof.verdict === 'block' ? 1 : 0);
}
