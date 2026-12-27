#!/usr/bin/env node
/**
 * debate-cycle.mjs — Orquestador del ciclo debate→trabajo (loop cerrado).
 *
 * Automatiza lo que antes era manual:
 *   gen       → scripts/debate/gen-debate.mjs con fuentes rotativas del
 *               repo + --live --emit-jsonl --extract-actions. El guion se
 *               destila a la battery canónica (session_learnings.jsonl →
 *               canonical-sync → swarm-digest) y las acciones caen al
 *               ledger .agents/data/debate_actions.jsonl.
 *   dispatch  → scripts/debate/dispatch-actions.mjs: drena las acciones
 *               pending del ledger al swarm (:9084/:8084), ancla dispatch
 *               y outcomes en la blockchain L1 y actualiza el ledger.
 *               Esto es lo que IMPLEMENTA el contenido del debate en el
 *               código — no solo lo consume ni lo destila.
 *   cycle     → dispatch + gen (corrida manual completa).
 *
 * Estado: .agents/data/debate-cycle-state.json · eventos:
 * .agents/data/debate-cycle.jsonl · lock: .agents/data/debate-cycle.lock
 *
 * Env:
 *   BYEBUT_DEBATE_SOURCES            csv de paths (override de la rotación)
 *   BYEBUT_DEBATE_SOURCE_COUNT       fuentes por debate (default 3)
 *   BYEBUT_DEBATE_TOPIC              tema fijo (default: auto-auditoría)
 *   BYEBUT_DEBATE_TURNS              turnos (default 20)
 *   BYEBUT_DEBATE_NO_TTS=1           --no-tts (solo guion+acciones)
 *   BYEBUT_DEBATE_PENDIENTES=1       --pendientes (append a PENDIENTES.md)
 *   BYEBUT_DEBATE_MAX_ACTIONS        --max del dispatch (default 7)
 *   BYEBUT_DEBATE_GEN_MIN_INTERVAL_H  mínimo entre gens (default 20)
 *   BYEBUT_DEBATE_LOCK_TTL_H         TTL del lock en horas (default 6)
 *
 * Uso:
 *   node scripts/debate/debate-cycle.mjs gen|dispatch|cycle
 *     [--force] [--dry-run] [--max N]
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
const DATA_DIR = join(ROOT, '.agents', 'data');
const STATE_PATH = join(DATA_DIR, 'debate-cycle-state.json');
const EVENTS_PATH = join(DATA_DIR, 'debate-cycle.jsonl');
const LOCK_PATH = join(DATA_DIR, 'debate-cycle.lock');
const LEDGER_PATH = join(DATA_DIR, 'debate_actions.jsonl');

// Candidatos a fuente, en orden de rotación. Solo se usan los que existen
// en disco al momento de la corrida (docs fechados pueden archivarse).
export const SOURCE_CANDIDATES = [
  'docs/STATE.md',
  'docs/PENDIENTES.md',
  'docs/MISSING_CAPABILITIES_2026-12-04.md',
  'docs/CLAIMS_LEDGER.md',
  'docs/LEGAL_GATE.md',
  'docs/KEEP_HONEST.md',
  'docs/DUO_ENGINE.md',
];

const envNum = (name, dflt) => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : dflt;
};

export function loadState(root = ROOT) {
  const p = join(root, '.agents', 'data', 'debate-cycle-state.json');
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return {}; }
}

export function saveState(state, root = ROOT) {
  mkdirSync(join(root, '.agents', 'data'), { recursive: true });
  writeFileSync(join(root, '.agents', 'data', 'debate-cycle-state.json'), JSON.stringify(state, null, 2));
}

export function logEvent(root, event) {
  mkdirSync(join(root, '.agents', 'data'), { recursive: true });
  appendFileSync(join(root, '.agents', 'data', 'debate-cycle.jsonl'), JSON.stringify({ ts: new Date().toISOString(), ...event }) + '\n');
}

/** Rotación de fuentes: `count` paths consecutivos desde el cursor del
 *  estado, wrap-around, filtrados por existencia en disco. Devuelve
 *  {sources, nextCursor}. */
