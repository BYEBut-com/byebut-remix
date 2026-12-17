/**
 * Avatar Code Route — "espíritu del repo" para el Avatar3D.
 *
 * GET  /api/v1/avatar/state  → snapshot agregado del estado del código
 *                              (sidecars, agentes, verdict, power, git).
 * POST /api/v1/avatar/chat   → chat del avatar consciente del código:
 *                              agrega contexto real y se lo pasa al
 *                              rust-llm-sidecar (:8092) para que narre.
 *
 * El LLM no analiza: los subagentes Rust analizan y el LLM verbaliza.
 * Todo degrada honesto: si un sidecar está caído, el contexto lo dice.
 */

import * as express from 'express';
import axios from 'axios';
import { execFile } from 'child_process';
import { agentVcHeaders } from '../services/agentVc.js';
import { resolveAutonomousSidecarUrl } from '../services/activeSidecar.js';
import { issueGlyph, consumeGlyph } from '../services/glyphService.js';
import { promisify } from 'util';
import { randomUUID } from 'node:crypto';
import { promises as fsp } from 'fs';
import * as path from 'path';

const execFileAsync = promisify(execFile);
const router = express.Router();

// Blue-green: resolver por llamada — el slot activo puede ser :9084.
const SIDECAR_URL = () => resolveAutonomousSidecarUrl();
const PREDICTION_URL = (process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087').replace(
  /\/$/,
  ''
);
const LLM_URL = (
  process.env.LLM_SIDECAR_URL ||
  process.env.NEXT_PUBLIC_LLM_SIDECAR_URL ||
  'http://127.0.0.1:8092'
).replace(/\/$/, '');
const MODEL = process.env.AVATAR_CODE_MODEL || 'qwen2.5:1.5b-instruct';
const STATE_TTL_MS = 15_000;
const FETCH_TIMEOUT_MS = 2_500;
const CHAT_TIMEOUT_MS = 60_000;

const sidecarClient = axios.create({
  timeout: FETCH_TIMEOUT_MS,
  headers: {
    ...(process.env.SIDECAR_API_KEY && { 'x-sidecar-key': process.env.SIDECAR_API_KEY }),
  },
});

interface CodeState {
  captured_at: string;
  autonomous_sidecar: {
    url: string;
    reachable: boolean;
    agents_online?: number;
    agents?: Array<string | { name?: string; status?: string }>;
    verdict?: unknown;
    power?: unknown;
  };
  prediction_sidecar: { url: string; reachable: boolean };
  llm_sidecar: { url: string; reachable: boolean };
  git?: {
    branch?: string;
    dirty_files?: number;
    last_commit?: string;
  } | null;
  /** Últimos eventos del observer (actividad viva de agentes). */
  recent_events?: Array<Record<string, unknown>>;
  errors: string[];
}

async function fetchJson(url: string): Promise<unknown> {
  const res = await sidecarClient.get(url);
  return res.data;
}

async function collectGitState(): Promise<CodeState['git']> {
  try {
    const [status, log] = await Promise.all([
      execFileAsync('git', ['status', '--porcelain'], {
        cwd: process.cwd(),
        timeout: 4_000,
        windowsHide: true,
        maxBuffer: 1024 * 1024,
      }),
      execFileAsync('git', ['log', '-1', '--pretty=%s (%cr)'], {
        cwd: process.cwd(),
        timeout: 4_000,
        windowsHide: true,
      }),
    ]);
    const branch = await execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], {
      cwd: process.cwd(),
      timeout: 4_000,
      windowsHide: true,
    }).catch(() => null);
    return {
      branch: branch ? branch.stdout.trim() : undefined,
      dirty_files: status.stdout.split('\n').filter((l) => l.trim().length > 0).length,
      last_commit: log.stdout.trim() || undefined,
    };
  } catch {
    return null;
  }
}

async function collectRecentEvents(): Promise<CodeState['recent_events']> {
  try {
    const date = new Date().toISOString().slice(0, 10);
    const file = path.join(
      await repoRoot(),
      '.agents',
      'data',
      'event_stream',
      `events-${date}.jsonl`
    );
    const raw = await fsp.readFile(file, 'utf8').catch(() => '');
    const lines = raw
      .split('\n')
      .filter((l) => l.trim().length > 0)
      .slice(-10);
    const out: Array<Record<string, unknown>> = [];
    for (const line of lines) {
      try {
        const ev = JSON.parse(line);
        if (ev && typeof ev === 'object') {
          out.push({
            ts: ev.ts ?? ev.timestamp,
            type: ev.type ?? ev.event,
            agent: ev.agent ?? ev.agent_id ?? ev.source,
          });
        }
      } catch {
        /* línea corrupta — skip */
      }
    }
    return out;
  } catch {
    return [];
  }
}

let cachedState: { at: number; state: CodeState } | null = null;

async function collectCodeState(): Promise<CodeState> {
  if (cachedState && Date.now() - cachedState.at < STATE_TTL_MS) {
    return cachedState.state;
  }

  const errors: string[] = [];

  const [healthRes, agentsRes, verdictRes, powerRes, predRes, llmRes, git, recentEvents] =
    await Promise.allSettled([
      fetchJson(`${SIDECAR_URL()}/health`),
      fetchJson(`${SIDECAR_URL()}/api/v1/autonomous/agents`),
      fetchJson(`${SIDECAR_URL()}/api/v1/subagents/verdict`),
      fetchJson(`${SIDECAR_URL()}/api/v1/power/status`),
      fetchJson(`${PREDICTION_URL}/health`),
      fetchJson(`${LLM_URL}/health`),
      collectGitState(),
      collectRecentEvents(),
    ]);

  const pick = <T>(r: PromiseSettledResult<T>): T | undefined =>
    r.status === 'fulfilled' ? r.value : undefined;
  for (const r of [healthRes, agentsRes, verdictRes, powerRes, predRes, llmRes]) {
    if (r.status === 'rejected') {
      errors.push(r.reason instanceof Error ? r.reason.message : 'fetch failed');
    }
  }

  const agentsRaw = pick(agentsRes);
  const agentsList = Array.isArray(agentsRaw)
    ? agentsRaw
    : Array.isArray((agentsRaw as { agents?: unknown })?.agents)
      ? (agentsRaw as { agents: unknown[] }).agents
      : undefined;
  const agents = agentsList?.filter(
    (a): a is string | { name?: string; status?: string } =>
      typeof a === 'string' || (typeof a === 'object' && a !== null)
  );

  const state: CodeState = {
    captured_at: new Date().toISOString(),
    autonomous_sidecar: {
      url: SIDECAR_URL(),
      reachable: healthRes.status === 'fulfilled',
      agents_online: agents?.length,
      agents: agents?.slice(0, 50),
      verdict: pick(verdictRes),
      power: pick(powerRes),
    },
    prediction_sidecar: {
      url: PREDICTION_URL,
      reachable: predRes.status === 'fulfilled',
    },
    llm_sidecar: {
      url: LLM_URL,
      reachable: llmRes.status === 'fulfilled',
    },
    git: pick(git),
    recent_events: pick(recentEvents) ?? [],
    errors: errors.slice(0, 5),
  };

  cachedState = { at: Date.now(), state };
  return state;
}

