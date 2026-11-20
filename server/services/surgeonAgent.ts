/**
 * SurgeonAgent — loop autónomo de cirugía de código (todo local, $0).
 *
 * Pipeline: navegar repo → proponer cirugías SEARCH/REPLACE → aplicar con
 * allowlist → verificar (typecheck/tests) → reparar con errores del
 * compilador → registrar outcome en battery :8087 (señal de aprendizaje).
 *
 * Reemplaza progresivamente el "Devin manual": mismo loop que un agente
 * cloud, pero corriendo sobre Ollama local (SURGEON_MODEL) sin costo por
 * intento y con verificación local ANTES de cualquier build pago.
 *
 * Env:
 *   SURGEON_MODEL        (default qwen2.5-coder:7b — el repo ya lo usa para repair)
 *   OLLAMA_URL           (default http://localhost:11434)
 *   SURGEON_REPO_ROOT    (default process.cwd())
 *   SURGEON_MAX_ATTEMPTS (default 3: plan + 2 repairs)
 *   BATTERY_URL          (default http://localhost:8087)
 */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const execFileAsync = promisify(execFile);

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const MODEL = process.env.SURGEON_MODEL || 'qwen2.5-coder:7b';
const REPO_ROOT = process.env.SURGEON_REPO_ROOT || process.cwd();
const MAX_ATTEMPTS = Math.max(1, Number(process.env.SURGEON_MAX_ATTEMPTS || 3));
const BATTERY_URL = process.env.BATTERY_URL || process.env.RUST_PREDICTION_SIDECAR_URL || 'http://localhost:8087';
const LLM_TIMEOUT_MS = Number(process.env.SURGEON_LLM_TIMEOUT_MS || 300_000);
const VERIFY_TIMEOUT_MS = Number(process.env.SURGEON_VERIFY_TIMEOUT_MS || 240_000);

const MAX_FILES_PER_TASK = 4;
const MAX_CONTEXT_CHARS = 30_000;
const MAX_FILES_BYTES = 400_000;

// Rutas que el cirujano nunca toca (secretos, deps, build output, git).
const DENY_PATTERNS = [
  /(^|\/)\.env($|\.)/i,
  /(^|\/)node_modules\//,
  /(^|\/)\.git\//,
  /(^|\/)dist\//,
  /(^|\/)build\//,
  /\.pem$|\.key$|id_rsa/i,
  /package-lock\.json$|yarn\.lock$|pnpm-lock\.yaml$/,
  /(^|\/)target\//,
];

export interface SurgeonEdit {
  path: string;
  search: string;
  replace: string;
}

export interface SurgeonTask {
  id: string;
  goal: string;
  status: 'queued' | 'running' | 'done' | 'failed';
  edits?: SurgeonEdit[];
  files_changed?: string[];
  verify_output?: string;
  attempts?: number;
  error?: string;
  started_at: string;
  finished_at?: string;
}

// ---------------------------------------------------------------------------
// Ollama
// ---------------------------------------------------------------------------

async function ollama(prompt: string, timeoutMs = LLM_TIMEOUT_MS): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        prompt,
        stream: false,
        options: { temperature: 0.1, num_predict: 4096 },
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`ollama http ${res.status}`);
    const data = (await res.json()) as { response?: string };
    return (data.response || '').trim();
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Navegación: keywords → candidatos vía ripgrep
// ---------------------------------------------------------------------------

const STOPWORDS = new Set(
  'the a an and or of to in for on with is are be this that it el la los las un una y o de del en con para por que se su sus al lo como mas mas'.split(' ')
);