export function pickSources({ root = ROOT, count = 3, cursor = 0, override = null } = {}) {
  if (override?.length) return { sources: override, nextCursor: cursor };
  const existing = SOURCE_CANDIDATES
    .map((rel, idx) => ({ rel, idx }))
    .filter(({ rel }) => existsSync(join(root, rel)));
  if (!existing.length) return { sources: [], nextCursor: cursor };
  const picked = [];
  for (let i = 0; i < Math.min(count, existing.length); i++) {
    picked.push(existing[(cursor + i) % existing.length]);
  }
  return {
    sources: picked.map((p) => join(root, p.rel)),
    nextCursor: (cursor + picked.length) % existing.length,
  };
}

/** Lock por archivo con TTL. Devuelve true si se adquirió. */
export function acquireLock({ root = ROOT, mode = 'run', ttlHours = 6, now = Date.now() } = {}) {
  const lockPath = join(root, '.agents', 'data', 'debate-cycle.lock');
  mkdirSync(join(root, '.agents', 'data'), { recursive: true });
  if (existsSync(lockPath)) {
    try {
      const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
      const ageH = (now - Date.parse(lock.started_at || 0)) / 3_600_000;
      if (Number.isFinite(ageH) && ageH < ttlHours) return false;
    } catch { /* lock corrupto → se pisa */ }
  }
  writeFileSync(lockPath, JSON.stringify({ pid: process.pid, mode, started_at: new Date(now).toISOString() }));
  return true;
}

export function releaseLock(root = ROOT) {
  try { rmSync(join(root, '.agents', 'data', 'debate-cycle.lock'), { force: true }); } catch {}
}

export function countPendingActions(root = ROOT) {
  const p = join(root, '.agents', 'data', 'debate_actions.jsonl');
  if (!existsSync(p)) return 0;
  return readFileSync(p, 'utf8').split(/\r?\n/).filter(Boolean).reduce((n, line) => {
    try { const e = JSON.parse(line); return n + ((e.status || 'pending') === 'pending' ? 1 : 0); } catch { return n; }
  }, 0);
}

/** Args para gen-debate.mjs. Pura — testeable. */
export function buildGenArgs({ sources = [], topic, turns = 20, outDir, noTts = false, pendientes = false, emitJsonl = true, extractActions = true, live = true } = {}) {
  const args = ['scripts/debate/gen-debate.mjs'];
  if (sources.length) args.push('--sources', ...sources);
  if (topic) args.push('--topic', topic);
  args.push('--turns', String(turns));
  if (outDir) args.push('--out', outDir);
  if (live) args.push('--live');
  if (emitJsonl) args.push('--emit-jsonl');
  if (extractActions) args.push('--extract-actions');
  if (pendientes) args.push('--pendientes');
  if (noTts) args.push('--no-tts');
  return args;
}

function runNode(args, { cwd = ROOT } = {}) {
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, args, { cwd, stdio: 'inherit', windowsHide: true });
    child.on('error', (e) => resolvePromise({ code: 1, error: e.message }));
    child.on('close', (code) => resolvePromise({ code: code ?? 1 }));
  });
}

