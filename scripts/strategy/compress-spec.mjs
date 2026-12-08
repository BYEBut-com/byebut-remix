#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CRITICAL = /\b(task_types?|parameter_fields|env_vars|allowed_files|evidence_files|fields?|schema|contract|constraints?|required|acceptance|verify|outputs?|inputs?|mode|enum|must|shall|never|debe|deben|obligatorio|nunca|solo|aceptación|restricción)\b/i;
const IDENTIFIER = /`[^`]+`|[A-Za-z_][A-Za-z0-9_]*(?:::[A-Za-z_][A-Za-z0-9_]*)*/g;
const OMITTED_MARKER = '- [Contenido priorizado; consultar la spec original adjunta.]';

function utf8Bytes(value) {
  return Buffer.byteLength(value, 'utf8');
}

function jsonCandidates(value, prefix = '', candidates = []) {
  if (Array.isArray(value)) {
    if (value.every((item) => item === null || ['string', 'number', 'boolean'].includes(typeof item))) {
      candidates.push({
        text: `${prefix}: ${JSON.stringify(value)}`,
        priority: 1,
      });
    } else {
      value.forEach((item, index) => jsonCandidates(item, `${prefix}[${index}]`, candidates));
    }
    return candidates;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      const field = prefix ? `${prefix}.${key}` : key;
      if (child && typeof child === 'object') {
        jsonCandidates(child, field, candidates);
      } else {
        candidates.push({
          text: `${field}: ${JSON.stringify(child)}`,
          priority: /task_types?|parameter_fields|env_vars|allowed_files|evidence_files|verify|schema|contract|constraints?/i.test(field)
            ? 0
            : 1,
        });
      }
    }
  }
  return candidates;
}

function markdownCandidates(source) {
  const candidates = [];
  let inFence = false;
  let fenceMarker = '';
  let order = 0;
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    const fence = line.match(/^(`{3,}|~{3,})/);
    if (fence) {
      if (!inFence) {
        inFence = true;
        fenceMarker = fence[1][0];
      } else if (fence[1][0] === fenceMarker) {
        inFence = false;
        fenceMarker = '';
      }
      continue;
    }
    if (inFence || !line) continue;

    const heading = line.match(/^#{1,6}\s+(.+?)\s*#*$/);
    if (heading) {
      candidates.push({ text: `Sección: ${heading[1]}`, priority: 0, order: order++ });
      continue;
    }
    const bullet = line.match(/^(?:[-*+]|\d+[.)])\s+(.+)$/);
    const text = bullet?.[1] ?? line;
    const technicalIdentifiers = [...text.matchAll(IDENTIFIER)].map(([identifier]) => identifier);
    if (!bullet && !CRITICAL.test(text) && technicalIdentifiers.length === 0) continue;

    const priority = CRITICAL.test(text) ? 0 : (bullet ? 1 : 2);
    candidates.push({ text, priority, order: order++ });
  }
  return candidates;
}

function candidatesFor(source) {
  try {
    const parsed = JSON.parse(source);
    return jsonCandidates(parsed).map((candidate, order) => ({ ...candidate, order }));
  } catch {
    return markdownCandidates(source);
  }
}

export function compressSpec(source, maxBytes = 2048) {
  if (typeof source !== 'string' || source.trim() === '') {
    throw new TypeError('La spec debe ser texto no vacío');
  }
  if (!Number.isInteger(maxBytes) || maxBytes < utf8Bytes(OMITTED_MARKER)) {
    throw new RangeError(`maxBytes debe ser un entero de al menos ${utf8Bytes(OMITTED_MARKER)}`);
  }

  const candidates = candidatesFor(source);
  const selected = [];
  const seen = new Set();
  const ranked = [...candidates].sort((a, b) => a.priority - b.priority || a.order - b.order);
  let usedBytes = 0;
  let omitted = 0;
  for (const candidate of ranked) {
    const text = candidate.text.replace(/\s+/g, ' ').trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    const bullet = `- ${text}`;
    const separatorBytes = selected.length === 0 ? 0 : 1;
    const candidateBytes = utf8Bytes(bullet) + separatorBytes;
    if (usedBytes + candidateBytes > maxBytes) {
      omitted += 1;
      continue;
    }
    selected.push({ bullet, order: candidate.order });
    usedBytes += candidateBytes;
  }

  if (omitted > 0) {
    while (selected.length > 0
      && usedBytes + utf8Bytes(OMITTED_MARKER) + 1 > maxBytes) {
      const removed = selected.pop();
      usedBytes -= utf8Bytes(removed.bullet) + (selected.length > 0 ? 1 : 0);
      omitted += 1;
    }
    selected.push({ bullet: OMITTED_MARKER, order: Number.MAX_SAFE_INTEGER });
  }

  const result = selected
    .sort((a, b) => a.order - b.order)
    .map(({ bullet }) => bullet)
    .join('\n');
  if (utf8Bytes(result) > maxBytes) {
    throw new Error('La compresión no pudo respetar el límite de bytes');
  }
  if (!result) throw new Error('No se pudo extraer contenido de la spec dentro del presupuesto');
  return result;
}

function parseArgs(args) {
  const options = { spec: null, output: null, maxBytes: 2048 };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--spec' || arg === '--output' || arg === '--max-bytes') {
      const value = args[index + 1];
      if (!value || value.startsWith('--')) throw new Error(`Falta valor para ${arg}`);
      if (arg === '--spec') options.spec = value;
      if (arg === '--output') options.output = value;
      if (arg === '--max-bytes') options.maxBytes = Number(value);
      index += 1;
    } else {
      throw new Error(`Opción desconocida: ${arg}`);
    }
  }
  if (!options.spec) throw new Error('Se requiere --spec <archivo>');
  return options;
}

function main() {
  try {
    const options = parseArgs(process.argv.slice(2));
    const inputPath = path.resolve(ROOT, options.spec);
    const compressed = compressSpec(readFileSync(inputPath, 'utf8'), options.maxBytes);
    if (options.output) {
      writeFileSync(path.resolve(ROOT, options.output), compressed, 'utf8');
    } else {
      process.stdout.write(`${compressed}\n`);
    }
  } catch (error) {
    console.error(`compress-spec: ${error.message}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