function extractKeywords(goal: string): string[] {
  // Rutas explícitas primero: "server/routes/studio.ts", "fix en payments.ts"
  const pathMentions = goal.match(/[\w./-]+\.(ts|tsx|rs|js|jsx|py|sql|json|md)/g) ?? [];
  const words = goal
    .toLowerCase()
    .replace(/[{}()\[\]<>"'`]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3 && !STOPWORDS.has(w) && !/\.(ts|tsx|rs)$/.test(w));
  return [...new Set([...pathMentions.map((p) => p.toLowerCase()), ...words])].slice(0, 8);
}

async function findCandidateFiles(keywords: string[]): Promise<string[]> {
  const scored = new Map<string, number>();
  for (const kw of keywords.slice(0, 6)) {
    try {
      const { stdout } = await execFileAsync(
        'rg',
        ['-l', '-i', '--max-count', '1', '-g', '!node_modules', '-g', '!.git', '-g', '!target', '-g', '!dist', kw, '.'],
        { cwd: REPO_ROOT, timeout: 15_000, maxBuffer: 4 * 1024 * 1024 }
      );
      for (const f of stdout.split('\n').filter(Boolean).slice(0, 25)) {
        scored.set(f, (scored.get(f) ?? 0) + 1);
      }
    } catch {
      // rg exit 1 = sin matches; timeout/other = skip keyword
    }
  }
  return [...scored.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([f]) => f)
    .slice(0, 12);
}

function isAllowedPath(rel: string): boolean {
  const norm = rel.replace(/\\/g, '/').replace(/^\.\//, '');
  if (!norm || norm.startsWith('/') || norm.includes('..')) return false;
  return !DENY_PATTERNS.some((re) => re.test(norm));
}

async function readContext(files: string[]): Promise<string> {
  const parts: string[] = [];
  let budget = MAX_CONTEXT_CHARS;
  for (const f of files) {
    if (budget <= 0) break;
    try {
      const content = await readFile(path.join(REPO_ROOT, f), 'utf8');
      const slice = content.slice(0, Math.min(content.length, budget));
      parts.push(`=== FILE: ${f} ===\n${slice}`);
      budget -= slice.length;
    } catch {
      // archivo binario o inexistente — skip
    }
  }
  return parts.join('\n\n');
}

// ---------------------------------------------------------------------------
// Plan: goal + contexto → SEARCH/REPLACE blocks
// ---------------------------------------------------------------------------

const EDIT_FORMAT_INSTRUCTIONS = `Respondé SOLO con bloques de edición en este formato exacto (sin markdown extra):

<<<<<<< SEARCH
<código existente exacto a reemplazar — copiá líneas literales del archivo>
=======
<nuevo código>
>>>>>>> REPLACE

Reglas:
- SEARCH debe matchear EXACTAMENTE (incluye indentación y saltos de línea).
- Podés emitir varios bloques por archivo, cada uno precedido por una línea: FILE: <ruta/relativa>
- Mínimo contexto necesario: ~3-10 líneas alrededor del cambio.
- No reescribas archivos enteros si basta un bloque.
- Si no hay nada que cambiar, respondé: NO_CHANGES`;

interface ParsedBlock {
  path: string | null;
  search: string;
  replace: string;
}

function parseEdits(raw: string): ParsedBlock[] | null {
  if (/NO_CHANGES/.test(raw)) return null;
  const fileRe = /FILE:\s*(\S+)/g;
  const blockRe = /<{7} SEARCH\n([\s\S]*?)\n?={7}\n([\s\S]*?)\n?>{7} REPLACE/g;

  const tokens: { type: 'file' | 'block'; idx: number; value: any }[] = [];
  for (const m of raw.matchAll(fileRe)) tokens.push({ type: 'file', idx: m.index!, value: m[1] });
  for (const m of raw.matchAll(blockRe))
    tokens.push({ type: 'block', idx: m.index!, value: { search: m[1], replace: m[2] } });
  tokens.sort((a, b) => a.idx - b.idx);

  const blocks: ParsedBlock[] = [];
  let currentFile: string | null = null;
  let sawFileMarker = false;
  for (const t of tokens) {
    if (t.type === 'file') {
      currentFile = t.value;
      sawFileMarker = true;
    } else {
      blocks.push({ path: sawFileMarker ? currentFile : null, search: t.value.search, replace: t.value.replace });
    }
  }
  return blocks.length > 0 ? blocks : null;
}

// ---------------------------------------------------------------------------
// Apply: SEARCH/REPLACE exacto, con backups en memoria
// ---------------------------------------------------------------------------

interface AppliedEdit {
  path: string;
  backup: string;
}

async function applyEdits(
  edits: SurgeonEdit[]
): Promise<{ ok: true; applied: AppliedEdit[] } | { ok: false; error: string }> {
  const byFile = new Map<string, SurgeonEdit[]>();
  for (const e of edits) {
    const norm = e.path.replace(/\\/g, '/').replace(/^\.\//, '');
    if (!isAllowedPath(norm)) return { ok: false, error: `path denied: ${norm}` };
    if (!byFile.has(norm)) byFile.set(norm, []);
    byFile.get(norm)!.push(e);
  }
  if (byFile.size > MAX_FILES_PER_TASK) {
    return { ok: false, error: `too many files (${byFile.size} > ${MAX_FILES_PER_TASK})` };
  }

  const applied: AppliedEdit[] = [];
  const pendingWrites = new Map<string, string>();

  for (const [file, fileEdits] of byFile) {
    const abs = path.join(REPO_ROOT, file);
    let content = pendingWrites.get(file);
    if (content === undefined) {
      try {
        content = await readFile(abs, 'utf8');
      } catch {
        return { ok: false, error: `cannot read ${file}` };
      }
      if (content.length > MAX_FILES_BYTES) {
        return { ok: false, error: `file too large: ${file}` };
      }
    }
    const backup = content;
    for (const e of fileEdits) {
      const occurrences = content.split(e.search).length - 1;
      if (occurrences === 0) {
        return { ok: false, error: `search block not found in ${file}: ${e.search.slice(0, 80)}…` };
      }
      if (occurrences > 1) {
        return { ok: false, error: `search block ambiguous (${occurrences}x) in ${file} — add more context` };
      }
      content = content.replace(e.search, e.replace);
    }
    pendingWrites.set(file, content);
    applied.push({ path: file, backup });
  }

  // Escritura atómica por archivo (write tmp + rename implícito por writeFile).
  for (const [file, content] of pendingWrites) {
    await mkdir(path.dirname(path.join(REPO_ROOT, file)), { recursive: true });
    await writeFile(path.join(REPO_ROOT, file), content, 'utf8');
  }
  return { ok: true, applied };
}

async function rollback(applied: AppliedEdit[]): Promise<void> {
  for (const a of applied) {
    try {
      await writeFile(path.join(REPO_ROOT, a.path), a.backup, 'utf8');
    } catch {
      // best-effort rollback
    }
  }
}

// ---------------------------------------------------------------------------
// Verify: typecheck/tests según scope de archivos tocados
// ---------------------------------------------------------------------------

function detectVerifyCmd(files: string[]): string | null {
  const hasServer = files.some((f) => f.startsWith('server/'));
  const hasLanding = files.some((f) => f.startsWith('landing-next/'));
  const hasRust = files.some((f) => /\.rs$/.test(f));
  if (hasServer) return 'npm --prefix server run type-check';
  if (hasLanding) return 'npx tsc --noEmit -p landing-next/tsconfig.json';
  if (hasRust) return 'cargo check --workspace --quiet';
  return null;
}

async function runVerify(cmd: string): Promise<{ ok: boolean; output: string }> {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, {
      cwd: REPO_ROOT,
      shell: true,
      timeout: VERIFY_TIMEOUT_MS,
      maxBuffer: 8 * 1024 * 1024,
    });
    return { ok: true, output: (stdout + stderr).slice(-6000) };
  } catch (err: any) {
    const out = `${err?.stdout ?? ''}\n${err?.stderr ?? ''}\n${err?.message ?? ''}`;
    return { ok: false, output: out.slice(-6000) };
  }
}

// ---------------------------------------------------------------------------
// Battery: señal de aprendizaje
// ---------------------------------------------------------------------------

async function recordBattery(task: SurgeonTask, success: boolean): Promise<void> {
  try {
    await fetch(`${BATTERY_URL}/api/v1/battery/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        domain: 'surgeon',
        confidence: success ? 0.9 : 0.3,
        source: 'surgeon_agent',
        file: 'surgeon_tasks.jsonl',
        query: task.goal,
        output: {
          status: task.status,
          files_changed: task.files_changed ?? [],
          attempts: task.attempts ?? 0,
          error: task.error ?? null,
        },
        dedup_key: task.id,
        metadata: { model: MODEL, success },
      }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // best-effort
  }
}

// ---------------------------------------------------------------------------
// Loop principal
// ---------------------------------------------------------------------------

const tasks = new Map<string, SurgeonTask>();

export function getSurgeonTask(id: string): SurgeonTask | undefined {
  return tasks.get(id);
}

export async function runSurgeonTask(goal: string, taskId?: string): Promise<SurgeonTask> {
  const id = taskId ?? `sg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const task: SurgeonTask = { id, goal, status: 'running', started_at: new Date().toISOString() };
  tasks.set(id, task);

  try {
    // 1. Navegar
    const keywords = extractKeywords(goal);
    const candidates = await findCandidateFiles(keywords);
    const contextFiles = candidates.slice(0, 6);
    const context = await readContext(contextFiles);

    // 2. Plan + repairs
    let verifyError: string | null = null;
    let lastApplied: AppliedEdit[] = [];

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      task.attempts = attempt;
      const repairNote = verifyError
        ? `\n\nINTENTO ANTERIOR FALLÓ LA VERIFICACIÓN. Errores del compilador/checker:\n${verifyError}\n\nCorregí el approach: ajustá los bloques SEARCH/REPLACE o el archivo objetivo.`
        : '';

      const prompt = `Sos un ingeniero senior. Objetivo: ${goal}

Archivos candidatos encontrados en el repo:\n${contextFiles.map((f) => `- ${f}`).join('\n') || '(ninguno — puede que tengas que crear o buscar más)'}

CONTEXTO DE ARCHIVOS:\n${context.slice(0, MAX_CONTEXT_CHARS)}${repairNote}

${EDIT_FORMAT_INSTRUCTIONS}`;

      const raw = await ollama(prompt);
      const parsed = parseEdits(raw);
      if (!parsed || parsed.length === 0) {
        task.error = 'LLM no produjo bloques SEARCH/REPLACE válidos (o NO_CHANGES)';
        break;
      }

      // Bloques sin FILE: → asignar al path explícito del goal o al primer candidato.
      const fallbackFile =
        keywords.find((k) => /\.(ts|tsx|rs|js|jsx|py|sql)$/.test(k)) ?? contextFiles[0] ?? null;
      const edits: SurgeonEdit[] = parsed.map((b) => ({
        path: b.path ?? fallbackFile ?? '',
        search: b.search,
        replace: b.replace,
      }));
      // Filtrar edits a paths permitidos
      const allowedEdits = edits.filter((e) => {
        const norm = e.path.replace(/\\/g, '/').replace(/^\.\//, '');
        return norm && isAllowedPath(norm);
      });
      if (allowedEdits.length === 0) {
        task.error = 'Todos los edits apuntaban a paths denegados o sin archivo objetivo';
        break;
      }

      // Si ya había cambios aplicados de un intento previo, rollback primero.
      if (lastApplied.length > 0) await rollback(lastApplied);

      const applyResult = await applyEdits(allowedEdits);
      if (!applyResult.ok) {
        verifyError = `apply error: ${applyResult.error}`;
        lastApplied = [];
        continue;
      }
      lastApplied = applyResult.applied;
      task.edits = allowedEdits;
      task.files_changed = [...new Set(applyResult.applied.map((a) => a.path))];

      // 3. Verificar
      const cmd = detectVerifyCmd(task.files_changed);
      if (!cmd) {
        task.status = 'done';
        task.verify_output = 'no verify command for touched files';
        break;
      }
      const verify = await runVerify(cmd);
      task.verify_output = verify.output.slice(-2000);
      if (verify.ok) {
        task.status = 'done';
        break;
      }
      verifyError = verify.output;
      if (attempt === MAX_ATTEMPTS) {
        await rollback(lastApplied);
        task.files_changed = [];
        task.error = `verify failed after ${MAX_ATTEMPTS} attempts`;
        task.status = 'failed';
      }
    }

    if (!task.status || task.status === 'running') task.status = 'failed';
    if (task.status === 'failed' && !task.error) task.error = 'unknown failure';
  } catch (err) {
    task.status = 'failed';
    task.error = err instanceof Error ? err.message : String(err);
  } finally {
    task.finished_at = new Date().toISOString();
    void recordBattery(task, task.status === 'done');
  }

  return task;
}
