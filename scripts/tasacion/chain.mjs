#!/usr/bin/env node
/**
 * chain.mjs — Tamper-Evident Chain de Tasaciones
 *
 * FASE 3: Hash-chain para detectar modificaciones retroactivas del historial.
 *
 * Patrón:
 * - Cada tasación apunta a la anterior vía `parent_hash`
 * - `content_hash` = SHA256 del snapshot completo
 * - Cualquier modificación de un link anterior rompe la cadena
 * - Verificación criptográfica en <1 segundo
 *
 * Funciones:
 * 1. appendToChain(entry) — agrega nueva tasación a la cadena
 * 2. verifyChain() — verifica integridad de toda la cadena
 * 3. getChainHead() — retorna el último link de la cadena
 * 4. detectTampering() — detecta modificaciones, gaps, forks
 *
 * Storage:
 * - .agents/data/tasacion/chain.jsonl — append-only log de tasaciones
 *
 * Uso:
 * - Import desde collect.mjs para registrar cada run
 * - Ejecutar standalone: node scripts/tasacion/chain.mjs --verify
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const SCAN_ROOT = process.env.SCAN_ROOT || path.resolve(process.cwd());
const TASACION_DIR = path.join(SCAN_ROOT, '.agents', 'data', 'tasacion');
const CHAIN_LOG = path.join(TASACION_DIR, 'chain.jsonl');

// Asegurar que el directorio existe
if (!fs.existsSync(TASACION_DIR)) {
  fs.mkdirSync(TASACION_DIR, { recursive: true });
}

/**
 * Calcular SHA256 de un objeto
 */
function hashObject(obj) {
  const json = JSON.stringify(obj, Object.keys(obj).sort()); // deterministic order
  return crypto.createHash('sha256').update(json, 'utf8').digest('hex');
}

/**
 * Leer toda la cadena desde el log
 */
