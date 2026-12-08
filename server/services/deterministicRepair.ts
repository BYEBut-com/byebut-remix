/**
 * DeterministicRepair — auto-reparación SIN LLM.
 *
 * Alternativa a llmRepairLoop.ts para entornos donde no hay modelo
 * disponible (o se fuerza con STUDIO_REPAIR_MODE=deterministic).
 *
 * Estrategia: parsea los errores de tsc/eslint ya extraídos por
 * extractImplicatedFiles() y aplica transforms mecánicos y conservadores
 * por código de error (TS2304 imports conocidos, TS6133 unused → _x,
 * TS7006 implicit any → : any). Solo toca archivos implicados y solo
 * cuando el fix es inequívoco — nunca reescribe lógica.
 *
 * Lo que NO intenta arreglar (requiere razonamiento): TS2339 property
 * missing, TS2345/TS2322 type mismatches, TS2307 missing modules,
 * errores de sintaxis. Esos quedan para el LLM repair o para el swarm
 * (AutoRepairAgent/SPARK) como análisis advisory.
 */

import { logger } from './logger.js';
import type { VerificationResult } from './verificationPipeline.js';
import { extractImplicatedFiles, type FileErrors, type RepairReport } from './llmRepairLoop.js';

const MAX_FILES = Number(process.env.STUDIO_REPAIR_MAX_FILES || 5);

interface ParsedError {
  line?: number;
  col?: number;
  code?: string; // TS2304, eslint rule id, etc.
  message: string;
}

// ---------------------------------------------------------------------------
// Known identifier → module (only unambiguous cases)
// ---------------------------------------------------------------------------

const IDENTIFIER_IMPORTS: Record<string, { module: string; named?: string }> = {
  // React
  React: { module: 'react', named: 'default' },
  useState: { module: 'react' },
  useEffect: { module: 'react' },
  useCallback: { module: 'react' },
  useMemo: { module: 'react' },
  useRef: { module: 'react' },
  useContext: { module: 'react' },
  useReducer: { module: 'react' },
  useId: { module: 'react' },
  // Next.js app router
  useRouter: { module: 'next/navigation' },
  usePathname: { module: 'next/navigation' },
  useSearchParams: { module: 'next/navigation' },
  useParams: { module: 'next/navigation' },
  redirect: { module: 'next/navigation' },
  notFound: { module: 'next/navigation' },
  NextResponse: { module: 'next/server', named: 'NextResponse' },
  NextRequest: { module: 'next/server', named: 'NextRequest' },
  cookies: { module: 'next/headers', named: 'cookies' },
  headers: { module: 'next/headers', named: 'headers' },
  // Jest
  describe: { module: '@jest/globals' },
  it: { module: '@jest/globals' },
  test: { module: '@jest/globals' },
  expect: { module: '@jest/globals' },
  beforeEach: { module: '@jest/globals' },
  afterEach: { module: '@jest/globals' },
  beforeAll: { module: '@jest/globals' },
  afterAll: { module: '@jest/globals' },
  jest: { module: '@jest/globals', named: 'jest' },
  // Node crypto (works in Next.js server code; typecheck-safe everywhere)
  randomUUID: { module: 'crypto' },
  randomBytes: { module: 'crypto' },
  randomInt: { module: 'crypto' },
  randomFill: { module: 'crypto' },
  createHash: { module: 'crypto' },
  createHmac: { module: 'crypto' },
  timingSafeEqual: { module: 'crypto' },
};

// ---------------------------------------------------------------------------
// Public API — same contract as repairWithLlm
// ---------------------------------------------------------------------------

export async function repairDeterministically(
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

    const parsed = parseErrors(target.errors);
    const fixed = applyDeterministicFixes(target.path, original, parsed);
    if (fixed && fixed !== original) {
      next[target.path] = fixed;
      repaired.push(target.path);
    } else {
      failed.push(target.path);
    }
  }

  logger.info('[DeterministicRepair] repair pass complete', {
    attempted: targets.map((t) => t.path),
    repaired,
    failed,
  });

  return { files: next, attempted: targets.map((t) => t.path), repaired, failed };
}

// ---------------------------------------------------------------------------
// Error parsing — normalize tsc/eslint/jest output into structured errors
// ---------------------------------------------------------------------------