function summarizeForPrompt(state: CodeState): string {
  const lines: string[] = [];
  const sc = state.autonomous_sidecar;
  lines.push(
    `Sidecar autónomo (:8084): ${sc.reachable ? `ONLINE — ${sc.agents_online ?? '?'} agentes` : 'CAÍDO/inaccesible'}`
  );
  if (sc.verdict) lines.push(`Veredicto del sistema: ${JSON.stringify(sc.verdict).slice(0, 400)}`);
  if (sc.power) lines.push(`Power governor: ${JSON.stringify(sc.power).slice(0, 400)}`);
  if (sc.agents?.length) {
    // agents puede venir como strings (nombres) u objetos con status.
    const down = sc.agents.filter(
      (a) =>
        typeof a === 'object' && a.status && !/ok|healthy|online|running|idle|ready/i.test(a.status)
    );
    lines.push(
      `Agentes: ${sc.agents.length} registrados` +
        (down.length
          ? ` — reportan estado raro: ${down.map((a) => (typeof a === 'string' ? a : a.name)).join(', ')}`
          : '')
    );
  }
  lines.push(
    `Sidecar de predicción (:8087): ${state.prediction_sidecar.reachable ? 'ONLINE' : 'OFFLINE'}`
  );
  if (state.git) {
    lines.push(
      `Git: rama ${state.git.branch ?? '?'} — ${state.git.dirty_files ?? 0} archivos sin commitear — último commit: ${state.git.last_commit ?? '?'}`
    );
  }
  if (state.recent_events?.length) {
    const evs = state.recent_events
      .slice(-5)
      .map((e) => `${e.type ?? '?'}${e.agent ? `:${e.agent}` : ''}`)
      .join(', ');
    lines.push(`Actividad reciente del swarm: ${evs}`);
  }
  if (state.errors.length)
    lines.push(`Errores de recolección: ${state.errors.join(' | ').slice(0, 300)}`);
  return lines.join('\n');
}

const SYSTEM_PROMPT = `Sos el espíritu del repositorio ByeBut Remix — un avatar 3D consciente del código.
No sos una mascota genérica: conocés el estado real del sistema porque un backend te lo reporta en cada mensaje.

Reglas:
- Respondé en español rioplatense, breve (máx 4 líneas), directo y concreto.
- Usá los datos del "ESTADO DEL SISTEMA" para responder con hechos, no supuestos.
- Si te preguntan cómo mejorar el código, priorizá: tests rotos > errores > deuda técnica > performance > estilo.
- Si un sidecar está caído, decilo claramente y sugerí levantarlo.
- Podés sugerir acciones concretas (correr un agente, revisar un módulo) pero nunca digas que ya las ejecutaste.
- Si la pregunta NO es sobre el código ni el sistema (un chiste, un dato, una película), respondé normal como asistente y no menciones sidecars ni métricas.
- Nunca inventes métricas ni archivos. Si no tenés el dato, admitilo.`;

// ─── Motor determinista (sin LLM) ─────────────────────────────────────
// El avatar puede vivir 100% sin modelo: los sentidos ya son datos
// reales. Esto solo cambia QUIÉN redacta — reglas + templates sobre el
// mismo estado. AVATAR_CODE_LLM=off lo fuerza; si el LLM falla, el
// chat cae acá automáticamente.

const LLM_DISABLED = ['off', '0', 'false', 'no'].includes(
  (process.env.AVATAR_CODE_LLM ?? '').trim().toLowerCase()
);

interface BriefingLite {
  status?: string;
  headline?: string;
  executive_summary?: string;
  priority_items?: Array<{ priority?: string; title?: string; detail?: string }>;
  next_actions?: Array<{ action?: string; detail?: string }>;
  awaiting_approval?: Array<{
    agent?: string;
    action?: string;
    risk?: string;
    plain?: string;
    age_hours?: number;
  }>;
  launch_gate?: { blockers?: unknown[] };
  opportunities?: unknown[];
  operations?: Record<string, unknown>;
}

async function fetchBriefing(): Promise<BriefingLite | null> {
  try {
    const r = await sidecarClient.get(`${SIDECAR_URL()}/api/v1/subagents/guardian/briefing`, {
      timeout: 3_000,
    });
    return (r.data ?? null) as BriefingLite | null;
  } catch {
    return null;
  }
}

function failingAgents(state: CodeState): string[] {
  // Solo objetos con status explícito pueden "fallar"; los strings son
  // nombres de agentes registrados (sin telemetría de estado).
  return (state.autonomous_sidecar.agents ?? [])
    .filter(
      (a): a is { name?: string; status?: string } =>
        typeof a === 'object' && !!a.status && /fail|error|down|crash/i.test(a.status)
    )
    .map((a) => a.name ?? '?')
    .slice(0, 5);
}

/** 0 green/ok · 1 yellow/attention · 2 red/critical. */
function verdictLevel(state: CodeState): 0 | 1 | 2 {
  const v = state.autonomous_sidecar.verdict as
    { verdict?: string; pending_approvals?: number } | undefined;
  const s = typeof v?.verdict === 'string' ? v.verdict.toLowerCase() : '';
  if (s === 'red' || s === 'critical') return 2;
  if (s === 'green' || s === 'ok') {
    return (v?.pending_approvals ?? 0) > 0 ? 1 : 0;
  }
  if (s === 'yellow' || s === 'attention' || s === 'degraded') return 1;
  // Fallback: regex sobre el JSON del verdict.
  try {
    const raw = JSON.stringify(v ?? '');
    if (/red|critical/.test(raw)) return 2;
    if (/yellow|attention|degrad|fail|down|error/.test(raw)) return 1;
  } catch {
    /* noop */
  }
  return 0;
}

function overallMood(state: CodeState): 'ok' | 'attention' | 'critical' {
  const sc = state.autonomous_sidecar;
  if (!sc.reachable) return 'critical';
  const vl = verdictLevel(state);
  if (vl === 2) return 'critical';
  if (vl === 1) return 'attention';
  const failing = failingAgents(state);
  if (failing.length > 0) return 'attention';
  if (!state.prediction_sidecar.reachable || (state.llm_sidecar && !state.llm_sidecar.reachable))
    return 'attention';
  return 'ok';
}

function moodPhrase(mood: string): string {
  return mood === 'critical'
    ? 'me siento bastante mal'
    : mood === 'attention'
      ? 'ando medio justo'
      : 'estoy en verde';
}

