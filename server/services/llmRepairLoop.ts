/**
 * LLMRepairLoop — repara código generado usando el LLM local.
 *
 * Recibe el resultado del VerificationPipeline (typecheck/lint/tests),
 * extrae los archivos implicados en los errores y pide a Ollama
 * (default qwen2.5-coder:7b) la versión corregida de CADA archivo.
 *
 * Patrón inspirado en code_clone_army/verify.rs: error → archivo
 * específico → LLM repara → re-verificación (el caller itera).
 *
 * Config por env:
 *   OLLAMA_URL            (default http://localhost:11434)
 *   STUDIO_REPAIR_MODEL   (default qwen2.5-coder:7b)
 *   STUDIO_REPAIR_TIMEOUT_MS (default 300000)
 *   STUDIO_REPAIR_MAX_FILES  (default 5)
 */

import { logger } from './logger.js';
import type { VerificationResult, VerificationStep } from './verificationPipeline.js';

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const REPAIR_MODEL = process.env.STUDIO_REPAIR_MODEL || 'qwen2.5-coder:7b';
const REPAIR_TIMEOUT_MS = Number(process.env.STUDIO_REPAIR_TIMEOUT_MS || 300_000);
const MAX_FILES = Number(process.env.STUDIO_REPAIR_MAX_FILES || 5);
const MAX_ERROR_CHARS = 4000;
const MAX_CODE_CHARS = 24_000; // keep prompts bounded on CPU

export interface RepairReport {
  files: Record<string, string>;
  attempted: string[];
  repaired: string[];
  failed: string[];
  skippedReason?: string;
}

interface FileErrors {
  path: string;
  errors: string;
}

/**
 * Attempt to fix verification failures with the local LLM.
 * Returns updated files map (only changed files are rewritten).
 */
export async function repairWithLlm(
  verification: VerificationResult,
  files: Record<string, string>
): Promise<RepairReport> {
  const failedSteps = verification.steps.filter((s) => !s.passed);
  if (failedSteps.length === 0) {
    return { files, attempted: [], repaired: [], failed: [], skippedReason: 'nothing_to_fix' };
  }

  const implicated = extractImplicatedFiles(failedSteps, files);
  if (implicated.length === 0) {
    return {
      files,
      attempted: [],
      repaired: [],
      failed: [],
      skippedReason: 'no_source_files_in_errors',
    };
  }

  const targets = implicated.slice(0, MAX_FILES);
  const repaired: string[] = [];
  const failed: string[] = [];
  const next = { ...files };

  for (const target of targets) {
    const original = files[target.path];
    if (!original) continue;

    try {
      const fixed = await repairFile(target.path, original, target.errors);
      if (fixed && fixed.trim().length > 0 && fixed !== original) {
        next[target.path] = fixed;
        repaired.push(target.path);
      } else {
        failed.push(target.path);
      }
    } catch (err) {
      logger.warn('[LLMRepairLoop] repair failed for file', {
        file: target.path,
        error: err instanceof Error ? err.message : String(err),
      });
      failed.push(target.path);
    }
  }

  logger.info('[LLMRepairLoop] repair pass complete', {
    attempted: targets.map((t) => t.path),
    repaired,
    failed,
  });

  return { files: next, attempted: targets.map((t) => t.path), repaired, failed };
}

// ---------------------------------------------------------------------------
// Error extraction — map compiler/linter output back to source files
// ---------------------------------------------------------------------------

const FILE_LINE_PATTERNS = [
  // tsc: src/foo.ts(12,5): error TS2304: ...
  /((?:src|app|pages|components|lib|__tests__|server|api|hooks|utils|types)\/[\w./@-]+\.(?:ts|tsx|js|jsx|rs|py))(\(\d+,\d+\))?:?\s*(.*)/g,
  // eslint / jest style: path/to/file.ts:12:5  error  ...
  /([\w./@-]+\.(?:ts|tsx|js|jsx|rs|py)):(\d+):(\d+)\s+(.*)/g,
  // generic "at /path/file.ts:12:3"
  /(?:at\s+)?([\w./@-]+\.(?:ts|tsx|js|jsx|rs|py)):(\d+):(\d+)/g,
];

function extractImplicatedFiles(steps: VerificationStep[], files: Record<string, string>): FileErrors[] {
  const known = new Set(Object.keys(files));
  const byPath = new Map<string, string[]>();

  for (const step of steps) {
    const output = `${step.stdout}\n${step.stderr}`;
    for (const pattern of FILE_LINE_PATTERNS) {
      pattern.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(output)) !== null) {
        const rawPath = normalizePath(match[1]);
        // Match against known files: exact, or suffix match (compiler may emit ./src/...)
        const resolved = resolveKnownPath(rawPath, known);
        if (!resolved) continue;
        const line = match[2]?.startsWith('(') ? match[2] : `:${match[2] || ''}:${match[3] || ''}`;
        const msg = (match[4] || match[3] || match[0]).trim().slice(0, 300);
        const entry = byPath.get(resolved) || [];
        entry.push(`${line} ${msg}`);
        byPath.set(resolved, entry);
      }
    }
  }

  return [...byPath.entries()].map(([path, errors]) => ({
    path,
    errors: errors.slice(0, 30).join('\n').slice(0, MAX_ERROR_CHARS),
  }));
}

function normalizePath(p: string): string {
  return p.replace(/^\.\//, '').replace(/^\//, '');
}

function resolveKnownPath(raw: string, known: Set<string>): string | null {
  const norm = normalizePath(raw);
  if (known.has(norm)) return norm;
  // try without leading directories variations
  for (const k of known) {
    if (k === norm || k.endsWith(`/${norm}`) || norm.endsWith(`/${k}`) || k.endsWith(norm)) {
      return k;
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Ollama repair call
// ---------------------------------------------------------------------------

async function repairFile(path: string, code: string, errors: string): Promise<string | null> {
  const truncated =
    code.length > MAX_CODE_CHARS ? code.slice(0, MAX_CODE_CHARS) + '\n// ... truncated' : code;

  const prompt = `You are a senior TypeScript/React engineer. Fix the file below so it compiles and passes lint/tests. Return ONLY the complete corrected file content — no markdown fences, no explanation.

FILE: ${path}

COMPILER/LINTER ERRORS:
${errors}

CURRENT FILE:
\`\`\`ts
${truncated}
\`\`\`

CORRECTED FILE:`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REPAIR_TIMEOUT_MS);
  try {
    const res = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: REPAIR_MODEL,
        prompt,
        stream: false,
        options: { temperature: 0.1, num_predict: 4096 },
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`ollama http ${res.status}`);
    const data = (await res.json()) as { response?: string };
    const out = (data.response || '').trim();
    if (!out) return null;
    return stripCodeFences(out);
  } finally {
    clearTimeout(timer);
  }
}

function stripCodeFences(text: string): string {
  const fence = text.match(/^```(?:ts|tsx|typescript|javascript|js)?\s*\n([\s\S]*?)\n?```\s*$/);
  if (fence) return fence[1];
  // If model added prose around the code, grab the largest fenced block or return as-is
  const inner = text.match(/```(?:ts|tsx|typescript|javascript|js)?\s*\n([\s\S]*?)```/);
  if (inner) return inner[1].trim();
  return text;
}
