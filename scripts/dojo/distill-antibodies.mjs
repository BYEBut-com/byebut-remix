#!/usr/bin/env node
/**
 * distill-antibodies — convierte anticuerpos del dojo en conocimiento
 * canónico que los agentes heredan vía la battery RAG (cross_domain).
 *
 * Cada anticuerpo = {agent, metric, value, fitness, lesson}. Se destila
 * UNA vez por combinación agent+metric (dedup en distilled.json) para
 * no inundar la battery con duplicados.
 *
 * Uso: node scripts/dojo/distill-antibodies.mjs [--dry-run]
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA_DIR = path.join(ROOT, '.agents', 'data', 'dojo');
const AB_PATH = path.join(DATA_DIR, 'antibodies.jsonl');
const DONE_PATH = path.join(DATA_DIR, 'distilled.json');
const DISTILL = path.join(ROOT, '.agents', 'skills', 'byebut-knowledge-distill', 'scripts', 'distill.mjs');
const DRY = process.argv.includes('--dry-run');

function loadJsonl(p) {
  if (!fs.existsSync(p)) return [];
  return fs.readFileSync(p, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}

const antibodies = loadJsonl(AB_PATH);
const done = fs.existsSync(DONE_PATH) ? JSON.parse(fs.readFileSync(DONE_PATH, 'utf8')) : {};

// solo el anticuerpo MÁS RECIENTE por agent+metric
const latest = new Map();
for (const a of antibodies) latest.set(`${a.agent}:${a.metric}`, a);

const pending = [...latest.values()].filter((a) => !done[`${a.agent}:${a.metric}`]);
console.log(`antibodies: ${antibodies.length} records, ${latest.size} únicos, ${pending.length} por destilar`);

let ok = 0;
for (const a of pending) {
  const conf = Math.min(0.9, Math.max(0.5, (a.fitness ?? 0.5) + 0.2));
  const args = [
    DISTILL,
    '--domain', 'dojo:antibodies',
    '--query', `¿Cómo debe ${a.agent} mejorar su ${a.metric}?`,
    '--summary', `Anticuerpo dojo (${a.ts?.slice(0, 10)}): ${a.agent} flaquea en ${a.metric}=${a.value} (fitness=${a.fitness}). Lección: ${a.lesson}. Fuente: scripts/dojo/runner.mjs leaderboard.`,
    '--files', 'scripts/dojo/runner.mjs,.agents/data/dojo/leaderboard.json',
    '--verify', 'node scripts/dojo/runner.mjs --status',
    '--confidence', String(conf),
  ];
  if (DRY) {
    console.log('  [dry]', a.agent, a.metric, `conf=${conf}`);
    continue;
  }
  const r = await new Promise((resolve) => {
    const p = spawn('node', args, { cwd: ROOT, windowsHide: true });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => resolve({ code, out: out.slice(-200) }));
  });
  if (r.code === 0) {
    done[`${a.agent}:${a.metric}`] = new Date().toISOString();
    ok++;
    console.log(`  ✓ ${a.agent}:${a.metric}`);
  } else {
    console.log(`  ✗ ${a.agent}:${a.metric} — ${r.out.slice(0, 120)}`);
  }
}

if (!DRY) fs.writeFileSync(DONE_PATH, JSON.stringify(done, null, 2));
console.log(`destilados: ${ok}/${pending.length}`);
