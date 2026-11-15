#!/usr/bin/env node
/**
 * EnvMesh — auditoría local de variables de entorno (modo offline).
 *
 * Compara los archivos .env declarados en envs/envs.json contra el
 * inventario declarativo. NUNCA imprime valores — solo nombres de clave.
 *
 * Uso:
 *   node scripts/envmesh/audit-env.mjs            # reporte humano
 *   node scripts/envmesh/audit-env.mjs --json     # JSON completo
 *   node scripts/envmesh/audit-env.mjs --target railway-backend
 *   node scripts/envmesh/audit-env.mjs --strict   # exit 1 si hay required faltantes
 *
 * Para drift remoto (Vercel/Railway) usar el agente:
 *   POST :8084/api/v1/subagents/execute {"agent_name":"EnvMeshAgent","parameters":{"mode":"full"}}
 */
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCHEMA_PATH = process.env.ENVMESH_SCHEMA_PATH || resolve(ROOT, 'envs/envs.json');

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has('--json');
const STRICT = args.has('--strict');
const targetFilter = (() => {
  const i = process.argv.indexOf('--target');
  return i > -1 ? process.argv[i + 1] : null;
})();

function loadSchema() {
  return JSON.parse(readFileSync(SCHEMA_PATH, 'utf8'));
}

function parseEnvFile(relPath) {
  const path = resolve(ROOT, relPath);
  if (!existsSync(path)) return { exists: false, presence: new Map(), duplicates: [] };
  const presence = new Map();
  const duplicates = [];
  const seen = new Set();
  for (const [i, raw] of readFileSync(path, 'utf8').split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const l = line.startsWith('export ') ? line.slice(7).trim() : line;
    const eq = l.indexOf('=');
    if (eq === -1) continue;
    const key = l.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = l.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
        (value.startsWith("'") && value.endsWith("'") && value.length >= 2)) {
      value = value.slice(1, -1);
    } else {
      value = (value.split(' #')[0] || '').trim();
    }
    if (seen.has(key)) duplicates.push(`${key}:${relPath}:${i + 1}`);
    else seen.add(key);
    presence.set(key, value.length > 0);
  }
  return { exists: true, presence, duplicates };
}

function auditLocalTarget(schema, target) {
  const merged = new Map();
  const duplicates = [];
  let filesRead = 0;
  const errors = [];
  for (const rel of target.env_files || []) {
    const parsed = parseEnvFile(rel);
    if (!parsed.exists) { errors.push(`${rel}: no existe`); continue; }
    filesRead++;
    for (const [k, v] of parsed.presence) merged.set(k, v);
    duplicates.push(...parsed.duplicates);
  }
  const declared = schema.vars.filter(v => (v.targets || []).includes(target.name));
  const required = new Set(
    schema.vars.filter(v => (v.required || []).includes(target.name)).map(v => v.key)
  );
  const declaredKeys = new Set(declared.map(v => v.key));

  const missingRequired = [], missingDeclared = [], emptyValues = [], undeclared = [];
  for (const v of declared) {
    if (!merged.has(v.key)) {
      (required.has(v.key) ? missingRequired : missingDeclared).push(v.key);
    } else if (merged.get(v.key) === false) {
      emptyValues.push(v.key);
    }
  }
  for (const key of merged.keys()) {
    if (!declaredKeys.has(key)) undeclared.push(key);
  }

  return {
    target: target.name,
    provider: target.provider,
    reachable: filesRead > 0,
    detail: errors.length ? errors.join('; ') : (filesRead === 0 ? 'ningún env_file existe' : null),
    present_count: merged.size,
    missing_required: missingRequired,
    missing_declared: missingDeclared,
    empty_values: emptyValues,
    undeclared: undeclared.slice(0, 50),
    undeclared_total: undeclared.length,
    duplicates,
  };
}

function main() {
  const schema = loadSchema();
  const targets = schema.targets.filter(t => t.provider === 'local');
  const audits = [];
  for (const t of targets) {
    if (targetFilter && t.name !== targetFilter) continue;
    audits.push(auditLocalTarget(schema, t));
  }

  const totals = {
    targets_audited: audits.length,
    targets_reachable: audits.filter(a => a.reachable).length,
    missing_required: audits.reduce((s, a) => s + a.missing_required.length, 0),
    missing_declared: audits.reduce((s, a) => s + a.missing_declared.length, 0),
    empty_values: audits.reduce((s, a) => s + a.empty_values.length, 0),
    undeclared: audits.reduce((s, a) => s + a.undeclared_total, 0),
    duplicates: audits.reduce((s, a) => s + a.duplicates.length, 0),
  };

  const report = {
    mode: 'local',
    tool: 'envmesh-audit-env.mjs',
    schema: SCHEMA_PATH,
    totals,
    audits,
    security_note: 'Solo nombres de clave — nunca valores.',
  };

  if (JSON_OUT) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log('EnvMesh audit (local) — schema:', SCHEMA_PATH);
    console.log('');
    for (const a of audits) {
      const status = a.reachable ? 'OK ' : 'ERR';
      console.log(`[${status}] ${a.target} (${a.provider}) — ${a.present_count} vars presentes`);
      if (a.detail) console.log(`      detail: ${a.detail}`);
      const show = (label, arr, max = 15) => {
        if (!arr.length) return;
        console.log(`      ${label} (${arr.length}):`);
        for (const k of arr.slice(0, max)) console.log(`        - ${k}`);
        if (arr.length > max) console.log(`        … +${arr.length - max} más`);
      };
      show('missing REQUIRED', a.missing_required);
      show('missing declared', a.missing_declared);
      show('empty values', a.empty_values);
      show('undeclared', a.undeclared);
      show('duplicates', a.duplicates);
    }
    console.log('');
    console.log('totals:', JSON.stringify(totals));
  }

  if (STRICT && totals.missing_required > 0) process.exit(1);
}

main();
