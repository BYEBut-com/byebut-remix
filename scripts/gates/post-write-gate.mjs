#!/usr/bin/env node
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export function postWriteGate(filePaths, { checkJs = true } = {}) {
  const errors = [];
  for (const raw of filePaths) {
    const absolute = path.resolve(ROOT, raw);
    const relative = path.relative(ROOT, absolute);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
      errors.push(`${raw}: fuera del workspace`);
      continue;
    }
    if (!existsSync(absolute) || !statSync(absolute).isFile()) {
      errors.push(`${raw}: archivo inexistente`);
      continue;
    }
    const content = readFileSync(absolute, 'utf8');
    if (content.split(/\r?\n/).some((line) => /\s+$/.test(line))) {
      errors.push(`${raw}: trailing whitespace`);
    }
    if (/\bconsole\.log\s*\(/.test(content) && /\.(ts|tsx|js|jsx)$/.test(raw) && !/(test|spec)\./.test(raw)) {
      errors.push(`${raw}: console.log en código de producción`);
    }
    if (checkJs && /\.(mjs|js|cjs)$/.test(raw)) {
      try {
        execFileSync(process.execPath, ['--check', absolute], { cwd: ROOT, stdio: 'pipe' });
      } catch (error) {
        errors.push(`${raw}: node --check falló: ${String(error.stderr || error.message).slice(0, 500)}`);
      }
    }
    if (/\.json$/.test(raw)) {
      try { JSON.parse(content); } catch (error) {
        errors.push(`${raw}: JSON inválido: ${error.message}`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
  if (files.length === 0) {
    console.error('Uso: node scripts/gates/post-write-gate.mjs <archivo...>');
    process.exitCode = 1;
  } else {
    const report = postWriteGate(files);
    console.log(JSON.stringify(report, null, 2));
    if (!report.ok) process.exitCode = 1;
  }
}
