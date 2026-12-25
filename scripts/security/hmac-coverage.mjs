#!/usr/bin/env node
/**
 * hmac-coverage.mjs — Matriz de cobertura HMAC service-to-service.
 *
 * Escanea el repo y clasifica cada caller/guard del canal sidecar:
 *   - senders TS (server/, scripts/) que setean `x-sidecar-key`
 *   - senders Rust (crates rust-…/src) que setean el header estático
 *   - guards Rust que llaman `guard_check`/`sidecar_auth::check`
 *   - guards TS/Express que validan `x-sidecar-key` inbound
 *
 * Estado por caller:
 *   signed-axios  → cubierto por installSidecarAxiosInterceptor (auto-firma)
 *   signed-fetch  → cubierto por el wrapper global de fetch (solo proceso API)
 *   signed-manual → usa sidecarSignatureHeaders/signedSidecarHeaders/sign_reqwest
 *   legacy        → solo x-sidecar-key (pendiente de migración)
 *   guard         → lado verificador
 *
 * Salida: .local-runtime/hmac-coverage.json + tabla por stdout.
 * Exit 1 si hay senders legacy en rutas críticas (server/services|routes|cron).
 *
 * Uso: node scripts/security/hmac-coverage.mjs [--json] [--strict]
 */
import { readdirSync, readFileSync, statSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(import.meta.url), '..', '..', '..');
const OUT_DIR = join(ROOT, '.local-runtime');
const OUT_JSON = join(OUT_DIR, 'hmac-coverage.json');
const OUT_MD = join(OUT_DIR, 'hmac-coverage.md');
const STRICT = process.argv.includes('--strict');
const JSON_ONLY = process.argv.includes('--json');

const SKIP_DIRS = new Set([
  'node_modules', '.git', '.next', 'dist', 'target', 'coverage', '.local-runtime',
]);

function* walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (e.name.startsWith('.') && e.name !== '.agents') continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) yield* walk(p);
    } else if (/\.(ts|tsx|mts|cts|js|mjs|cjs|rs)$/.test(e.name) && !/\.(test|spec|d)\./.test(e.name)) {
      yield p;
    }
  }
}

const SCAN_ROOTS = ['server', 'scripts', 'rust-sidecar', 'rust-sidecar-core', 'rust-autonomous-sidecar',
  'rust-prediction-sidecar', 'rust-media-sidecar', 'rust-game-dev-sidecar', 'rust-llm-sidecar',
  'rust-dev-core-gateway', 'rust-tech-lead-sidecar', 'rust-superarita-sidecar', 'rust-pnl-sidecar',
  'rust-shared-modules', 'rust-ws-sidecar'];

const rows = [];

// Archivos Rust que mencionan x-sidecar-key pero NO son senders
// service-to-service (verificado a mano 2026-12-28 durante la migración).
// Cada entrada exige motivo auditable — si alguno empieza a enviar de
// verdad, hay que firmarlo y sacarlo de esta lista.
const RUST_NON_SENDERS = {
  'rust-sidecar/src/websocket/axum_server.rs':
    'único reqwest saliente es PostgREST/Supabase (apikey+Authorization); el resto son guards inbound',
  'rust-autonomous-sidecar/src/agent_contracts.rs':
    'strings de contrato/documentación, sin código de red',
  'rust-autonomous-sidecar/src/main.rs':
    'guard inbound sidecar_api_key_guard + probes /health sin key (bypass del guard)',
  'rust-autonomous-sidecar/src/subagents/mod.rs':
    'solo comentarios',
  'rust-prediction-sidecar/src/api/market_data.rs':
    'comentarios/docs + API externa api.mercadolibre.com con bearer (no service-to-service)',
  'rust-prediction-sidecar/src/main.rs':
    'guard inbound sidecar_api_key_guard',
  'rust-game-dev-sidecar/src/main.rs':
    'guard inbound sidecar_api_key_guard',
  'rust-dev-core-gateway/src/proxy/mod.rs':
    'proxy que reenvía headers del cliente; no setea x-sidecar-key estático',
};

function addRow(file, lang, kind, status, detail) {
  rows.push({
    file: relative(ROOT, file).replace(/\\/g, '/'),
    lang,
    kind, // sender | guard
    status, // signed-axios|signed-fetch|signed-manual|legacy|guard-ok|guard-none
    detail,
  });
}

