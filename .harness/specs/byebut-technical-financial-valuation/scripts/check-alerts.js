#!/usr/bin/env node
/**
 * check-alerts.js
 *
 * Compares the latest analysis run against the previous history entry and
 * emits GitHub Actions workflow annotations (warning / error) when thresholds
 * are breached.
 *
 * Exit codes:
 *   0 — no blocking errors (warnings may have been emitted)
 *   1 — hard error (e.g. SLOC collapsed — possible accidental deletion)
 *
 * Usage:
 *   node scripts/check-alerts.js <analysis-json-file>
 *   cat analysis.json | node scripts/check-alerts.js -
 *
 * Environment variables (all optional):
 *   VALUATION_SLOC_DROP_WARNING_PCT   — warn if SLOC drops by this % (default: 15)
 *   VALUATION_SLOC_DROP_ERROR_PCT     — error if SLOC drops by this % (default: 40)
 *   VALUATION_SLOC_SPIKE_WARNING_PCT  — warn if SLOC grows by this % (default: 50)
 *   VALUATION_SLOC_SPIKE_ERROR_PCT    — error if SLOC grows by this % (default: 150)
 *   GITHUB_ACTIONS                    — set to "true" by GitHub Actions automatically
 */

'use strict';

const fs = require('fs');
const path = require('path');

// ─── Thresholds ───────────────────────────────────────────────────────────────

const SLOC_DROP_WARN = parseFloat(process.env.VALUATION_SLOC_DROP_WARNING_PCT || '15');
const SLOC_DROP_ERROR = parseFloat(process.env.VALUATION_SLOC_DROP_ERROR_PCT || '40');
const SLOC_SPIKE_WARN = parseFloat(process.env.VALUATION_SLOC_SPIKE_WARNING_PCT || '50');
const SLOC_SPIKE_ERROR = parseFloat(process.env.VALUATION_SLOC_SPIKE_ERROR_PCT || '150');

// ─── GitHub Actions annotation helpers ───────────────────────────────────────

const isCI = process.env.GITHUB_ACTIONS === 'true';

function annotate(level, title, message) {
  if (isCI) {
    // GitHub Actions workflow command syntax
    console.log(`::${level} title=${title}::${message}`);
  } else {
    const prefix = level === 'error' ? '❌' : level === 'warning' ? '⚠️' : 'ℹ️';
    console.log(`${prefix} [${title}] ${message}`);
  }
}

function notice(title, message) {
  annotate('notice', title, message);
}
function warn(title, message) {
  annotate('warning', title, message);
}
function error(title, message) {
  annotate('error', title, message);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const HISTORY_FILE = path.resolve(__dirname, '..', 'reports', 'valuation_history.json');

function loadPreviousEntry() {
  if (!fs.existsSync(HISTORY_FILE)) return null;
  try {
    const history = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'));
    const entries = history.entries || [];
    // The last entry IS the one just appended by append-history.js, so we want
    // the second-to-last as the "previous" baseline.
    if (entries.length < 2) return null;
    return entries[entries.length - 2];
  } catch {
    return null;
  }
}

function readAnalysis() {
  const arg = process.argv[2];

  if (!arg || arg === '-') {
    const chunks = [];
    process.stdin.on('data', (c) => chunks.push(c));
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
  if (!fs.existsSync(filePath)) throw new Error(`File not found: ${filePath}`);
  return Promise.resolve(JSON.parse(fs.readFileSync(filePath, 'utf8')));
}

function pct(value, baseline) {
  if (baseline === 0) return 0;
  return ((value - baseline) / baseline) * 100;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  let analysis;
  try {
    analysis = await readAnalysis();
  } catch (err) {
    error('ValuationAlerts', `Could not read analysis: ${err.message}`);
    process.exit(1);
  }

  const currentSloc = typeof analysis.slocTotal === 'number' ? analysis.slocTotal : 0;
  const previous = loadPreviousEntry();

  if (!previous) {
    notice(
      'ValuationAlerts',
      `No previous history entry found — baseline established at SLOC=${currentSloc}. Alerts will activate on the next run.`
    );
    process.exit(0);
  }

  const baselineSloc = previous.slocTotal || 0;
  const delta = pct(currentSloc, baselineSloc);
  const absDelta = Math.abs(delta);

  console.log(
    `[check-alerts] Current SLOC: ${currentSloc} | Previous SLOC: ${baselineSloc} | Δ: ${delta.toFixed(1)}%`
  );

  let hasError = false;

  // ── SLOC drop checks ──────────────────────────────────────────────────────

  if (delta < 0) {
    if (absDelta >= SLOC_DROP_ERROR) {
      error(
        'ValuationAlerts:SlocCollapse',
        `SLOC dropped ${absDelta.toFixed(1)}% (from ${baselineSloc} to ${currentSloc}). ` +
          `Threshold: error at ${SLOC_DROP_ERROR}%. ` +
          `Possible accidental deletion — review diff before merging.`
      );
      hasError = true;
    } else if (absDelta >= SLOC_DROP_WARN) {
      warn(
        'ValuationAlerts:SlocDrop',
        `SLOC dropped ${absDelta.toFixed(1)}% (from ${baselineSloc} to ${currentSloc}). ` +
          `Threshold: warn at ${SLOC_DROP_WARN}%. ` +
          `Verify intentional deletions or refactors.`
      );
    }
  }

  // ── SLOC spike checks ─────────────────────────────────────────────────────

  if (delta > 0) {
    if (delta >= SLOC_SPIKE_ERROR) {
      error(
        'ValuationAlerts:SlocSpike',
        `SLOC grew ${delta.toFixed(1)}% (from ${baselineSloc} to ${currentSloc}). ` +
          `Threshold: error at ${SLOC_SPIKE_ERROR}%. ` +
          `Unusually large addition — check for accidental vendor/generated code inclusion.`
      );
      hasError = true;
    } else if (delta >= SLOC_SPIKE_WARN) {
      warn(
        'ValuationAlerts:SlocGrowth',
        `SLOC grew ${delta.toFixed(1)}% (from ${baselineSloc} to ${currentSloc}). ` +
          `Threshold: warn at ${SLOC_SPIKE_WARN}%.`
      );
    }
  }

  // ── Module changes ────────────────────────────────────────────────────────

  const currentModules = new Set(analysis.módulos || []);
  const previousModules = new Set(previous.módulos || []);

  const added = [...currentModules].filter((m) => !previousModules.has(m));
  const removed = [...previousModules].filter((m) => !currentModules.has(m));

  if (added.length > 0) {
    notice('ValuationAlerts:ModulesAdded', `New modules detected: ${added.join(', ')}`);
  }
  if (removed.length > 0) {
    warn(
      'ValuationAlerts:ModulesRemoved',
      `Modules no longer detected: ${removed.join(', ')} — verify intentional removal.`
    );
  }

  // ── Summary ───────────────────────────────────────────────────────────────

  if (!hasError) {
    const emoji = absDelta < 1 ? '✅' : absDelta < SLOC_DROP_WARN ? '✅' : '⚠️';
    console.log(`[check-alerts] ${emoji} Threshold checks passed. Delta=${delta.toFixed(1)}%`);
  }

  process.exit(hasError ? 1 : 0);
}

main();
