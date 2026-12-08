#!/usr/bin/env node
/**
 * audit-mocks.mjs — Gate de honestidad: detecta mocks/hardcodes en
 * código de PRODUCCIÓN (no tests, no _attic, no datasets, no docs).
 *
 * Qué busca:
 *   - Math.random / random() en paths de dinero, auth o seguridad
 *   - placeholders explícitos (fake_, placeholder_, dummy_, TODO real)
 *   - "simulated"/"mock" en archivos de producción que no sean tests
 *   - respuestas hardcodeadas de éxito (success:true sin fuente)
 *
 * Uso:
 *   node scripts/mock-audit/audit-mocks.mjs          # reporte + exit 1 si hay hits críticos
 *   node scripts/mock-audit/audit-mocks.mjs --json   # solo JSON a stdout
 *   node scripts/mock-audit/audit-mocks.mjs --warn   # nunca falla (CI blando)
 *
 * Exit codes: 0 limpio | 1 hits críticos | 2 error de ejecución.
 * Sin dependencias. Node >= 18.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const JSON_OUT = path.join(ROOT, 'reports', `mock-audit-${new Date().toISOString().slice(0, 10)}.json`);

const SCAN_DIRS = [
  'server',
  'landing-next/src',
  'rust-sidecar/src',
  'rust-autonomous-sidecar/src',
  'rust-prediction-sidecar/src',
  'rust-media-sidecar/src',
  'rust-shared-modules/src',
  'rust-sidecar-core/src',
];

const EXCLUDE_DIRS = new Set([
  'node_modules', '.git', 'target', 'dist', 'build', '_attic', '__tests__',
  'test', 'tests', 'fixtures', '__mocks__', '.next', 'coverage',
]);
const EXCLUDE_FILE_RE = /\.(test|spec|d)\.[tj]sx?$|_test\.rs$|tests?\/|\/tests?\/|\.md$|\.jsonl?$|\.snap$|mock|fixture/i;

const CODE_EXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.rs', '.mjs', '.cjs']);

// Paths donde un Math.random SÍ es incidente de seguridad.
const CRITICAL_PATH_RE = /auth|mfa|billing|payment|invoice|mercado|stripe|wallet|token|secret|key|password|credential|gdpr|consent|encrypt/i;

// `example.com` (RFC 2606) se excluyó del patrón: es un dominio de ejemplo
// reservado — en schemas OpenAPI, docs y hints de UI nunca es data real.
// `fake_`/`dummy_`/`placeholder_`/`lorem ipsum` sí delatan datos falsos.
const PATTERNS = [
  { id: 'math_random', re: /Math\.random\s*\(|(?<![\w.])random\s*\(\s*\)/g, critical_in: CRITICAL_PATH_RE, severity: 'high' },
  { id: 'placeholder_marker', re: /(?:fake_|dummy_|placeholder_|lorem ipsum)/gi, critical_in: null, severity: 'medium' },
  { id: 'simulated_flag', re: /\bsimulated\s*[:=]\s*true\b|\[SIMULATED\]/g, critical_in: null, severity: 'info' },
  { id: 'hardcoded_success', re: /success\s*:\s*true[^,}\n]{0,80}(todo|fake|mock|placeholder)/gi, critical_in: null, severity: 'medium' },
];

function* walk(dir) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return; }
  for (const e of entries) {
    if (EXCLUDE_DIRS.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(full);
    else if (CODE_EXT.has(path.extname(e.name)) && !EXCLUDE_FILE_RE.test(full)) yield full;
  }
}

// Líneas dentro de `#[cfg(test)] mod tests { ... }` en archivos .rs:
// el código de test puede usar fixtures fake_/dummy_ legítimamente.
function rustTestLines(lines) {
  const out = new Set();
  let inTest = false, depth = 0, pending = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (inTest) {
      out.add(i + 1);
      depth += (l.match(/\{/g) || []).length - (l.match(/\}/g) || []).length;
      if (depth <= 0) inTest = false;
      continue;
    }
    if (pending) {
      // Solo `#[cfg(test)]` seguido de `mod ... {` abre bloque de tests.
      // Cualquier otra línea con `{` (fn/struct/impl de producción) cierra
      // el pending sin marcar nada — evita falsos negativos.
      if (/\bmod\s+\w+[^\n{]*\{/.test(l)) {
        inTest = true;
        depth = (l.match(/\{/g) || []).length - (l.match(/\}/g) || []).length;
        if (depth <= 0) inTest = false;
      } else if (/\{/.test(l) || /\b(fn|struct|impl|enum|trait|pub|const|static|type)\b/.test(l)) {
        pending = false;
      }
      continue;
    }
    if (/#\[cfg\(test\)\]/.test(l)) pending = true;
  }
  return out;
}

const findings = [];
let files_scanned = 0;
for (const dir of SCAN_DIRS) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) continue;
  for (const file of walk(abs)) {
    files_scanned++;
    let content;
    try { content = fs.readFileSync(file, 'utf8'); } catch { continue; }
    const rel = path.relative(ROOT, file).replace(/\\/g, '/');
    const lines = content.split('\n');
    const testLines = rel.endsWith('.rs') ? rustTestLines(lines) : null;
    for (const pat of PATTERNS) {
      pat.re.lastIndex = 0;
      let m;
      while ((m = pat.re.exec(content)) !== null) {
        const line_no = content.slice(0, m.index).split('\n').length;
        const line = (lines[line_no - 1] || '').trim().slice(0, 160);
        // Los comentarios no son código de producción: un fake_/placeholder_
        // mencionado en un doc-comment o comentario inline no es un hallazgo.
        if (/^(\/\/|\/\*|\*|<!--|#|--)/.test(line)) continue;
        if (testLines && testLines.has(line_no)) continue;
        // Supresión explícita y auditable: `mock-audit:ok <id>` en la misma
        // línea o en la línea inmediatamente anterior. Solo para aleatoriedad
        // verificada como cosmética (animación, jitter, simulación etiquetada)
        // — nunca para paths de dinero/auth/resultados.
        const prev = (lines[line_no - 2] || '').trim();
        if (line.includes(`mock-audit:ok ${pat.id}`) || prev.includes(`mock-audit:ok ${pat.id}`)) continue;
        const in_critical = pat.critical_in ? pat.critical_in.test(rel) : false;
        findings.push({
          id: pat.id,
          file: rel,
          line: line_no,
          snippet: line,
          severity: in_critical ? 'critical' : pat.severity,
          critical_path: in_critical,
        });
        if (pat.re.global === false) break;
      }
    }
  }
}

const critical = findings.filter(f => f.severity === 'critical');
const summary = {
  files_scanned,
  total_findings: findings.length,
  critical: critical.length,
  by_id: findings.reduce((a, f) => { a[f.id] = (a[f.id] || 0) + 1; return a; }, {}),
  by_severity: findings.reduce((a, f) => { a[f.severity] = (a[f.severity] || 0) + 1; return a; }, {}),
};

const report = { generated_at: new Date().toISOString(), root: ROOT, summary, findings };
fs.mkdirSync(path.dirname(JSON_OUT), { recursive: true });
fs.writeFileSync(JSON_OUT, JSON.stringify(report, null, 1));

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(report, null, 1));
} else {
  console.log(`mock-audit: ${files_scanned} files, ${findings.length} findings (${critical.length} critical)`);
  for (const f of critical.slice(0, 50)) {
    console.log(`  CRITICAL ${f.id} ${f.file}:${f.line}  ${f.snippet}`);
  }
  if (critical.length > 50) console.log(`  ... +${critical.length - 50} critical más (ver ${path.relative(ROOT, JSON_OUT)})`);
  console.log(`reporte: ${path.relative(ROOT, JSON_OUT)}`);
}

if (critical.length > 0 && !process.argv.includes('--warn')) process.exit(1);
process.exit(0);
