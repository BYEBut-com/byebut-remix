#!/usr/bin/env node
/**
 * Escanea archivos desactualizados (mtime > 30 días) sin fecha en el nombre.
 * Uso: node scripts/audit/scan-old-files.mjs [directorio]
 */
import { readdirSync, statSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DIR = process.argv[2] || 'docs';
const TARGET = join(ROOT, DIR);
const OLD_DAYS = 30;
const CUTOFF = Date.now() - OLD_DAYS * 24 * 60 * 60 * 1000;

function scan(p, depth = 0) {
  if (depth > 4) return;
  try {
    const ents = readdirSync(p, { withFileTypes: true });
    for (const e of ents) {
      if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === '.git') continue;
      const fp = join(p, e.name);
      if (e.isDirectory()) {
        scan(fp, depth + 1);
      } else {
        if (fp.endsWith('.md') || fp.endsWith('.mjs') || fp.endsWith('.ts')) {
          const s = statSync(fp);
          if (s.mtimeMs < CUTOFF) {
            const d = new Date(s.mtimeMs).toISOString().slice(0, 10);
            console.log(d, fp);
          }
        }
      }
    }
  } catch (e) {
    // skip permission errors
  }
}

console.log(`=== Archivos con mtime > ${OLD_DAYS} días en ${DIR} ===`);
scan(TARGET);