async function modeGen({ force = false, dryRun = false } = {}) {
  const state = loadState();
  const minIntervalH = envNum('BYEBUT_DEBATE_GEN_MIN_INTERVAL_H', 20);
  const lastGen = state.last_gen_at ? Date.parse(state.last_gen_at) : 0;
  if (!force && lastGen && Date.now() - lastGen < minIntervalH * 3_600_000) {
    console.log(`[debate-cycle] gen omitido: último hace ${((Date.now() - lastGen) / 3_600_000).toFixed(1)}h < ${minIntervalH}h (--force para forzar)`);
    logEvent(ROOT, { mode: 'gen', ok: true, skipped: 'min_interval' });
    return 0;
  }
  const override = (process.env.BYEBUT_DEBATE_SOURCES || '')
    .split(',').map((s) => s.trim()).filter(Boolean);
  const { sources, nextCursor } = pickSources({
    count: envNum('BYEBUT_DEBATE_SOURCE_COUNT', 3),
    cursor: state.source_cursor || 0,
    override,
  });
  if (!sources.length) {
    console.error('[debate-cycle] no hay fuentes existentes en disco');
    logEvent(ROOT, { mode: 'gen', ok: false, error: 'no_sources' });
    return 1;
  }
  const topic = process.env.BYEBUT_DEBATE_TOPIC
    || `Auto-auditoría del sistema ByeBut — ciclo ${state.gen_count || 0}`;
  const stamp = new Date().toISOString().slice(0, 10);
  const outDir = `debates/${stamp}-auto-c${(state.gen_count || 0) + 1}`;
  const args = buildGenArgs({
    sources,
    topic,
    turns: envNum('BYEBUT_DEBATE_TURNS', 20),
    outDir,
    noTts: process.env.BYEBUT_DEBATE_NO_TTS === '1',
    pendientes: process.env.BYEBUT_DEBATE_PENDIENTES === '1',
  });
  console.log(`[debate-cycle] gen → ${outDir}`);
  console.log(`[debate-cycle] fuentes: ${sources.map((s) => s.replace(ROOT + '/', '')).join(', ')}`);
  if (dryRun) { console.log(`[debate-cycle] dry-run args: ${args.join(' ')}`); return 0; }
  const res = await runNode(args);
  const ok = res.code === 0;
  if (ok) {
    state.last_gen_at = new Date().toISOString();
    state.gen_count = (state.gen_count || 0) + 1;
    state.source_cursor = nextCursor;
    saveState(state);
  }
  logEvent(ROOT, { mode: 'gen', ok, out_dir: outDir, sources: sources.length, code: res.code, error: res.error });
  return ok ? 0 : 1;
}

async function modeDispatch({ max, dryRun = false } = {}) {
  const pending = countPendingActions();
  const limit = max ?? envNum('BYEBUT_DEBATE_MAX_ACTIONS', 7);
  console.log(`[debate-cycle] dispatch: ${pending} acciones pending en ledger (max ${limit})`);
  if (!pending) { logEvent(ROOT, { mode: 'dispatch', ok: true, pending: 0 }); return 0; }
  if (dryRun) { console.log('[debate-cycle] dry-run: dispatch no ejecutado'); return 0; }
  const args = ['scripts/debate/dispatch-actions.mjs', '--max', String(limit)];
  const res = await runNode(args);
  const ok = res.code === 0;
  if (ok) {
    const state = loadState();
    state.last_dispatch_at = new Date().toISOString();
    saveState(state);
  }
  logEvent(ROOT, { mode: 'dispatch', ok, pending_before: pending, code: res.code, error: res.error });
  return ok ? 0 : 1;
}

async function main() {
  const [mode, ...rest] = process.argv.slice(2);
  const flags = new Set(rest);
  const force = flags.has('--force');
  const dryRun = flags.has('--dry-run');
  const maxArg = rest.find((a) => a.startsWith('--max='));
  const max = maxArg ? parseInt(maxArg.split('=')[1], 10) : undefined;

  const ttlH = envNum('BYEBUT_DEBATE_LOCK_TTL_H', 6);
  if (!acquireLock({ mode, ttlHours: ttlH })) {
    console.error(`[debate-cycle] lock activo (${mode}) — otra corrida en curso o lock < ${ttlH}h. Usar --force no aplica al lock; borrar .agents/data/debate-cycle.lock si está stale.`);
    process.exit(2);
  }
  try {
    if (mode === 'gen') process.exitCode = await modeGen({ force, dryRun });
    else if (mode === 'dispatch') process.exitCode = await modeDispatch({ max, dryRun });
    else if (mode === 'cycle') {
      const d = await modeDispatch({ max, dryRun });
      const g = await modeGen({ force, dryRun });
      process.exitCode = d || g;
    } else {
      console.error('Uso: node scripts/debate/debate-cycle.mjs gen|dispatch|cycle [--force] [--dry-run] [--max=N]');
      process.exitCode = 2;
    }
  } finally {
    releaseLock();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(`[debate-cycle] ${e.message}`); process.exitCode = 1; });
}
