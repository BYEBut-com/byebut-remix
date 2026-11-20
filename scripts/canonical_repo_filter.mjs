#!/usr/bin/env node
// canonical_repo_filter.mjs — filtro JSONL por repo para el dataset canónico.
//
// Lee JSONL por stdin, escribe por stdout solo las líneas cuyo repo efectivo
// coincide con el repo local (BYEBUT_REPO, default "byebut-remix").
// Réplica de rust_shared_modules::learning::{sanitize_repo, record_repo}:
//   repo efectivo = j.repo ?? j.metadata?.repo ?? "byebut-remix"
//   records sin repo (todo el histórico) cuentan como byebut-remix.
//
// Uso:
//   cat file.jsonl | node scripts/canonical_repo_filter.mjs > out.jsonl
//   BYEBUT_REPO=ssgrok-workspace node scripts/canonical_repo_filter.mjs < in.jsonl
//
// Pensado para los merge scripts de fine-tuning (build_training_dataset.sh,
// merge_canonical_dataset.ps1): el dataset merged es por-repo, nunca mixto.

import readline from 'node:readline';

const DEFAULT_REPO = 'byebut-remix';
const LOCAL_REPO = sanitize(process.env.BYEBUT_REPO || DEFAULT_REPO) || DEFAULT_REPO;

function sanitize(raw) {
  if (typeof raw !== 'string') return null;
  let out = '';
  let lastDash = false;
  for (const c of raw.trim().toLowerCase()) {
    if (/[a-z0-9._-]/.test(c)) {
      out += c;
      lastDash = false;
    } else if (!lastDash && out.length > 0) {
      out += '-';
      lastDash = true;
    }
    if (out.length >= 64) break;
  }
  const trimmed = out.replace(/^[-.]+|[-.]+$/g, '');
  return trimmed.length > 0 ? trimmed : null;
}

function recordRepo(j) {
  const raw = j.repo ?? j.metadata?.repo;
  return sanitize(raw) || DEFAULT_REPO;
}

let kept = 0;
let skipped = 0;
const rl = readline.createInterface({ input: process.stdin });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let keep = true;
  try {
    const j = JSON.parse(trimmed);
    keep = recordRepo(j) === LOCAL_REPO;
  } catch {
    // Línea no-JSON: no se puede atribuir a un repo → conservar
    // (mismo criterio que interpretation::collect_jsonl).
    keep = true;
  }
  if (keep) {
    kept++;
    process.stdout.write(trimmed + '\n');
  } else {
    skipped++;
  }
});
rl.on('close', () => {
  console.error(`[canonical_repo_filter] repo=${LOCAL_REPO} kept=${kept} skipped_foreign=${skipped}`);
});