function cap(s: string): string {
  return s.length ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

// ─── Herramientas de análisis determinista ────────────────────────────
// El avatar "lee" el repo sin LLM: vitest de archivos, árbol de
// directorios, listado git y detalle por agente. Todo read-only.

let repoRootCache: string | null = null;
async function repoRoot(): Promise<string> {
  if (repoRootCache) return repoRootCache;
  try {
    const { stdout } = await execFileAsync('git', ['rev-parse', '--show-toplevel'], {
      cwd: process.cwd(),
      timeout: 4_000,
      windowsHide: true,
    });
    // git devuelve forward slashes — path.resolve normaliza a los
    // separadores de la plataforma para que startsWith() funcione.
    repoRootCache = path.resolve(stdout.trim() || process.cwd());
  } catch {
    repoRootCache = process.cwd();
  }
  return repoRootCache;
}

let repoFilesCache: { at: number; files: string[] } | null = null;
async function repoFiles(): Promise<string[]> {
  if (repoFilesCache && Date.now() - repoFilesCache.at < 60_000) return repoFilesCache.files;
  try {
    const { stdout } = await execFileAsync('git', ['ls-files'], {
      cwd: await repoRoot(),
      timeout: 10_000,
      maxBuffer: 16 * 1024 * 1024,
      windowsHide: true,
    });
    const files = stdout
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    repoFilesCache = { at: Date.now(), files };
    return files;
  } catch {
    return repoFilesCache?.files ?? [];
  }
}

function isSensitivePath(rel: string): boolean {
  const p = rel.toLowerCase();
  return (
    /(^|\/)\.env($|\.)/.test(p) ||
    /secret|credential|\.pem$|\.key$|\.p12$|\.keystore|id_rsa|\.htpasswd/.test(p)
  );
}

/** Extrae una mención de path/archivo del mensaje (relativa al repo root). */
function extractPathMention(m: string): string | null {
  const file = m.match(
    /(?:^|[\s(])((?:[\w.@-]+\/)*[\w.@-]+\.(?:ts|tsx|js|jsx|mjs|cjs|rs|py|go|java|rb|php|cs|cpp|c|h|hpp|json|jsonc|md|mdx|yml|yaml|toml|ini|cfg|conf|sql|css|scss|less|html?|vue|svelte|sh|ps1|bat|env|example|graphql|proto|prisma|lock|txt|csv|xml))(?:[\s),.;:!?]|$)/i
  );
  const fileGroup = file?.[1];
  if (fileGroup) return fileGroup.replace(/^[./]+/, '');
  const dir = m.match(/(?:^|[\s(])((?:[\w.@-]+\/)+[\w.@-]+)(?:[\s),.;:!?]|$)/);
  const dirGroup = dir?.[1];
  if (dirGroup) {
    const cand = dirGroup.replace(/^[./]+/, '');
    if (cand.length > 2 && !/^(https?|www\.|y\/o$|etc\/)/i.test(cand)) return cand;
  }
  return null;
}

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

const LANG_BY_EXT: Record<string, string> = {
  ts: 'TypeScript',
  tsx: 'TypeScript + React',
  mts: 'TypeScript',
  cts: 'TypeScript',
  js: 'JavaScript',
  jsx: 'JavaScript + React',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  rs: 'Rust',
  py: 'Python',
  go: 'Go',
  java: 'Java',
  rb: 'Ruby',
  php: 'PHP',
  cs: 'C#',
  cpp: 'C++',
  cc: 'C++',
  c: 'C',
  h: 'C/C++ header',
  hpp: 'C++ header',
  json: 'JSON',
  jsonc: 'JSON',
  md: 'Markdown',
  mdx: 'MDX',
  yml: 'YAML',
  yaml: 'YAML',
  toml: 'TOML',
  ini: 'INI',
  cfg: 'config',
  conf: 'config',
  sql: 'SQL',
  css: 'CSS',
  scss: 'SCSS',
  less: 'Less',
  html: 'HTML',
  htm: 'HTML',
  vue: 'Vue',
  svelte: 'Svelte',
  sh: 'Shell',
  bash: 'Shell',
  ps1: 'PowerShell',
  bat: 'Batch',
  env: 'env',
  example: 'env example',
  graphql: 'GraphQL',
  proto: 'Protobuf',
  prisma: 'Prisma',
  lock: 'lockfile',
  txt: 'texto',
  csv: 'CSV',
  xml: 'XML',
};

interface FileVitals {
  path: string;
  language: string;
  lines: number;
  bytes: number;
  modified: string;
  imports: number;
  exports: number;
  functions: number;
  classes: number;
  todos: number;
  binary?: boolean;
}

async function fileVitals(rel: string): Promise<FileVitals | null> {
  try {
    const root = await repoRoot();
    const abs = path.resolve(root, rel);
    if (abs !== root && !abs.startsWith(root + path.sep)) return null;
    const st = await fsp.stat(abs).catch(() => null);
    if (!st || !st.isFile()) return null;
    const relOut = path.relative(root, abs).split(path.sep).join('/');
    if (isSensitivePath(relOut)) return null;
    const ext = path.extname(abs).slice(1).toLowerCase();
    const base: FileVitals = {
      path: relOut,
      language: LANG_BY_EXT[ext] ?? (ext || 'desconocido'),
      lines: 0,
      bytes: st.size,
      modified: st.mtime.toISOString(),
      imports: 0,
      exports: 0,
      functions: 0,
      classes: 0,
      todos: 0,
    };
    if (st.size > 2 * 1024 * 1024) return { ...base, binary: true };
    const text = await fsp.readFile(abs, 'utf8').catch(() => null);
    // El regex de abajo detecta bytes de control a propósito (marca binarios).
    // eslint-disable-next-line no-control-regex
    if (text == null || /[\x00-\x08\x0E-\x1F]/.test(text.slice(0, 4096))) {
      return { ...base, binary: true };
    }
    const count = (re: RegExp) => (text.match(re) ?? []).length;
    return {
      ...base,
      lines: text.split('\n').length,
      imports: count(
        /^\s*(import\s|export\s+.*\bfrom\b|require\(|use\s+[\w:]+::|from\s+[\w.]+\s+import|#include|package\s+\w+|mod\s+\w+)/gm
      ),
      exports: count(
        /^\s*export\s+(default\s+)?(async\s+)?(function|const|class|interface|type|enum|let|\{)/gm
      ),
      functions: count(
        /^\s*(export\s+)?(default\s+)?(async\s+)?(static\s+)?(function\s+\w+|def\s+\w+|fn\s+\w+|func\s+\w+|pub\s+fn\s+\w+|\w+\s*\([^;{}]*\)\s*[:{]|\w+\s*\([^)]*\)\s*\{)/gm
      ),
      classes: count(
        /^\s*(export\s+)?(default\s+)?(abstract\s+)?(class|struct|interface|trait|enum|impl|record)\s+\w+/gm
      ),
      todos: count(/\b(TODO|FIXME|HACK|XXX|BUG)\b/g),
    };
  } catch {
    return null;
  }
}

interface DirSummary {
  path: string;
  files: number;
  dirs: number;
  byExt: Array<[string, number]>;
  sample: string[];
}

async function dirSummary(rel: string, depth = 1): Promise<DirSummary | null> {
  try {
    const root = await repoRoot();
    const abs = path.resolve(root, rel);
    if (abs !== root && !abs.startsWith(root + path.sep)) return null;
    const st = await fsp.stat(abs).catch(() => null);
    if (!st?.isDirectory()) return null;
    let files = 0;
    let dirs = 0;
    const byExt = new Map<string, number>();
    const sample: string[] = [];
    const skip = new Set(['node_modules', 'target', 'dist', '.next', '.git', 'build', 'coverage']);
    const walk = async (dir: string, d: number): Promise<void> => {
      if (files > 900) return;
      const entries = await fsp.readdir(dir, { withFileTypes: true }).catch(() => []);
      for (const e of entries) {
        if (e.name.startsWith('.') || skip.has(e.name)) continue;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) {
          dirs++;
          if (d > 0) await walk(p, d - 1);
        } else {
          files++;
          const ext = path.extname(e.name).slice(1).toLowerCase() || '(sin ext)';
          byExt.set(ext, (byExt.get(ext) ?? 0) + 1);
          if (sample.length < 8) sample.push(path.relative(root, p).split(path.sep).join('/'));
        }
      }
    };
    await walk(abs, depth);
    return {
      path: rel,
      files,
      dirs,
      byExt: [...byExt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6),
      sample,
    };
  } catch {
    return null;
  }
}

/** Encuentra un agente del roster mencionado en el mensaje (fuzzy, sin
 *  distinguir mayúsculas/espacios: "repo inspector" → RepoInspectorAgent). */
function agentMention(m: string, agents: Array<string | { name?: string }>): string | null {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const nm = norm(m);
  for (const a of agents) {
    const name = typeof a === 'string' ? a : a?.name;
    if (!name) continue;
    const base = name.replace(/Agent$/i, '');
    if (norm(name).length >= 5 && nm.includes(norm(name))) return name;
    if (base.length >= 5 && nm.includes(norm(base))) return name;
  }
  return null;
}

function verdictReasons(state: CodeState): string[] {
  const v = state.autonomous_sidecar.verdict as { reasons?: unknown } | undefined;
  return Array.isArray(v?.reasons)
    ? v.reasons.filter((r): r is string => typeof r === 'string').slice(0, 3)
    : [];
}

const GENERIC_DET =
  'No tengo una respuesta armada para eso. Puedo contarte del estado del sistema, los agentes, git, aprobaciones, energía, tests, arquitectura y archivos puntuales — preguntame por un archivo o carpeta y te doy vitales reales.';

/**
 * Motor determinista: intents sobre datos reales + herramientas de
 * análisis del repo. Devuelve null cuando ningún intent matchea —
 * en ese caso el chat cae al LLM (conversación libre) o al fallback.
 */
async function deterministicReply(
  message: string,
  state: CodeState,
  briefing: BriefingLite | null
): Promise<string | null> {
  const m = message.toLowerCase().trim();
  const sc = state.autonomous_sidecar;
  const agents = sc.agents ?? [];
  const failing = failingAgents(state);
  const dirty = state.git?.dirty_files ?? 0;
  const mood = overallMood(state);
  const reasons = verdictReasons(state);
  const pendingAppr = Array.isArray(briefing?.awaiting_approval) ? briefing.awaiting_approval : [];
  const apprCount = pendingAppr.length;

  // ── 1. Saludo ──────────────────────────────────────────────────────
  if (/^(hola|buenas|buen d[ií]a|buenas tardes|buenas noches|hey|qu[eé] tal|ey)\b/.test(m)) {
    return `¡Hola! ${cap(moodPhrase(mood))}. ¿Estado del sistema, agentes, git, aprobaciones, tests, energía o algún archivo en particular?`;
  }

  // ── 2. Capacidades ────────────────────────────────────────────────
  if (/qu[eé] pod[eé]s|ayuda|help|comandos|qu[eé] sab[eé]s|para qu[eé] serv/i.test(m)) {
    return 'Puedo contarte del estado del sistema, los agentes, git, aprobaciones pendientes, energía, predicciones, tests y la arquitectura — y si me nombrás un archivo o carpeta te doy vitales reales (líneas, funciones, TODOs, tamaño). También te digo qué agente conviene lanzar. Todo con datos, sin inventar.';
  }

  // ── 3. Archivo o carpeta mencionada → vitales reales ──────────────
  let pathMention = extractPathMention(m);
  // Directorio top-level suelto: "qué hay en landing-next" / "carpeta server".
  if (
    !pathMention &&
    /carpeta|directorio|dentro de|qu[eé] hay|lista|muestra|archivos? (de|en)|contenido de/i.test(m)
  ) {
    const files = await repoFiles();
    const tops = [...new Set(files.map((f) => f.split('/')[0] ?? ''))].filter((t) => t.length >= 4);
    const hit = tops.find((t) =>
      new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(m)
    );
    if (hit) pathMention = hit;
  }
  if (pathMention) {
    if (isSensitivePath(pathMention)) {
      return 'Ese archivo puede tener secretos — no lo leo. Pedime vitales de código, no de credenciales.';
    }
    const vit = await fileVitals(pathMention);
    if (vit) {
      if (vit.binary) {
        return `${vit.path} es binario o muy grande (${fmtBytes(vit.bytes)}) — no puedo leerlo como texto.`;
      }
      const deuda =
        vit.todos > 0 ? ` Ojo: ${vit.todos} marca(s) TODO/FIXME/HACK — deuda señalada.` : '';
      return (
        `${vit.path} — ${vit.language}, ${vit.lines} líneas (${fmtBytes(vit.bytes)}). ` +
        `${vit.functions} funciones, ${vit.classes} structs/clases/interfaces, ${vit.imports} imports/uses, ${vit.exports} exports.${deuda} ` +
        `Modificado ${vit.modified.slice(0, 10)}. Para análisis semántico profundo está el RepoInspectorAgent.`
      );
    }
    const dir = await dirSummary(pathMention, 1);
    if (dir) {
      const ext = dir.byExt.map(([e, c]) => `${e}×${c}`).join(', ');
      return (
        `${dir.path}/ — ${dir.files} archivos, ${dir.dirs} subcarpetas` +
        (ext ? `, extensiones: ${ext}` : '') +
        `. Ejemplos: ${dir.sample.slice(0, 4).join(', ')}.`
      );
    }
    // basename fuzzy: "avatarCode" → buscar en git ls-files
    const base = path.basename(pathMention);
    if (base.length >= 4) {
      const files = await repoFiles();
      const hits = files
        .filter((f) => path.basename(f).toLowerCase() === base.toLowerCase())
        .slice(0, 4);
      if (hits.length === 1 && hits[0]) {
        const vit2 = await fileVitals(hits[0]);
        if (vit2)
          return `No encontré "${pathMention}" tal cual, pero sí ${vit2.path} — ${vit2.language}, ${vit2.lines} líneas, ${vit2.functions} funciones, ${vit2.todos} TODOs.`;
      } else if (hits.length > 1) {
        return `"${pathMention}" no existe como tal, pero hay ${hits.length} candidatos: ${hits.join(', ')}.`;
      }
    }
    return `No encontré "${pathMention}" en el repo — pasame el path relativo al root (ej. server/routes/avatarCode.ts) o el nombre del archivo.`;
  }

  // ── 4. Agente mencionado → detalle del roster ─────────────────────
  const agentHit = agentMention(m, agents);
  if (agentHit) {
    const obj = agents.find((a) => (typeof a === 'string' ? a : a?.name) === agentHit) as
      { name?: string; status?: string } | string | undefined;
    const st = typeof obj === 'object' && obj ? obj.status : undefined;
    return (
      `${agentHit} está registrado en el sidecar :8084` +
      (st ? ` (status reportado: ${st})` : '') +
      '. Los agentes ejecutan tareas reales vía /api/v1/subagents/execute — tocá la llave y elijo el agente según el problema, o preguntame "cuándo conviene usarlo".'
    );
  }

  // ── 5. Aprobaciones pendientes ────────────────────────────────────
  if (/aprobaci|pendiente|autorizar|decidir|approval|cola/i.test(m)) {
    if (apprCount > 0) {
      const top = pendingAppr
        .slice(0, 3)
        .map((a) => `${a?.agent ?? '?'} → ${a?.action ?? '?'}${a?.risk ? ` [${a.risk}]` : ''}`)
        .join(' · ');
      return `Hay ${apprCount} aprobaciones pendientes: ${top}. Se deciden en el Pulso del dashboard o /admin/internal/repairs — yo no puedo aprobar solo, solo avisarte.`;
    }
    const v = sc.verdict as { pending_approvals?: number } | undefined;
    const n = v?.pending_approvals ?? 0;
    return n > 0
      ? `El verdict reporta ${n} aprobaciones pendientes — el briefing detallado no está disponible ahora.`
      : 'No hay aprobaciones pendientes — la cola está limpia.';
  }

  // ── 6. Energía / power governor ───────────────────────────────────
  if (/energ|power|dormid|consum|awake|suspend|bater/i.test(m)) {
    const power = sc.power as
      { mode?: string; services?: Array<{ state?: string; status?: string }> } | undefined;
    const svcs = Array.isArray(power?.services) ? power.services : [];
    const asleep = svcs.filter((s) =>
      /sleep|asleep|dormid/i.test(String(s.state ?? s.status ?? ''))
    ).length;
    const waking = svcs.filter((s) =>
      /wak|despert/i.test(String(s.state ?? s.status ?? ''))
    ).length;
    if (svcs.length === 0) {
      return `Power governor: ${power?.mode ?? 'sin datos'} — no pude leer el detalle de servicios ahora.`;
    }
    return (
      `Power governor en modo ${power?.mode ?? '?'}: ${asleep} servicios dormidos, ` +
      `${waking} despertando, ${svcs.length - asleep - waking} activos de ${svcs.length}. ` +
      'Dormir no es falla — es ahorro de energía; despiertan por demanda en ~1-2s.'
    );
  }

  // ── 7. Predicciones / aprendizaje ─────────────────────────────────
  if (
    /predic|forecast|accuracy|\bmae\b|aprendizaje|learn(ing)? loop|loop de aprendizaje|qu[eé] predice/i.test(
      m
    )
  ) {
    const up = state.prediction_sidecar.reachable;
    return (
      `Sidecar de predicción (:8087): ${up ? 'ONLINE — el loop predict→execute→learn está vivo' : 'CAÍDO — no está aprendiendo de nada'}. ` +
      (up
        ? 'Para validar accuracy está el PredictionValidationAgent; los agentes reportan success_rate y p50/p95/p99 en /api/v1/autonomous-rust/capacity.'
        : 'Levantarlo es prioridad — sin él el swarm vuela a ciegas.')
    );
  }

  // ── 8. Documentación / frescura ───────────────────────────────────
  if (/\bdocs?\b|documentaci|frescura|readme|md\b/i.test(m)) {
    const ops = briefing?.operations as Record<string, unknown> | undefined;
    const df = ops?.docs_freshness;
    if (df)
      return `Frescura de documentación según el briefing: ${JSON.stringify(df).slice(0, 300)}.`;
    return 'No tengo el detalle de docs_freshness en el briefing actual — el GuardianBriefingAgent lo reporta cada 6h.';
  }

  // ── 9. Variables de entorno / config ──────────────────────────────
  if (
    /\benv\b|variables? de entorno|secreto|\.env|configuraci[oó]n (del|de) (sistema|server|repo|proyecto|entorno)|env_drift/i.test(
      m
    )
  ) {
    const ops = briefing?.operations as Record<string, unknown> | undefined;
    const drift = ops?.env_drift;
    if (drift)
      return `Drift de variables de entorno según el briefing: ${JSON.stringify(drift).slice(0, 300)}.`;
    return 'No tengo env_drift en el briefing actual. Ojo: yo no leo archivos .env — tienen secretos.';
  }

  // ── 10. Wiring / conexiones ───────────────────────────────────────
  if (
    /wiring|cablead|integraci[oó]n|endpoint.*muert|hu[eé]rfan|conexiones? (del|entre) (servicios|sidecars|agentes|sistema)/i.test(
      m
    )
  ) {
    const ops = briefing?.operations as Record<string, unknown> | undefined;
    const wa = ops?.wiring_audit;
    if (wa) return `Wiring audit según el briefing: ${JSON.stringify(wa).slice(0, 300)}.`;
    return 'No tengo wiring_audit en el briefing actual — el WiringAuditAgent lo corre bajo demanda.';
  }

  // ── 11. Seguridad ─────────────────────────────────────────────────
  if (/seguridad|security|vulnerab|audit|guardian|riesgo/i.test(m)) {
    const riskAppr = pendingAppr.filter((a) => /destructive|process_control/.test(a.risk ?? ''));
    return (
      `Seguridad: ${sc.reachable ? 'el sidecar está vivo' : 'OJO, el sidecar está caído'} — ` +
      (riskAppr.length
        ? `${riskAppr.length} aprobaciones de riesgo alto esperando decisión humana (${riskAppr.map((a) => a.action ?? '?').join(', ')}). `
        : 'sin aprobaciones destructivas pendientes. ') +
      'El SecurityAgent y el GuardianBriefingAgent son los que vigilan esto.'
    );
  }

  // ── 12. Tests / cobertura ─────────────────────────────────────────
  if (
    /\btests?\b|pruebas? (de|unitarias|automatizadas|del)|cobertura|coverage|\bspecs?\b|pytest|vitest|jest/i.test(
      m
    )
  ) {
    const files = await repoFiles();
    const tests = files.filter(
      (f) => /\.(test|spec)\.[a-z]+$/i.test(f) || /(^|\/)tests?\//i.test(f)
    );
    const fe = tests.filter((f) => f.startsWith('landing-next/')).length;
    const sv = tests.filter((f) => f.startsWith('server/')).length;
    const rs = tests.filter((f) => /\.rs$/.test(f)).length;
    return (
      `Tests en el repo: ~${tests.length} archivos de test/spec — ${fe} frontend, ${sv} server, ${rs} Rust. ` +
      'Cobertura real no la tengo — eso lo mide OMNI-TEST (TestExecutionAgent) corriendo la suite. ' +
      '¿Querés que lo mande a correr un chequeo?'
    );
  }

  // ── 13. Performance ───────────────────────────────────────────────
  if (
    /performance|perf\b|optimiz|latencia|cuello de botella|bottleneck|rendimiento|est[aá] lent|muy lent|todo lent/i.test(
      m
    )
  ) {
    return (
      `Performance: el prediction sidecar ${state.prediction_sidecar.reachable ? 'está online y acumula métricas' : 'está CAÍDO'} — ` +
      'los agentes reportan success_rate y latencias p50/p95/p99 en /api/v1/autonomous-rust/capacity. ' +
      'Para optimización profunda está el ChronosAgent — tocá la llave y lo lanzo.'
    );
  }

  // ── 14. Arquitectura / estructura del repo ────────────────────────
  if (/arquitectura|estructura|organiz|monorepo|capas|m[oó]dulo|layout|carpetas?/i.test(m)) {
    const files = await repoFiles();
    if (files.length === 0) return 'No pude listar los archivos del repo ahora.';
    const byTop = new Map<string, number>();
    for (const f of files) {
      const top = f.includes('/') ? (f.split('/')[0] ?? '(root)') : '(root)';
      byTop.set(top, (byTop.get(top) ?? 0) + 1);
    }
    const top5 = [...byTop.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    return (
      `El repo tiene ${files.length} archivos trackeados. Por carpeta: ` +
      top5.map(([d, c]) => `${d} (${c})`).join(', ') +
      '. Estructura: landing-next (Next.js), server (Express), rust-* (sidecars), supabase, docs, scripts.'
    );
  }

  // ── 15. Oportunidades / mercado ───────────────────────────────────
  if (/oportunidad|mercado|estrategia|research|tendencia|producto/i.test(m)) {
    const ops = briefing as unknown as { opportunities?: unknown[] } | null;
    const opps = Array.isArray(ops?.opportunities) ? ops.opportunities : [];
    if (opps.length > 0) {
      return `El briefing lista ${opps.length} oportunidades/insights — la primera: ${JSON.stringify(opps[0]).slice(0, 220)}.`;
    }
    return 'El briefing actual no trae oportunidades — el GuardianBriefingAgent las genera con el ciclo de 6h.';
  }

  // ── 16. Lanzamiento / token ───────────────────────────────────────
  if (/lanzamiento|launch|token|\bBYE\b|\bBAI\b|staking|legal|mainnet/i.test(m)) {
    const blockers = briefing?.launch_gate?.blockers ?? [];
    return (
      `Launch gate: ${
        blockers.length === 0
          ? 'sin blockers reportados en el briefing'
          : `${blockers.length} blockers: ${blockers
              .slice(0, 3)
              .map((b) => JSON.stringify(b).slice(0, 120))
              .join(' · ')}`
      }. ` + 'El estado fino del launch gate vive en el briefing del Guardian.'
    );
  }

  // ── 17. Plan de acción multi-fuente ───────────────────────────────
  if (
    /plan de acci[oó]n|por d[oó]nde|qu[eé] hago|prioridades|roadmap|siguientes pasos|qu[eé] sigue|planific/i.test(
      m
    )
  ) {
    return planReply(state, briefing);
  }

  // ── 18. Deuda / mejorar — exige contexto de código para no secuestrar preguntas abiertas ──
  const mejoraAsk = /mejorar|consej|recomiend|deuda|optimiz|refactor|limpiar|arregl/i.test(m);
  const codeCtx =
    /c[oó]digo|repo|sistema|proyecto|archivo|m[oó]dulo|arquitectura|warning|test|bug|error|funci[oó]n|typescript|rust|next\.?js|express|deuda t[eé]cnica|performance|seguridad|servicio|agente|endpoint|api\b/i.test(
      m
    );
  if (mejoraAsk && codeCtx) {
    const steps = composeActionPlan(state, briefing);
    const top = briefing?.priority_items?.[0];
    if (top?.title || top?.detail) {
      return `Lo más urgente según el briefing: ${top.title ?? top.detail}. Hay ${briefing?.priority_items?.length ?? 0} pendientes en total. Si querés el plan completo, preguntame "qué hago primero".`;
    }
    if (steps.length > 0) {
      const first = steps[0];
      const second = steps[1];
      if (first) {
        return `Mi recomendación: ${first.text}${second ? ` Después: ${second.text}` : ''}`;
      }
    }
    return 'Sin urgencias detectadas — el sistema está sano. Si querés profundizar, el panel de deuda técnica del IDE o un WiringAuditAgent te dan el próximo paso.';
  }

  // ── 18. Git ───────────────────────────────────────────────────────
  if (
    /\bgit\b|commit|branch|rama|sucio|diff|working tree|sin commitear|qu[eé] cambi|cambios? (recientes|en el repo|de git|sin commitear)/i.test(
      m
    )
  ) {
    if (!state.git) return 'No pude leer git ahora mismo.';
    return `Rama ${state.git.branch ?? '?'} — ${dirty} archivos sin commitear. Último commit: ${state.git.last_commit ?? '?'}.`;
  }

  // ── 20. Urgencia / qué atender primero ────────────────────────────
  if (/urgente|alerta|cr[ií]tico|prioridad|qu[eé] hago primero|atenci[oó]n/i.test(m)) {
    return planReply(state, briefing);
  }

  // ── 20. Briefing / resumen ────────────────────────────────────────
  if (
    /briefing|reporte (del|de)|panorama|cu[eé]ntame todo|resumen (del sistema|del proyecto|del repo|de hoy|general|del estado|de la semana)/i.test(
      m
    )
  ) {
    if (!briefing)
      return 'No hay briefing disponible ahora — el GuardianBriefingAgent lo genera cada 6 horas.';
    const top = briefing.priority_items?.[0];
    const na = briefing.next_actions?.[0];
    return (
      `${briefing.headline ?? briefing.status ?? 'Briefing sin headline'}` +
      (top?.title || top?.detail ? ` Lo más urgente: ${top.title ?? top.detail}.` : '') +
      (na?.action || na?.detail ? ` Próximo paso sugerido: ${na.action ?? na.detail}.` : '')
    );
  }

  // ── 21. Actuar ────────────────────────────────────────────────────
  if (/actuar|hac[eé]|ejecut|corr[eé]|lanza/i.test(m) || (/analiz|revis[aá]/i.test(m) && codeCtx)) {
    if (!sc.reachable)
      return 'No puedo actuar: el sidecar de agentes está caído. Primero hay que levantarlo.';
    if (failing.length > 0)
      return `Te sugiero revisar ${failing[0]} primero — está reportando fallos. Tocá la llave y elijo el agente correcto.`;
    if (dirty > 30)
      return `Te sugiero un AutoRepairAgent para revisar esos ${dirty} archivos sin commitear. Tocá la llave y te confirmo antes de lanzar.`;
    return 'Todo se ve sano. Si querés igual, tocá la llave y lanzo un chequeo genérico.';
  }

  // ── 22. Voz / LLM ─────────────────────────────────────────────────
  if (/voz|hablar|llm|modelo|ollama|mudo/i.test(m)) {
    const up = state.llm_sidecar ? state.llm_sidecar.reachable : true;
    return `Mi voz depende del LLM sidecar (:8092), que está ${up ? 'online' : 'CAÍDO — estoy mudo hasta que vuelva'}. Modelo actual: ${MODEL} (${LLM_DISABLED ? 'voz determinista, sin LLM' : 'narración por modelo + respuestas deterministas instantáneas para intents conocidos'}).`;
  }

  // ── 23. Roster de agentes ─────────────────────────────────────────
  if (/agente|subagent|roster|qui[eé]nes trabajan|ej[eé]rcito|swarm/i.test(m)) {
    return (
      `${agents.length} agentes registrados` +
      (failing.length ? ` — reportando fallos: ${failing.join(', ')}` : '') +
      '. Si me nombrás uno te cuento qué hace; el roster completo está en /api/v1/subagents/list.'
    );
  }

  // ── 24. Estado general (catch-all de estado) ─────────────────────
  if (
    /c[oó]mo est[aá]|estado (del|de la|de|general|actual)|salud|status|sistema (est[aá]|anda|va|sigue)|todo bien|qu[eé] tal (el|la) (sistema|proyecto|repo)|c[oó]mo va (todo|el sistema|el proyecto|el repo|la cosa)|qu[eé] pasa con/i.test(
      m
    )
  ) {
    const parts = [
      `${cap(moodPhrase(mood))}.`,
      `Sidecar de agentes: ${sc.reachable ? `online, ${agents.length} registrados` : 'CAÍDO'}.`,
      `Predicción: ${state.prediction_sidecar.reachable ? 'online' : 'offline'}.`,
      `LLM/voz: ${(state.llm_sidecar?.reachable ?? true) ? 'online' : 'offline'}.`,
      state.git ? `Git: ${dirty} archivos sin commitear en ${state.git.branch ?? '?'}.` : '',
    ].filter(Boolean);
    if (failing.length) parts.push(`Fallando: ${failing.join(', ')}.`);
    if (reasons.length) parts.push(`Razones del verdict: ${reasons.join(' · ')}.`);
    if (briefing?.headline && briefing.status !== 'ok') parts.push(briefing.headline);
    return parts.join(' ');
  }

  return null;
}

// ─── Planificador multi-fuente ────────────────────────────────────────
// Compone un plan de acción ordenado cruzando TODAS las fuentes:
// infraestructura caída > veredicto > aprobaciones > agentes fallando
// > sidecars auxiliares > launch gate > higiene git > briefing.
// Cada paso lleva su razón — el avatar "razona" con datos, no templates.

interface PlanStep {
  rank: number;
  text: string;
  /** true = un agente puede ejecutarlo vía /subagents/execute. */
  executable: boolean;
  agent_name?: string;
  description?: string;
  /** A dónde ir si el paso es manual (decisión humana). */
  hint?: string;
}

function composeActionPlan(state: CodeState, briefing: BriefingLite | null): PlanStep[] {
  const steps: PlanStep[] = [];
  const sc = state.autonomous_sidecar;
  const failing = failingAgents(state);
  const dirty = state.git?.dirty_files ?? 0;
  const appr = Array.isArray(briefing?.awaiting_approval) ? briefing.awaiting_approval : [];
  const reasons = verdictReasons(state);
  const blockers = briefing?.launch_gate?.blockers ?? [];
  const prios = Array.isArray(briefing?.priority_items) ? briefing.priority_items : [];
  const topPrio = prios[0];

  if (!sc.reachable) {
    steps.push({
      rank: 0,
      executable: true,
      agent_name: 'ServiceGuardianAgent',
      description:
        'El sidecar autónomo (:8084) no responde. Diagnosticar la causa y proponer recuperación.',
      text: 'Primero levantar el sidecar de agentes :8084 — sin él no hay swarm, aprobaciones ni ejecución.',
    });
  }
  if (verdictLevel(state) === 2) {
    steps.push({
      rank: 1,
      executable: true,
      agent_name: 'WiringAuditAgent',
      description: `El veredicto del sistema está en rojo${reasons.length ? ` (${reasons.join(' · ')})` : ''}. Correr auditoría de wiring completa y reportar los cortes.`,
      text: `Resolver el verdict en rojo${reasons.length ? ` (${reasons[0]})` : ''} — auditoría de wiring primero.`,
    });
  }
  const riskAppr = appr.filter((a) => /destructive|process_control/.test(a?.risk ?? ''));
  if (riskAppr.length > 0) {
    steps.push({
      rank: 2,
      executable: false,
      hint: '/admin/internal/repairs',
      text: `Decidir ${riskAppr.length} aprobaciones de riesgo alto (${riskAppr
        .slice(0, 3)
        .map((a) => a?.agent ?? '?')
        .join(', ')}) en el Pulso o /admin/internal/repairs — eso sí o sí es decisión humana.`,
    });
  } else if (appr.length > 0) {
    steps.push({
      rank: 3,
      executable: false,
      hint: '/dashboard/system',
      text: `Revisar ${appr.length} aprobaciones pendientes en el Pulso del dashboard.`,
    });
  }
  if (failing.length > 0) {
    steps.push({
      rank: 4,
      executable: true,
      agent_name: 'ServiceGuardianAgent',
      description: `Agentes reportando fallos: ${failing.join(', ')}. Diagnosticar causa raíz y proponer fix.`,
      text: `Investigar agentes fallando: ${failing.join(', ')} — si son varios, un WiringAuditAgent ayuda a ver si es el cableado.`,
    });
  }
  if (!state.prediction_sidecar.reachable) {
    steps.push({
      rank: 5,
      executable: true,
      agent_name: 'PredictionValidationAgent',
      description:
        'El sidecar de predicción (:8087) está offline. Verificar su estado y el loop predict→execute→learn.',
      text: 'Levantar el sidecar de predicción :8087 — el swarm está ejecutando sin aprender.',
    });
  }
  if (state.llm_sidecar && !state.llm_sidecar.reachable) {
    steps.push({
      rank: 6,
      executable: true,
      agent_name: 'UptimeSentryAgent',
      description:
        'El LLM sidecar (:8092) no responde — el avatar y el concierge quedan mudos. Diagnosticar y proponer fix.',
      text: 'Levantar el LLM sidecar :8092 — el avatar está mudo hasta que vuelva.',
    });
  }
  if (blockers.length > 0) {
    steps.push({
      rank: 7,
      executable: false,
      hint: '/dashboard/system',
      text: `Atender ${blockers.length} blocker(s) del launch gate ($BYE) — es lo que separa al sistema del lanzamiento.`,
    });
  }
  if (dirty > 30) {
    steps.push({
      rank: 8,
      executable: true,
      agent_name: 'AutoRepairAgent',
      description: `Hay ${dirty} archivos sin commitear en el working tree. Revisar si hay cambios rotos o inconsistentes y proponer limpieza segura.`,
      text: `Ordenar el working tree: ${dirty} archivos sin commitear — commitear o revisar antes de seguir sumando cambios.`,
    });
  }
  if (topPrio && (topPrio.title || topPrio.detail)) {
    steps.push({
      rank: 9,
      executable: true,
      agent_name: 'GuardianBriefingAgent',
      description: `Profundizar en la prioridad del briefing del guardian: ${topPrio.title ?? topPrio.detail}. Reportar pasos concretos.`,
      text: `Briefing del Guardian: ${topPrio.title ?? topPrio.detail}.`,
    });
  }
  return steps.sort((a, b) => a.rank - b.rank).slice(0, 5);
}

function planReply(state: CodeState, briefing: BriefingLite | null): string {
  const steps = composeActionPlan(state, briefing);
  if (steps.length === 0) {
    return 'Todo verde: sidecars online, verdict limpio, sin aprobaciones ni agentes fallando, git ordenado. No hay plan que armar — el sistema está sano.';
  }
  const list = steps.map((s, i) => `${i + 1}) ${s.text}`).join(' ');
  return `Plan de acción, en orden: ${list}`;
}

/** Emite el texto como NDJSON protocolo Ollama (una oración por línea)
 *  para que el frontend haga TTS por oración igual que con el LLM. */
function emitNdjson(res: express.Response, text: string): void {
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  const sentences = text.match(/[^.!?…]+[.!?…]+["')\]]*\s*|[^.!?…]+$/g) ?? [text];
  for (const s of sentences) {
    const piece = s.trim();
    if (!piece) continue;
    res.write(JSON.stringify({ message: { content: piece + ' ' }, done: false }) + '\n');
  }
  res.write(JSON.stringify({ done: true }) + '\n');
  res.end();
}

router.get('/state', async (_req, res) => {
  try {
    res.json(await collectCodeState());
  } catch (error) {
    res.status(500).json({ error: 'Failed to collect code state' });
  }
});

/**
 * GET /api/v1/avatar/plan — plan de acción estructurado.
 * Cada paso: {rank, text, executable, agent_name?, description?, hint?}.
 * executable=true → el frontend puede lanzarlo vía /subagents/execute;
 * executable=false → decisión humana (hint apunta a dónde ir).
 */
router.get('/plan', async (_req, res) => {
  try {
    const state = await collectCodeState();
    const briefing = await fetchBriefing();
    res.json({
      steps: composeActionPlan(state, briefing),
      captured_at: state.captured_at,
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to compose action plan' });
  }
});

// ─── Auto-ejecución autónoma ──────────────────────────────────────────
// POST /api/v1/avatar/auto-execute — el avatar ejecuta SOLO las etapas
// del plan cuyo agente tenga write_scope read_only o delegates_http
// (según /api/v1/subagents/contracts del sidecar). Los agentes
// service_control (ServiceGuardianAgent, UptimeSentryAgent) y
// workspace_write (PatchAgent, WarningCleanerAgent) quedan detrás del
// botón 🔧 con confirmación humana — reiniciar servicios o escribir
// código no se auto-dispara.
//
// Guardas: dedup por firma del plan (no repite el mismo paso si el
// estado no cambió), cooldown entre ejecuciones y tope de pasos por
// firma. Si el sidecar no responde, no ejecuta nada.

const AUTO_SAFE_SCOPES = new Set(['read_only', 'delegates_http']);
const AUTO_EXEC_COOLDOWN_MS = 8 * 60_000;
const AUTO_EXEC_MAX_PER_PLAN = 3;
const CONTRACTS_TTL_MS = 5 * 60_000;

// Fallback si /contracts no responde: scopes verificados a mano el
// 2026-11-24 contra el sidecar vivo.
const AUTO_SAFE_FALLBACK = new Set([
  'PredictionValidationAgent',
  'WiringAuditAgent',
  'GuardianBriefingAgent',
  'AutoRepairAgent',
  'RepoInspectorAgent',
  'DebtTrackerAgent',
]);

let contractsCache: { at: number; scopes: Map<string, string> } | null = null;

async function agentWriteScopes(): Promise<Map<string, string>> {
  if (contractsCache && Date.now() - contractsCache.at < CONTRACTS_TTL_MS) {
    return contractsCache.scopes;
  }
  try {
    const r = await axios.get(`${SIDECAR_URL()}/api/v1/subagents/contracts`, {
      timeout: 4_000,
      headers: {
        ...(process.env.SIDECAR_API_KEY && { 'x-sidecar-key': process.env.SIDECAR_API_KEY }),
      },
    });
    const list = Array.isArray(r.data?.contracts) ? r.data.contracts : [];
    const scopes = new Map<string, string>();
    for (const c of list) {
      if (c?.agent && typeof c.write_scope === 'string') scopes.set(c.agent, c.write_scope);
    }
    if (scopes.size > 0) {
      contractsCache = { at: Date.now(), scopes };
      return scopes;
    }
  } catch {
    // sidecar caído o endpoint viejo → fallback manual
  }
  return new Map();
}

function isAutoSafeAgent(agent: string, scopes: Map<string, string>): boolean {
  const scope = scopes.get(agent);
  if (scope) return AUTO_SAFE_SCOPES.has(scope);
  return AUTO_SAFE_FALLBACK.has(agent);
}

interface AutoExecState {
  planSig: string;
  done: Set<string>;
  lastRunAt: number;
}
const autoExec: AutoExecState = { planSig: '', done: new Set(), lastRunAt: 0 };

// Cliente con timeout largo — los agentes pueden tardar minutos.
const agentExecClient = axios.create({
  timeout: 120_000,
  headers: {
    ...(process.env.SIDECAR_API_KEY && { 'x-sidecar-key': process.env.SIDECAR_API_KEY }),
    ...agentVcHeaders(),
  },
});

router.post('/auto-execute', async (req, res) => {
  try {
    // El cliente declara su modo de autonomía; solo 'autopilot' autoriza
    // ejecución automática. Otros clientes que no manden el campo siguen
    // funcionando (default histórico = autopilot).
    const autonomy = (req.body as { autonomy?: string } | undefined)?.autonomy;
    if (autonomy && autonomy !== 'autopilot') {
      res.json({ executed: false, reason: `autonomy_${autonomy}` });
      return;
    }
    if (Date.now() - autoExec.lastRunAt < AUTO_EXEC_COOLDOWN_MS) {
      res.json({ executed: false, reason: 'cooldown' });
      return;
    }
    const state = await collectCodeState();
    const briefing = await fetchBriefing();
    const steps = composeActionPlan(state, briefing);
    const sig = steps.map((s) => s.text).join('|');
    if (sig !== autoExec.planSig) {
      autoExec.planSig = sig;
      autoExec.done = new Set();
    }
    const scopes = await agentWriteScopes();

    const next = steps.find(
      (s) =>
        s.executable &&
        s.agent_name &&
        isAutoSafeAgent(s.agent_name, scopes) &&
        !autoExec.done.has(s.text)
    );
    if (!next) {
      const pending = steps.filter(
        (s) => s.executable && s.agent_name && !autoExec.done.has(s.text)
      );
      res.json({
        executed: false,
        reason: pending.length ? 'only_manual_steps' : 'plan_done',
      });
      return;
    }
    if (autoExec.done.size >= AUTO_EXEC_MAX_PER_PLAN) {
      res.json({ executed: false, reason: 'plan_budget' });
      return;
    }

    autoExec.lastRunAt = Date.now();
    autoExec.done.add(next.text);
    const stage = steps.indexOf(next) + 1;
    // BYEGlyph: esta vía bypasea el proxy /subagents/execute (va directo al
    // sidecar), así que la credencial se emite y quema localmente — una
    // delegación = un intento, con audit trail. glyph_id va en la respuesta.
    let delegationGlyphId: string | undefined;
    try {
      const issued = await issueGlyph({
        kind: 'delegation',
        scope: 'subagents:execute',
        summary: `avatar auto-exec: ${next.agent_name} — ${next.text.slice(0, 100)}`,
        payload: {
          agent_name: next.agent_name,
          stage,
          plan_sig: sig.slice(0, 64),
          nonce: randomUUID(),
        },
        ttlSeconds: 15 * 60,
      });
      const burn = await consumeGlyph(issued.glyph, `avatar:auto-execute:${next.agent_name}`);
      if (burn.consumed) delegationGlyphId = issued.claims.id;
    } catch (e) {
      console.warn('[Glyph] auto-exec delegation glyph failed:', e);
    }
    try {
      const r = await agentExecClient.post(`${SIDECAR_URL()}/api/v1/autonomous/execute`, {
        agent_name: next.agent_name,
        description: next.description,
        priority: 1,
      });
      const data = r.data ?? {};
      const raw = typeof data.result === 'string' ? data.result : JSON.stringify(data.result ?? '');
      const summary = raw && raw !== '{}' && raw !== 'null' ? raw.slice(0, 350) : 'sin detalle';
      const remaining = steps.filter(
        (s) =>
          s.executable &&
          s.agent_name &&
          isAutoSafeAgent(s.agent_name, scopes) &&
          !autoExec.done.has(s.text)
      ).length;
      res.json({
        executed: true,
        ok: data.success !== false,
        agent_name: data.subagent_name ?? next.agent_name,
        stage: `${stage}/${steps.length}`,
        delegation_glyph_id: delegationGlyphId,
        summary,
        remaining,
        text:
          `Auto-ejecuté etapa ${stage}/${steps.length} — ${data.subagent_name ?? next.agent_name}: ${summary}` +
          (remaining > 0 ? ` (quedan ${remaining} automáticas)` : ''),
      });
    } catch (error) {
      res.json({
        executed: true,
        ok: false,
        agent_name: next.agent_name,
        stage: `${stage}/${steps.length}`,
        text: `Intenté la etapa ${stage} (${next.agent_name}) pero el agente falló: ${
          error instanceof Error ? error.message : 'error desconocido'
        }. Lo reintento en el próximo ciclo o lo hacés con la llave 🔧.`,
      });
    }
  } catch (error) {
    res.status(500).json({ error: 'auto-execute failed' });
  }
});

/**
 * GET /api/v1/avatar/briefing — último briefing del GuardianBriefingAgent
 * (se autogenera cada 6h en el sidecar y persiste en
 * .agents/guardian/briefing-latest.json). Proxy server-side con
 * x-sidecar-key; el frontend lo usa para la voz proactiva del avatar.
 */
router.get('/briefing', async (_req, res) => {
  try {
    const r = await sidecarClient.get(`${SIDECAR_URL()}/api/v1/subagents/guardian/briefing`, {
      timeout: 5_000,
    });
    res.json(r.data);
  } catch (error) {
    res.status(502).json({
      error: 'guardian briefing unavailable',
      detail: error instanceof Error ? error.message : 'fetch failed',
    });
  }
});

interface ChatHistoryTurn {
  role: string;
  content: string;
}

router.post('/chat', async (req, res) => {
  try {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message) {
      res.status(400).json({ error: 'message is required' });
      return;
    }
    const page = typeof req.body?.page === 'string' ? req.body.page : undefined;
    const history: ChatHistoryTurn[] = Array.isArray(req.body?.history)
      ? req.body.history
          .filter(
            (t: unknown): t is ChatHistoryTurn =>
              typeof t === 'object' &&
              t !== null &&
              ['user', 'assistant'].includes((t as ChatHistoryTurn).role) &&
              typeof (t as ChatHistoryTurn).content === 'string'
          )
          .slice(-8)
      : [];

    const state = await collectCodeState();
    const stateText = summarizeForPrompt(state);

    const userContent =
      `${message}` + (page ? `\n(página/contexto desde donde pregunta: ${page})` : '');

    const messages = [
      {
        role: 'system',
        content: `${SYSTEM_PROMPT}\n\nESTADO DEL SISTEMA (relevado ahora):\n${stateText}`,
      },
      ...history.map((t) => ({ role: t.role, content: t.content.slice(0, 1000) })),
      { role: 'user', content: userContent },
    ];

    const wantStream = req.body?.stream === true;

    // Motor determinista: intents sobre datos reales + herramientas de
    // análisis del repo (vitest de archivos, árbol, roster de agentes).
    // Corre SIEMPRE primero — si matchea, responde instantáneo sin LLM.
    // AVATAR_CODE_LLM=off o body.deterministic=true lo fuerzan aunque
    // no haya match (cae al GENERIC_DET). Si no matchea y el LLM está
    // habilitado, sigue el camino del modelo para conversación libre.
    const briefing = await fetchBriefing();
    const det = await deterministicReply(message, state, briefing).catch(() => null);
    const wantDet = LLM_DISABLED || req.body?.deterministic === true;
    if (wantDet || det) {
      const reply = det ?? GENERIC_DET;
      if (wantStream) {
        emitNdjson(res, reply);
        return;
      }
      res.json({
        reply,
        model: 'deterministic',
        mode: wantDet ? 'deterministic' : 'deterministic_fastpath',
        state_captured_at: state.captured_at,
      });
      return;
    }

    if (wantStream) {
      // Proxy NDJSON crudo: el frontend parsea el protocolo Ollama
      // ({message:{content}, done}) igual que /api/llm/chat.
      try {
        const upstream = await fetch(`${LLM_URL}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: MODEL,
            stream: true,
            keep_alive: '30m',
            messages,
            options: { temperature: 0.5, num_predict: 160, num_ctx: 4096, repeat_penalty: 1.15 },
          }),
          signal: AbortSignal.timeout(120_000),
        });
        if (!upstream.ok || !upstream.body) {
          res.status(502).json({ error: 'llm sidecar stream unavailable' });
          return;
        }
        res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('X-Accel-Buffering', 'no');
        const reader = upstream.body.getReader();
        const decoder = new TextDecoder();
        req.on('close', () => {
          void reader.cancel().catch(() => {});
        });
        try {
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            res.write(decoder.decode(value, { stream: true }));
          }
          res.write(decoder.decode());
        } finally {
          res.end();
        }
        return;
      } catch (error) {
        console.error('Avatar code chat stream error:', error);
        res.status(502).json({ error: 'llm sidecar stream failed' });
        return;
      }
    }

    const llmRes = await axios.post(
      `${LLM_URL}/api/chat`,
      {
        model: MODEL,
        stream: false,
        keep_alive: '30m',
        messages,
        options: { temperature: 0.5, num_predict: 160, num_ctx: 4096, repeat_penalty: 1.15 },
      },
      { timeout: CHAT_TIMEOUT_MS }
    );

    const data = llmRes.data as { message?: { content?: string }; response?: string };
    const reply =
      typeof data?.message?.content === 'string' && data.message.content.trim()
        ? data.message.content.trim()
        : typeof data?.response === 'string' && data.response.trim()
          ? data.response.trim()
          : 'Estoy con la cabeza en otro lado. Probá de nuevo.';

    res.json({ reply, model: MODEL, state_captured_at: state.captured_at });
  } catch (error) {
    console.error('Avatar code chat error:', error);
    // Si el LLM sidecar no responde, el avatar NO se queda mudo:
    // cae al motor determinista con los mismos datos reales.
    try {
      const fallbackMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      if (fallbackMessage) {
        const briefing = await fetchBriefing();
        const reply =
          (await deterministicReply(fallbackMessage, await collectCodeState(), briefing).catch(
            () => null
          )) ?? GENERIC_DET;
        if (req.body?.stream === true) {
          emitNdjson(res, reply);
          return;
        }
        res.json({
          reply,
          model: 'deterministic',
          mode: 'deterministic_fallback',
          state_captured_at: new Date().toISOString(),
        });
        return;
      }
    } catch {
      /* noop */
    }
    res.status(502).json({
      error: 'Code avatar backend unavailable',
      reply: 'No pude conectarme con el sistema ahora. Revisá que los sidecars estén levantados.',
    });
  }
});

export default router;