function readChain() {
  if (!fs.existsSync(CHAIN_LOG)) {
    return [];
  }

  return fs.readFileSync(CHAIN_LOG, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

/**
 * Obtener el último link de la cadena (head)
 */
export function getChainHead() {
  const chain = readChain();
  return chain.length > 0 ? chain[chain.length - 1] : null;
}

/**
 * 1. Agregar una nueva tasación a la cadena
 *
 * @param {Object} entry
 * @param {string} entry.run_id - ID del run de ground-truth
 * @param {string} entry.timestamp - ISO timestamp
 * @param {Object} entry.snapshot - snapshot completo de ground-truth
 * @param {string} [entry.valuation_md_path] - path al VALUATION_CURRENT.md
 * @returns {Object} chainLink con parent_hash, content_hash, chain_hash
 */
export function appendToChain(entry) {
  const head = getChainHead();
  const parent_hash = head ? head.chain_hash : '0'.repeat(64); // genesis si es el primero

  // Hash del contenido (snapshot completo)
  const content_hash = hashObject(entry.snapshot);

  // Hash del markdown de valuación (si existe)
  let valuation_md_hash = null;
  if (entry.valuation_md_path && fs.existsSync(entry.valuation_md_path)) {
    const mdContent = fs.readFileSync(entry.valuation_md_path, 'utf8');
    valuation_md_hash = crypto.createHash('sha256').update(mdContent, 'utf8').digest('hex');
  }

  // Chain hash = SHA256(parent_hash || content_hash)
  const chain_hash = crypto.createHash('sha256')
    .update(parent_hash + content_hash, 'utf8')
    .digest('hex');

  const chainLink = {
    run_id: entry.run_id,
    timestamp: entry.timestamp,
    parent_hash,
    content_hash,
    valuation_md_hash,
    chain_hash,
    git_sha: entry.snapshot.git_sha ?? null,
    piso_usd: entry.snapshot.valuation?.replication_cost_usd?.mid_usd ?? null,
    arr_usd: entry.snapshot.valuation?.headline?.arr_measured_usd ?? null,
    confidence_overall: entry.snapshot.valuation?.confidence?.overall ?? null,
  };

  // Append al log
  fs.appendFileSync(CHAIN_LOG, JSON.stringify(chainLink) + '\n');

  return chainLink;
}

/**
 * 2. Verificar integridad de toda la cadena
 *
 * @returns {Object} verification result
 */
export function verifyChain() {
  const chain = readChain();

  if (chain.length === 0) {
    return {
      status: 'empty',
      message: 'Chain vacía — todavía no hay tasaciones registradas',
      links: 0,
    };
  }

  const errors = [];
  let previousHash = '0'.repeat(64); // genesis

  for (let i = 0; i < chain.length; i++) {
    const link = chain[i];

    // Verificar que parent_hash apunta al anterior
    if (link.parent_hash !== previousHash) {
      errors.push({
        index: i,
        run_id: link.run_id,
        error: 'parent_hash_mismatch',
        expected: previousHash,
        actual: link.parent_hash,
      });
    }

    // Verificar que chain_hash es correcto
    const expectedChainHash = crypto.createHash('sha256')
      .update(link.parent_hash + link.content_hash, 'utf8')
      .digest('hex');

    if (link.chain_hash !== expectedChainHash) {
      errors.push({
        index: i,
        run_id: link.run_id,
        error: 'chain_hash_mismatch',
        expected: expectedChainHash,
        actual: link.chain_hash,
      });
    }

    previousHash = link.chain_hash;
  }

  if (errors.length > 0) {
    return {
      status: 'tampered',
      message: `Chain comprometida — ${errors.length} errors detectados`,
      links: chain.length,
      errors,
      first_tampered_index: errors[0].index,
      first_tampered_run_id: errors[0].run_id,
    };
  }

  return {
    status: 'verified',
    message: `Chain íntegra — ${chain.length} links verificados`,
    links: chain.length,
    head: chain[chain.length - 1],
    genesis: chain[0],
  };
}

/**
 * 3. Detectar gaps, forks, o modificaciones sospechosas
 *
 * @returns {Object} tampering detection result
 */
export function detectTampering() {
  const verification = verifyChain();

  if (verification.status === 'empty') {
    return { status: 'no_data', issues: [] };
  }

  if (verification.status === 'tampered') {
    return {
      status: 'tampered',
      issues: verification.errors.map((e) => ({
        severity: 'critical',
        type: e.error,
        run_id: e.run_id,
        index: e.index,
        message: `${e.error}: expected ${e.expected.slice(0, 16)}..., got ${e.actual.slice(0, 16)}...`,
      })),
    };
  }

  // Chain verificada, buscar otros issues
  const chain = readChain();
  const issues = [];

  // Detectar gaps de tiempo (>7 días entre tasaciones)
  for (let i = 1; i < chain.length; i++) {
    const prev = new Date(chain[i - 1].timestamp);
    const curr = new Date(chain[i].timestamp);
    const daysDiff = (curr - prev) / (1000 * 60 * 60 * 24);

    if (daysDiff > 7) {
      issues.push({
        severity: 'warning',
        type: 'time_gap',
        run_id: chain[i].run_id,
        index: i,
        message: `Gap de ${daysDiff.toFixed(1)} días entre tasaciones`,
      });
    }
  }

  // Detectar saltos grandes de valuación (>50% cambio)
  for (let i = 1; i < chain.length; i++) {
    const prev = chain[i - 1].piso_usd;
    const curr = chain[i].piso_usd;

    if (prev && curr && Math.abs(curr - prev) / prev > 0.5) {
      issues.push({
        severity: 'warning',
        type: 'valuation_spike',
        run_id: chain[i].run_id,
        index: i,
        message: `Piso cambió ${((curr - prev) / prev * 100).toFixed(1)}% (de $${prev.toLocaleString('en-US')} a $${curr.toLocaleString('en-US')})`,
      });
    }
  }

  // Detectar confianza que cae drásticamente (>20 puntos)
  for (let i = 1; i < chain.length; i++) {
    const prev = chain[i - 1].confidence_overall;
    const curr = chain[i].confidence_overall;

    if (prev && curr && (prev - curr) > 0.2) {
      issues.push({
        severity: 'info',
        type: 'confidence_drop',
        run_id: chain[i].run_id,
        index: i,
        message: `Confianza cayó ${((prev - curr) * 100).toFixed(0)} puntos (de ${(prev * 100).toFixed(0)}% a ${(curr * 100).toFixed(0)}%)`,
      });
    }
  }

  return {
    status: issues.length > 0 ? 'suspicious' : 'clean',
    issues,
    summary: {
      critical: issues.filter((i) => i.severity === 'critical').length,
      warnings: issues.filter((i) => i.severity === 'warning').length,
      info: issues.filter((i) => i.severity === 'info').length,
    },
  };
}

/**
 * 4. Obtener estadísticas de la cadena
 */
export function getChainStats() {
  const chain = readChain();

  if (chain.length === 0) {
    return { status: 'empty', links: 0 };
  }

  const first = chain[0];
  const last = chain[chain.length - 1];
  const timespan = new Date(last.timestamp) - new Date(first.timestamp);
  const days = timespan / (1000 * 60 * 60 * 24);

  return {
    status: 'computed',
    links: chain.length,
    first_run: first.run_id,
    last_run: last.run_id,
    first_timestamp: first.timestamp,
    last_timestamp: last.timestamp,
    timespan_days: days.toFixed(1),
    avg_runs_per_day: chain.length / days,
    head_chain_hash: last.chain_hash,
    genesis_chain_hash: first.chain_hash,
  };
}

// ─── CLI ─────────────────────────────────────────────────────────────────────

if (import.meta.url.startsWith('file:')) {
  const scriptPath = process.argv[1].replace(/\\/g, '/');
  const moduleUrl = import.meta.url.replace(/^file:\/\/\//, '');

  if (scriptPath.endsWith('chain.mjs') || moduleUrl.endsWith('chain.mjs')) {
    const args = process.argv.slice(2);

    if (args.includes('--verify')) {
      const verification = verifyChain();
      console.log(JSON.stringify(verification, null, 2));
    } else if (args.includes('--detect')) {
      const detection = detectTampering();
      console.log(JSON.stringify(detection, null, 2));
    } else if (args.includes('--stats')) {
      const stats = getChainStats();
      console.log(JSON.stringify(stats, null, 2));
    } else if (args.includes('--head')) {
      const head = getChainHead();
      console.log(JSON.stringify(head, null, 2));
    } else {
      console.log(`
Uso:
  node scripts/tasacion/chain.mjs --verify   # Verificar integridad de la cadena
  node scripts/tasacion/chain.mjs --detect   # Detectar tampering, gaps, spikes
  node scripts/tasacion/chain.mjs --stats    # Estadísticas de la cadena
  node scripts/tasacion/chain.mjs --head     # Mostrar último link
      `.trim());
    }
  }
}
