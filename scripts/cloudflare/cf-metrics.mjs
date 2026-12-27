#!/usr/bin/env node
/**
 * cf-metrics.mjs — Ingesta de analítica de Cloudflare hacia el repo.
 *
 * Consulta la GraphQL Analytics API de Cloudflare (zone httpRequests)
 * y apenda un snapshot JSONL en .agents/data/cloudflare/metrics.jsonl
 * para que el enjambre/batería pueda razonar sobre tráfico real del edge.
 *
 * Uso:
 *   node scripts/cloudflare/cf-metrics.mjs [--days 14] [--zone byebut.com] [--no-write]
 *
 * Env:
 *   CLOUDFLARE_API_TOKEN  (requerido; se lee de .env.local si no está en env)
 *   CF_ACCOUNT_ID         (opcional; default conocido de la cuenta ByeBut)
 *
 * Exit 0 = ok, 1 = error de config/API.
 */
import { readFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT_DIR = join(ROOT, '.agents', 'data', 'cloudflare');
const OUT_FILE = join(OUT_DIR, 'metrics.jsonl');
const DEFAULT_ZONE = 'byebut.com';
const DEFAULT_ACCOUNT = '3855e5c720be5faa832a4e663172a56e';

function parseArgs(argv) {
  const args = { days: 14, zone: DEFAULT_ZONE, write: true };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--days') args.days = parseInt(argv[++i], 10);
    else if (argv[i] === '--zone') args.zone = argv[++i];
    else if (argv[i] === '--no-write') args.write = false;
  }
  return args;
}

function loadToken() {
  if (process.env.CLOUDFLARE_API_TOKEN) return process.env.CLOUDFLARE_API_TOKEN.trim();
  try {
    const envLocal = readFileSync(join(ROOT, '.env.local'), 'utf8');
    const m = envLocal.match(/^CLOUDFLARE_API_TOKEN=["']?([^"'\r\n]+)/m);
    if (m) return m[1].trim();
  } catch {}
  return null;
}

async function cfFetch(path, token, init = {}) {
  const r = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  const j = await r.json().catch(() => null);
  if (!j || !j.success) {
    throw new Error(`CF API ${path} -> ${r.status} ${JSON.stringify(j && j.errors)}`);
  }
  return j.result;
}

async function graphql(token, query, variables) {
  const r = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json().catch(() => null);
  if (!j || j.errors) throw new Error(`GraphQL: ${JSON.stringify(j && j.errors)}`);
  return j.data;
}

async function main() {
  const args = parseArgs(process.argv);
  const token = loadToken();
  if (!token) {
    console.error('CLOUDFLARE_API_TOKEN no encontrado (.env.local o env)');
    process.exit(1);
  }

  const zones = await cfFetch(`/zones?name=${encodeURIComponent(args.zone)}`, token);
  const zone = zones && zones[0];
  if (!zone) {
    console.error(`Zona ${args.zone} no encontrada para este token`);
    process.exit(1);
  }

  const since = new Date(Date.now() - args.days * 86400_000).toISOString().slice(0, 10);
  const data = await graphql(
    token,
    `query($zone:String!,$since:Date!){
      viewer{zones(filter:{zoneTag:$zone}){
        httpRequests1dGroups(limit:40,filter:{date_geq:$since},orderBy:[date_DESC]){
          dimensions{date}
          sum{requests bytes threats cachedRequests}
          uniq{uniques}
        }
      }}
    }`,
    { zone: zone.id, since },
  );

  const groups = (data?.viewer?.zones?.[0]?.httpRequests1dGroups || []).map((g) => ({
    date: g.dimensions.date,
    requests: g.sum.requests,
    bytes: g.sum.bytes,
    threats: g.sum.threats,
    cachedRequests: g.sum.cachedRequests,
    uniques: g.uniq.uniques,
  }));

  const totals = groups.reduce(
    (acc, g) => ({
      requests: acc.requests + g.requests,
      bytes: acc.bytes + g.bytes,
      threats: acc.threats + g.threats,
      uniques: Math.max(acc.uniques, g.uniques),
    }),
    { requests: 0, bytes: 0, threats: 0, uniques: 0 },
  );

  const snapshot = {
    ts: new Date().toISOString(),
    zone: zone.name,
    zoneTag: zone.id,
    accountId: process.env.CF_ACCOUNT_ID || DEFAULT_ACCOUNT,
    windowDays: args.days,
    since,
    totals,
    daily: groups,
  };

  if (args.write) {
    mkdirSync(OUT_DIR, { recursive: true });
    appendFileSync(OUT_FILE, JSON.stringify(snapshot) + '\n');
  }

  console.log(`Cloudflare analytics — ${zone.name} (últimos ${args.days}d)`);
  console.log(`  requests: ${totals.requests.toLocaleString('es-UY')}  uniques/día pico: ${totals.uniques.toLocaleString('es-UY')}  threats: ${totals.threats}  bytes: ${(totals.bytes / 1e6).toFixed(1)} MB`);
  console.log(`  ${groups.length} días -> ${args.write ? OUT_FILE : '(no-write)'}`);
}

main().catch((e) => {
  console.error(`cf-metrics falló: ${e.message}`);
  process.exit(1);
});