for (const root of SCAN_ROOTS) {
  const abs = join(ROOT, root);
  if (!existsSync(abs)) continue;
  for (const file of walk(abs)) {
    let src;
    try {
      src = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const rel = relative(ROOT, file).replace(/\\/g, '/');
    const isRs = file.endsWith('.rs');
    const isTs = /\.(ts|tsx|mts|cts|js|mjs|cjs)$/.test(file);
    if (!isRs && !isTs) continue;

    const hasStaticKey = src.includes('x-sidecar-key') || src.includes('HEADER_KEY');
    const hasSigManual =
      src.includes('sidecarSignatureHeaders') ||
      src.includes('signedSidecarHeaders') ||
      src.includes('signedFetch') ||
      src.includes('sign_reqwest') ||
      src.includes('sidecar_auth::sign(');
    const isGuard =
      src.includes('guard_check') ||
      src.includes('sidecar_auth::check') ||
      src.includes('x-sidecar-sig');

    if (isRs) {
      if (src.includes('guard_check') || (src.includes('sidecar_auth') && src.includes('check('))) {
        addRow(file, 'rust', 'guard', 'guard-ok', 'verifica firma HMAC');
      }
      if (hasStaticKey && !hasSigManual) {
        // ¿setea el header en un request saliente? heurística: header( o insert
        const sends = /\.header\(|insert\(|headers!|HeaderName/.test(src);
        const exempt = RUST_NON_SENDERS[rel];
        if (exempt) {
          addRow(file, 'rust', 'sender', 'exempt', exempt);
        } else {
          addRow(file, 'rust', sends ? 'sender' : 'guard', sends ? 'legacy' : 'guard-none',
            sends ? 'x-sidecar-key sin sign_reqwest' : 'mención de header sin send claro');
        }
      } else if (hasStaticKey && hasSigManual) {
        addRow(file, 'rust', 'sender', 'signed-manual', 'usa sign_reqwest/sidecar_auth');
      }
      continue;
    }

    // TS/JS
    if (!hasStaticKey) continue;
    const inServerRuntime = rel.startsWith('server/');
    const usesAxios = /from ['"]axios['"]|require\(['"]axios['"]\)|import axios/.test(src);
    const usesFetch = /\bfetch\(/.test(src);

    if (hasSigManual) {
      addRow(file, 'ts', 'sender', 'signed-manual', 'firma explícita');
    } else if (usesAxios && inServerRuntime) {
      addRow(file, 'ts', 'sender', 'signed-axios', 'auto-firma vía interceptor (x-sidecar-key presente)');
    } else if (usesFetch && inServerRuntime) {
      addRow(file, 'ts', 'sender', 'signed-fetch', 'auto-firma vía wrapper global fetch (proceso API)');
    } else if (usesAxios || usesFetch) {
      addRow(file, 'ts', 'sender', 'legacy',
        `${usesAxios ? 'axios' : 'fetch'} fuera del proceso API (script/testing) — sin auto-firma`);
    } else {
      addRow(file, 'ts', 'guard', 'guard-none', 'solo menciona el header (¿guard Express?)');
    }
  }
}

// ── Resumen ────────────────────────────────────────────────────────────
const senders = rows.filter((r) => r.kind === 'sender');
const guards = rows.filter((r) => r.kind === 'guard');
const byStatus = {};
for (const r of senders) byStatus[r.status] = (byStatus[r.status] || 0) + 1;

const legacyCritical = senders.filter(
  (r) => r.status === 'legacy' && /^(server\/(services|routes|cron)\/)/.test(r.file)
);

if (!JSON_ONLY) {
  console.log('=== HMAC coverage matrix ===');
  console.log(`senders: ${senders.length} · guards: ${guards.length}`);
  console.log('por status:', JSON.stringify(byStatus));
  if (legacyCritical.length) {
    console.log(`\n⚠ legacy en runtime crítico (${legacyCritical.length}):`);
    for (const r of legacyCritical) console.log(`  - ${r.file} (${r.detail})`);
  }
  const rustLegacy = senders.filter((r) => r.lang === 'rust' && r.status === 'legacy');
  if (rustLegacy.length) {
    console.log(`\n⚠ senders Rust sin firma (${rustLegacy.length}):`);
    for (const r of rustLegacy.slice(0, 20)) console.log(`  - ${r.file}`);
    if (rustLegacy.length > 20) console.log(`  … y ${rustLegacy.length - 20} más`);
  }
}

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(
  OUT_JSON,
  JSON.stringify(
    {
      generated_at: new Date().toISOString(),
      totals: { senders: senders.length, guards: guards.length, by_status: byStatus },
      legacy_critical: legacyCritical.map((r) => r.file),
      rows,
    },
    null,
    2
  )
);

const md = [
  '# HMAC coverage matrix',
  '',
  `Generado: ${new Date().toISOString()} — \`node scripts/security/hmac-coverage.mjs\``,
  '',
  `Senders: ${senders.length} · Guards: ${guards.length}`,
  '',
  '| status | count |',
  '|---|---|',
  ...Object.entries(byStatus).map(([k, v]) => `| ${k} | ${v} |`),
  '',
  '## Senders',
  '',
  '| file | lang | status | detalle |',
  '|---|---|---|---|',
  ...senders.map((r) => `| ${r.file} | ${r.lang} | ${r.status} | ${r.detail} |`),
  '',
  '## Guards',
  '',
  '| file | lang | status |',
  '|---|---|---|',
  ...guards.map((r) => `| ${r.file} | ${r.lang} | ${r.status} |`),
].join('\n');
writeFileSync(OUT_MD, md);

if (!JSON_ONLY) console.log(`\nmatrix → ${relative(ROOT, OUT_JSON)} + .md`);
if (STRICT && (legacyCritical.length > 0 || senders.some((r) => r.status === 'legacy' && r.lang === 'rust'))) {
  process.exit(1);
}
