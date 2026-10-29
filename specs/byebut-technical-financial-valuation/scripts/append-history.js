#!/usr/bin/env node
/**
 * append-history.js
 *
 * Appends the current valuation run summary to reports/valuation_history.json.
 * Keeps the last MAX_ENTRIES entries (default 50, configurable via env).
 *
 * Usage (called by CI workflow after `analyze --json`):
 *   node scripts/append-history.js <analysis-json-file>
 *   cat analysis.json | node scripts/append-history.js -
 *
 * Environment variables (all optional):
 *   GITHUB_SHA        — commit SHA (provided automatically by GitHub Actions)
 *   GITHUB_REF_NAME   — branch/tag name
 *   VALUATION_MAX_HISTORY — max entries to keep (default: 50)
 */

'use strict';

const fs = require('fs');
const path = require('path');

// ─── Config ──────────────────────────────────────────────────────────────────

const HISTORY_FILE = path.resolve(__dirname, '..', 'reports', 'valuation_history.json');
const MAX_ENTRIES = parseInt(process.env.VALUATION_MAX_HISTORY || '50', 10);

// ─── Read analysis JSON ───────────────────────────────────────────────────────

function readAnalysis() {
  const arg = process.argv[2];

  if (!arg || arg === '-') {
    // Read from stdin
    const chunks = [];
    process.stdin.on('data', (chunk) => chunks.push(chunk));
    return new Promise((resolve, reject) => {
      process.stdin.on('end', () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch (e) {
          reject(new Error(`Invalid JSON from stdin: ${e.message}`));
        }
      });
      process.stdin.on('error', reject);
    });
  }

  const filePath = path.resolve(process.cwd(), arg);
  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }
  return Promise.resolve(JSON.parse(fs.readFileSync(filePath, 'utf8')));
}

// ─── Load or initialise history file ─────────────────────────────────────────

function loadHistory() {
  const dir = path.dirname(HISTORY_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  if (!fs.existsSync(HISTORY_FILE)) {
    return { version: 1, entries: [] };
  }

  try {
    return JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'));
  } catch {
    console.warn('[append-history] Corrupt history file — starting fresh.');
    return { version: 1, entries: [] };
  }
}

// ─── Build summary entry ──────────────────────────────────────────────────────

function buildEntry(analysis) {
  return {
    timestamp: analysis.timestamp || new Date().toISOString(),
    commitSha: process.env.GITHUB_SHA || 'local',
    branch: process.env.GITHUB_REF_NAME || 'local',
    workspace: analysis.workspace || '.',
    slocTotal: typeof analysis.slocTotal === 'number' ? analysis.slocTotal : 0,
    slocPorLenguaje: analysis.slocPorLenguaje || {},
    módulos: Array.isArray(analysis.módulos) ? analysis.módulos : [],
    // valorate output also carries a valuation range — include if present
    valuationRange: analysis.resumen?.rangoDeValoración || analysis.valoración || null,
  };
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  let analysis;
  try {
    analysis = await readAnalysis();
  } catch (err) {
    console.error(`[append-history] Error reading analysis: ${err.message}`);
    process.exit(1);
  }

  const history = loadHistory();
  const entry = buildEntry(analysis);

  history.entries.push(entry);

  // Trim to MAX_ENTRIES (keep most recent)
  if (history.entries.length > MAX_ENTRIES) {
    history.entries = history.entries.slice(history.entries.length - MAX_ENTRIES);
  }

  fs.writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2) + '\n', 'utf8');

  console.log(
    `[append-history] History updated → ${history.entries.length} entries (max ${MAX_ENTRIES})`
  );
  console.log(
    `[append-history] Latest: SLOC=${entry.slocTotal} commit=${entry.commitSha.slice(0, 8)} branch=${entry.branch}`
  );
}

main();
