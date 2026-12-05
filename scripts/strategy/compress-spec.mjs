#!/usr/bin/env node
// compress-spec.mjs — compresión determinista de specs >2048B a bullet points.
// Uso: node scripts/strategy/compress-spec.mjs --spec <file> --output <file> [--max-bytes 2048]
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const arg = (n, d) => { const i = args.indexOf(n); return i > -1 ? args[i + 1] : d; };
const SPEC_FILE = arg('--spec');
const OUTPUT_FILE = arg('--output');
const MAX_BYTES = parseInt(arg('--max-bytes', '2048'), 10);

if (!SPEC_FILE || !OUTPUT_FILE) {
  console.error('uso: --spec <file> --output <file> [--max-bytes N]');
  process.exit(1);
}

const spec = readFileSync(path.resolve(ROOT, SPEC_FILE), 'utf8');

// Compresión determinista: extraer bullet points de la spec
function compressToBullets(text, maxBytes) {
  const lines = text.split('\n');
  const bullets = [];
  
  for (const line of lines) {
    const trimmed = line.trim();
    // Detectar listas (dash, asterisk, número, o mayúscula inicial)
    if (/^[-*•]\s/.test(trimmed) || /^\d+[.)]\s/.test(trimmed) || /^[A-Z][^.]*:/.test(trimmed)) {
      bullets.push(trimmed);
    }
  }
  
  // Si no hay bullets, usar el primer párrafo de cada sección
  if (bullets.length === 0) {
    let currentSection = '';
    for (const line of lines) {
      if (/^#+\s/.test(line) || /^[A-Z][A-Z\s]+$/.test(line)) {
        if (currentSection) bullets.push(currentSection.trim());
        currentSection = '';
      } else if (line.trim()) {
        currentSection += line + ' ';
      }
    }
    if (currentSection) bullets.push(currentSection.trim());
  }
  
  // Limitar a maxBytes
  let result = bullets.join('\n');
  if (result.length > maxBytes) {
    result = result.slice(0, maxBytes);
    // Cortar en boundary de carácter
    while (!result.endsWith('\n') && result.length > 0) {
      result = result.slice(0, -1);
    }
  }
  
  return result;
}

const compressed = compressToBullets(spec, MAX_BYTES);
writeFileSync(path.resolve(ROOT, OUTPUT_FILE), compressed, 'utf8');
console.log(`Spec ${spec.length}b → ${compressed.length}b (${OUTPUT_FILE})`);
