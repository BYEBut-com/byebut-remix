#!/usr/bin/env node
/**
 * mine-claims.mjs — Minero de claims desde el content store de la landing.
 *
 * Lee server/seed/landing-content.json (el copy público que sirve
 * GET /api/v1/landing/content) y genera entradas draft para
 * .harness/claims-ledger.json con evidencia http contra ese mismo endpoint.
 *
 * Modos:
 *   (default)   dry-run: muestra qué claims minaría y cuáles ya existen
 *   --write     mergea los faltantes en el ledger (status 'wired',
 *               verified_at null — la evidencia prueba que el copy se sirve,
 *               no que la feature funcione; subir a verified exige E2E)
 *   --check     solo reporta drift (claims minados sin entrada en ledger);
 *               exit 1 si hay secciones/segmentos públicos sin claim —
 *               útil como gate: copy nuevo sin claim = FAIL
 *
 * Uso:
 *   node scripts/claims/mine-claims.mjs
 *   node scripts/claims/mine-claims.mjs --write
 *   node scripts/claims/mine-claims.mjs --check
 *   node scripts/claims/mine-claims.mjs --json
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SEED_PATH = join(ROOT, 'server', 'seed', 'landing-content.json');
const LEDGER_PATH = join(ROOT, '.harness', 'claims-ledger.json');

const WRITE = process.argv.includes('--write');
const CHECK = process.argv.includes('--check');
const JSON_OUT = process.argv.includes('--json');

function minedClaims() {
  if (!existsSync(SEED_PATH)) return [];
  const seed = JSON.parse(readFileSync(SEED_PATH, 'utf8'));
  const items = seed.items ?? [];
  const out = [];
  for (const item of items) {
    const seg = item.segment === '*' ? 'global' : item.segment;
    const headline = item.fields?.headline ?? item.fields?.title ?? item.section_id;
    const cta = item.fields?.cta ? ` CTA: "${item.fields.cta}"` : '';
    const qs = item.segment && item.segment !== '*' ? `?segment=${item.segment}&locale=es` : '?locale=es';
    out.push({
      id: `content.${item.section_id}.${seg}`,
      surface: `landing:content/${item.section_id}/${item.segment}`,
      claim: `${item.section_id} (${item.segment}): ${String(headline).slice(0, 90)}${cta}`,
      kind: item.section_id === 'hero' ? 'cta' : 'feature',
      published: true,
      status: 'wired',
      evidence: {
        type: 'http',
        url: `http://127.0.0.1:3102/api/v1/landing/content${qs}`,
        prod_url: `https://api.byebut.com/api/v1/landing/content${qs}`,
        expect_status: 200,
        note: `content store sirve section=${item.section_id} segment=${item.segment}`,
      },
      verified_at: null,
      owner: 'landing-content',
    });
  }
  return out;
}

const mined = minedClaims();
const ledger = existsSync(LEDGER_PATH) ? JSON.parse(readFileSync(LEDGER_PATH, 'utf8')) : { claims: [] };
const existing = new Set((ledger.claims ?? []).map((c) => c.id));
const missing = mined.filter((c) => !existing.has(c.id));
const stale = [...existing].filter((id) => id.startsWith('content.') && !mined.some((c) => c.id === id));

if (JSON_OUT) {
  console.log(JSON.stringify({ mined: mined.length, missing: missing.map((c) => c.id), stale, wrote: WRITE }, null, 2));
} else {
  console.log(`mine-claims: ${mined.length} items en landing-content.json`);
  console.log(`  ya en ledger: ${mined.length - missing.length}`);
  console.log(`  faltantes:    ${missing.length}${missing.length ? ` (${missing.map((c) => c.id).join(', ')})` : ''}`);
  if (stale.length) console.log(`  stale (en ledger, ya no se minan): ${stale.join(', ')}`);
  if (WRITE && missing.length) console.log(`  --write: ${missing.length} claims agregados`);
  if (CHECK && missing.length) console.log('  CHECK FAIL: copy público sin claim en el ledger');
}

if (WRITE && missing.length) {
  ledger.claims = [...(ledger.claims ?? []), ...missing];
  ledger.generated_at = new Date().toISOString().slice(0, 10);
  writeFileSync(LEDGER_PATH, JSON.stringify(ledger, null, 2) + '\n');
}

process.exit(CHECK && missing.length ? 1 : 0);