function parseErrors(errorsText: string): ParsedError[] {
  const out: ParsedError[] = [];
  for (const raw of errorsText.split('\n')) {
    const line = raw.trim();
    if (!line) continue;

    // tsc: "(12,5) error TS2304: Cannot find name 'x'" or ":(12,5): error ..."
    let m = line.match(
      /\((\d+),(\d+)\)?:?\s*error\s+(TS\d+|ESLint[^:]*|[a-z@/-]+\/[a-z-]+):?\s*(.*)/i
    );
    if (m) {
      out.push({
        line: Number(m[1]),
        col: Number(m[2]),
        code: m[3],
        message: (m[4] || '').trim(),
      });
      continue;
    }
    // eslint/jest: "12:5  error  msg" or "path:12:5 error msg"
    m = line.match(
      /^(?:(\d+):(\d+))?\s*(?:error|warning)?\s*(?:([A-Za-z@][\w@/-]*))?\s*:?\s*(.*)$/
    );
    if (m && (m[1] || m[3])) {
      out.push({
        line: m[1] ? Number(m[1]) : undefined,
        col: m[2] ? Number(m[2]) : undefined,
        code: m[3],
        message: (m[4] || line).trim(),
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Fixes — one function per error class, all conservative
// ---------------------------------------------------------------------------

function applyDeterministicFixes(path: string, code: string, errors: ParsedError[]): string | null {
  const lines = code.split('\n');
  let changed = false;
  const missingImports = new Map<string, string>(); // name → module spec

  for (const err of errors) {
    const lineIdx = err.line && err.line >= 1 ? err.line - 1 : -1;
    const currentLine = lineIdx >= 0 ? lines[lineIdx] : undefined;

    // --- TS2304 / TS2552: Cannot find name 'X' --------------------------
    const nameMatch = err.message.match(/Cannot find name ['"]([A-Za-z_$][\w$]*)['"]/);
    const missingName = nameMatch?.[1];
    const missingImport = missingName ? IDENTIFIER_IMPORTS[missingName] : undefined;
    if (missingName && missingImport) {
      missingImports.set(missingName, missingImport.module);
      continue;
    }

    // --- TS2304 variants: "Cannot find name" without quote style -------
    const nameMatch2 = err.message.match(/Cannot find name\s+([A-Za-z_$][\w$]*)/);
    const missingName2 = nameMatch2?.[1];
    const missingImport2 = missingName2 ? IDENTIFIER_IMPORTS[missingName2] : undefined;
    if (missingName2 && missingImport2) {
      missingImports.set(missingName2, missingImport2.module);
      continue;
    }

    // --- TS6133 / no-unused-vars: 'X' is declared but its value is never read
    const unusedMatch = err.message.match(
      /'?([A-Za-z_$][\w$]*)'?\s+is declared but its value is never read/
    );
    const unusedName = unusedMatch?.[1];
    if (
      (err.code === 'TS6133' || /no-unused-vars|unused/i.test(err.code || '')) &&
      unusedName &&
      currentLine !== undefined
    ) {
      const fixed = renameUnusedOnLine(currentLine, unusedName);
      if (fixed !== currentLine) {
        lines[lineIdx] = fixed;
        changed = true;
      }
      continue;
    }

    // --- TS7006: Parameter 'x' implicitly has an 'any' type ------------
    const paramMatch = err.message.match(/Parameter\s+['"]?([A-Za-z_$][\w$]*)['"]?\s+implicitly/);
    const paramName = paramMatch?.[1];
    if (err.code === 'TS7006' && paramName && currentLine !== undefined) {
      const fixed = annotateParamOnLine(currentLine, paramName);
      if (fixed !== currentLine) {
        lines[lineIdx] = fixed;
        changed = true;
      }
      continue;
    }

    // --- TS7023 / TS7019: implicit any on function/variable ------------
    const implicitFn = err.message.match(
      /'([A-Za-z_$][\w$]*)' implicitly has return type 'any'|Variable '[^']+' implicitly has type 'any'/
    );
    if (
      (err.code === 'TS7023' || err.code === 'TS7019' || err.code === 'TS7005') &&
      currentLine !== undefined
    ) {
      const fixed = annotateImplicitAnyOnLine(currentLine, implicitFn?.[1]);
      if (fixed !== currentLine) {
        lines[lineIdx] = fixed;
        changed = true;
      }
      continue;
    }
  }

  // Inject missing imports one by one (merge into existing import when possible)
  if (missingImports.size > 0) {
    let working = code;
    for (const [name, module] of missingImports) {
      const next = ensureImport(working, name, module);
      if (next !== working) {
        working = next;
        changed = true;
      }
    }
    code = working;
  }

  return changed ? code : null;
}

/** Ensure `name` is imported from `module`. Merges into an existing import
 *  statement for that module when one exists; otherwise prepends a new one. */
function ensureImport(code: string, name: string, module: string): string {
  const isDefault = name === 'React';
  const lines = code.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line === undefined) continue;
    const fromMatch = line.match(/from\s+['"]([^'"]+)['"]/);
    if (!fromMatch || fromMatch[1] !== module) continue;

    if (isDefault) {
      // `import React ...` already there?
      if (new RegExp(`import\\s+${escapeRe(name)}\\b`).test(line)) return code;
      // `import { a } from 'react'` → `import React, { a } from 'react'`
      if (/import\s*\{/.test(line)) {
        lines[i] = line.replace(/import\s*\{/, `import ${name}, {`);
        return lines.join('\n');
      }
      // `import * as R` or side-effect import → can't merge safely
      return code;
    }

    // named import: check braces
    const braceMatch = line.match(/import\s*(?:type\s*)?\{([^}]*)\}\s*from/);
    if (braceMatch) {
      const specifiers = braceMatch[1] ?? '';
      if (new RegExp(`\\b${escapeRe(name)}\\b`).test(specifiers)) return code;
      const inner = specifiers.trim() ? `${specifiers.trim().replace(/,$/, '')}, ${name}` : name;
      lines[i] = line.replace(/\{[^}]*\}/, `{ ${inner} }`);
      return lines.join('\n');
    }
    // default-only or namespace import → add a separate named import line
    const newLine = `import { ${name} } from '${module}';`;
    lines.splice(i + 1, 0, newLine);
    return lines.join('\n');
  }

  // No existing import for this module → insert new line
  const newLine = isDefault
    ? `import ${name} from '${module}';`
    : `import { ${name} } from '${module}';`;
  return insertImportLine(code, newLine);
}

/** Insert an import line after the last existing import (or after leading
 *  comments / 'use client' directives). */
function insertImportLine(code: string, importLine: string): string {
  const lines = code.split('\n');
  let lastImport = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line === undefined) continue;
    if (/^\s*import\s/.test(line)) lastImport = i;
    else if (lastImport >= 0 && line.trim() !== '' && !line.trim().startsWith('//')) break;
  }
  if (lastImport >= 0) {
    lines.splice(lastImport + 1, 0, importLine);
    return lines.join('\n');
  }
  let insertAt = 0;
  while (insertAt < lines.length) {
    const line = lines[insertAt];
    if (line === undefined) break;
    if (
      line.trim() !== '' &&
      !line.trim().startsWith('//') &&
      !line.trim().startsWith('/*') &&
      !line.trim().startsWith('*') &&
      !line.trim().startsWith('*/') &&
      !line.trim().startsWith("'use ")
    ) {
      break;
    }
    insertAt++;
  }
  lines.splice(insertAt, 0, importLine);
  return lines.join('\n');
}

/** Rename an unused binding to `_name` on the reported line only. */
function renameUnusedOnLine(line: string, name: string): string {
  // const/let/var NAME =  |  function NAME(  |  (NAME) params  |  NAME,
  const declRe = new RegExp(
    `\\b(const|let|var|function)\\s+${escapeRe(name)}\\b|([,(]\\s*)${escapeRe(name)}(?=\\s*[,):=])`
  );
  if (!declRe.test(line)) return line;
  return line.replace(new RegExp(`\\b${escapeRe(name)}\\b`, 'g'), `_${name}`);
}

/** Add `: any` to a bare parameter on the reported line. */
function annotateParamOnLine(line: string, name: string): string {
  // Match `name` used as a bare param: preceded by ( , or start, followed by , ) =
  // (`:` excluded from lookahead so already-typed params are skipped)
  const re = new RegExp(`([ (,])${escapeRe(name)}(?=\\s*[,)=])`);
  if (!re.test(line)) return line;
  return line.replace(re, `$1${name}: any`);
}

/** Best-effort `: any` for implicit-any function/variable errors. */
function annotateImplicitAnyOnLine(line: string, name?: string): string {
  if (name) {
    // Only annotate if it looks like a declaration: `const name =` or `name =`
    const decl = new RegExp(`(const|let|var)\\s+${escapeRe(name)}\\s*=`);
    if (decl.test(line)) {
      return line.replace(decl, `$1 ${name}: any =`);
    }
    return line;
  }
  // Function expression without return type: `(args) =>` → add `: any` after `)`
  const arrow = line.match(/(\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/);
  if (arrow && !line.includes(': any')) {
    return line.replace(/(\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/, '$1: any =>');
  }
  return line;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
