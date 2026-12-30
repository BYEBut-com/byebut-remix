#!/usr/bin/env node
/**
 * verify-claims.mjs — Claims ledger: promesa pública ↔ evidencia real.
 *
 * Lee .harness/claims-ledger.json y prueba la evidencia de cada claim:
 *   - type "http":   GET url (local por defecto; --prod usa prod_url o deriva
 *                    el dominio público). Espera expect_status (default 200).
 *   - type "route":  verifica que exista landing-next/src/app<route>/page.tsx
 *                    (o page.ts/route.ts) y hace GET a la landing local
 *                    (:3100) salvo --no-http.
 *   - type "manual": no probea; reporta el status declarado + verified_at.
 *
 * Resultado por claim:
 *   PASS  — probe ok (o manual con verified_at fresco)
 *   WARN  — probe ok pero status declarado es dev/unverified (candidato a subir)
 *   FAIL  — published y la evidencia no responde / falta la página
 *   SKIP  — evidencia no sondeable en este modo (deuda: no es PASS encubierto)
 *   STALE — claim manual cuya atestación verified_at supera MANUAL_STALE_DAYS
 *           (la promesa existe pero la evidencia envejeció — re-verificar)
 *
 * Exit code: 0 si no hay FAIL, 1 si hay al menos un claim publicado roto.
 *
 * Uso:
 *   node scripts/claims/verify-claims.mjs            # reporte humano
 *   node scripts/claims/verify-claims.mjs --json     # JSON
 *   node scripts/claims/verify-claims.mjs --prod     # probar contra prod
 *   node scripts/claims/verify-claims.mjs --md       # escribe reports/claims-latest.md
 *   node scripts/claims/verify-claims.mjs --no-http  # solo rutas/archivo (sin red)
 */

import { existsSync, readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const LEDGER_PATH = join(ROOT, '.harness', 'claims-ledger.json');
const LANDING_APP = join(ROOT, 'landing-next', 'src', 'app');

const JSON_OUT = process.argv.includes('--json');
const MD_OUT = process.argv.includes('--md');
const PROD = process.argv.includes('--prod');
const NO_HTTP = process.argv.includes('--no-http');

const LOCAL_API = 'http://127.0.0.1:3102';
const LOCAL_WEB = 'http://127.0.0.1:3100';
const PROD_API = 'https://api.byebut.com';
const PROD_WEB = 'https://byebut.com';

// Atestación manual más vieja que esto = STALE (evidencia vencida).
const MANUAL_STALE_DAYS = 30;
const HISTORY_PATH = join(ROOT, '.local-runtime', 'claims-history.jsonl');

// ---------- helpers ----------

function httpStatusOnce(url, timeoutMs = 30000) {
  return new Promise((resolveStatus) => {
    const mod = url.startsWith('https') ? httpsRequest : request;
    let settled = false;
    const finish = (r) => {
      if (settled) return;
      settled = true;
      resolveStatus(r);
    };
    let req;
    try {
      req = mod(url, { method: 'GET', timeout: timeoutMs, headers: { 'user-agent': 'byebut-claims-verify' } }, (res) => {
        res.resume();
        finish({ statusCode: res.statusCode ?? null });
      });
    } catch (e) {
      finish({ error: String(e?.message ?? e) });
      return;
    }
    req.on('timeout', () => {
      req.destroy();
      finish({ error: 'timeout' });
    });
    req.on('error', (e) => finish({ error: e.code || 'request_failed' }));
    req.end();
  });
}

// Reintenta 1 vez ante timeout/error de red — el host local saturado
// producía falsos FAIL en claims verify (timeout 5s con CPU/RAM al 85-88%).
async function httpStatus(url, timeoutMs = 30000) {
  let r = await httpStatusOnce(url, timeoutMs);
  if (r.error === 'timeout' || r.error === 'request_failed' || r.error === 'ECONNREFUSED' || r.error === 'ECONNRESET') {
    await new Promise((res) => setTimeout(res, 1500));
    r = await httpStatusOnce(url, timeoutMs);
  }
  return r;
}

// Busca la página que implementa una ruta de App Router:
// /dashboard/family → dashboard/family/page.tsx (o page.ts / route.ts).
// Soporta grupos de ruta (dashboard) y segmentos dinámicos ([id] matchea nada
// estático — se reporta como no resoluble y se trata como SKIP).
function resolveAppRoute(route) {
  const clean = route.split('?')[0].replace(/^\/+|\/+$/g, '');
  if (!clean) return { ok: true, file: '(root)' };
  const segments = clean.split('/');
  if (segments.some((s) => s.startsWith('['))) {
    return { ok: false, reason: 'ruta dinámica — verificar a mano' };
  }
  const dir = join(LANDING_APP, ...segments);
  for (const name of ['page.tsx', 'page.ts', 'page.jsx', 'page.js', 'route.ts', 'route.tsx']) {
    const p = join(dir, name);
    if (existsSync(p)) return { ok: true, file: p.slice(ROOT.length + 1) };
  }
  // Puede vivir dentro de un route group (auth), (dashboard), etc.
  // Búsqueda acotada: un nivel de grupo en cualquier posición.
  const groupDirs = existsSync(LANDING_APP)
    ? readdirDirs(LANDING_APP)
    : [];
  for (const g of groupDirs) {
    if (!g.startsWith('(')) continue;
    const p = join(LANDING_APP, g, ...segments);
    for (const name of ['page.tsx', 'page.ts', 'page.jsx', 'page.js', 'route.ts', 'route.tsx']) {
      const f = join(p, name);
      if (existsSync(f)) return { ok: true, file: f.slice(ROOT.length + 1) };
    }
  }
  return { ok: false, reason: `sin page/route en landing-next/src/app/${clean}` };
}

function readdirDirs(dir) {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
  } catch {
    return [];
  }
}

// ---------- probe por claim ----------

async function probeClaim(claim) {
  const ev = claim.evidence ?? {};
  if (ev.type === 'manual') {
    return { probe: 'manual', ok: !!claim.verified_at, detail: ev.note ?? 'atestación manual' };
  }
  if (ev.type === 'http') {
    if (NO_HTTP) return { probe: 'skipped', ok: null, detail: 'no-http' };
    let url = ev.url;
    if (PROD) {
      url = ev.prod_url ?? (url ? url.replace(LOCAL_API, PROD_API) : null);
      if (!url) return { probe: 'skipped', ok: null, detail: 'sin prod_url ni url local derivable' };
    }
    if (!url) return { probe: 'fail', ok: false, detail: 'evidence.http sin url' };
    const expect = ev.expect_status ?? 200;
    const r = await httpStatus(url);
    const ok = r.statusCode === expect;
    return { probe: 'http', ok, detail: `${url} → ${r.statusCode ?? r.error}` };
  }
  if (ev.type === 'routes') {
    // Varios paths públicos que deben existir y responder (p.ej. páginas legales).
    const list = Array.isArray(ev.routes) ? ev.routes : [];
    if (!list.length) return { probe: 'fail', ok: false, detail: 'evidence.routes vacío' };
    if (NO_HTTP) {
      const missing = list.filter((r) => !resolveAppRoute(r).ok);
      return missing.length
        ? { probe: 'file', ok: false, detail: `sin page: ${missing.join(', ')}` }
        : { probe: 'file', ok: true, detail: `${list.length} rutas con page` };
    }
    const base = PROD ? PROD_WEB : LOCAL_WEB;
    const bad = [];
    for (const r of list) {
      const res = resolveAppRoute(r);
      const http = await httpStatus(`${base}${r}`);
      const okHttp = http.statusCode === 200 || (http.statusCode >= 300 && http.statusCode < 400);
      if (!res.ok || !okHttp) bad.push(`${r}→${http.statusCode ?? http.error}${res.ok ? '' : ' (sin page)'}`);
    }
    return bad.length
      ? { probe: 'http', ok: false, detail: `rotas: ${bad.join(', ')}` }
      : { probe: 'http', ok: true, detail: `${list.length} rutas OK` };
  }
  if (ev.type === 'route') {
    const resolved = resolveAppRoute(ev.route ?? '');
    if (!resolved.ok) {
      // La página puede no existir como archivo estático pero servirse por
      // rewrite — si hay http habilitado, sondear la landing y decidir por status.
      if (!NO_HTTP) {
        const base = PROD ? PROD_WEB : LOCAL_WEB;
        const url = `${base}${ev.route}`;
        const r = await httpStatus(url);
        if (r.statusCode === 200) {
          return { probe: 'http', ok: true, detail: `${url} → 200 (sin page.tsx estático: ${resolved.reason})` };
        }
        if (r.statusCode === 404 || r.statusCode === 307 || r.statusCode === 308) {
          return { probe: 'fail', ok: false, detail: `${url} → ${r.statusCode} y ${resolved.reason}` };
        }
      }
      return { probe: 'fail', ok: false, detail: resolved.reason };
    }
    if (NO_HTTP) return { probe: 'file', ok: true, detail: resolved.file };
    const base = PROD ? PROD_WEB : LOCAL_WEB;
    const r = await httpStatus(`${base}${ev.route}`);
    // 200 ok; 3xx a login también cuenta como "la ruta existe" para dashboards
    // auth-gated (el middleware redirige). 404 = rota.
    const ok = r.statusCode === 200 || (r.statusCode >= 300 && r.statusCode < 400);
    return { probe: 'http', ok, detail: `${ev.route} (${resolved.file}) → ${r.statusCode ?? r.error}` };
  }
  return { probe: 'unknown', ok: null, detail: `type ${ev.type} no soportado` };
}

// ---------- main ----------

function classify(claim, probe) {
  if (probe.probe === 'skipped' || probe.probe === 'unknown') return 'SKIP';
  if (probe.ok === false) return claim.published ? 'FAIL' : 'WARN';
  if (probe.ok === true) {
    if (claim.status === 'dev' || claim.status === 'unverified') return 'WARN';
    // Atestación manual vencida: la evidencia existió pero envejeció.
    if (probe.probe === 'manual' && claim.verified_at) {
      const ageDays = (Date.now() - new Date(claim.verified_at).getTime()) / 86400000;
      if (Number.isFinite(ageDays) && ageDays > MANUAL_STALE_DAYS) return 'STALE';
    }
    return 'PASS';
  }
  return 'SKIP';
}

// Qué falló, qué lo alimenta y cómo resolverlo — la UI y session:next
// consumen estos campos en vez de re-interpretar el veredicto.
const VERDICT_META = {
  PASS: { reason: 'evidencia responde y madurez declarada alcanza', fix: null },
  WARN: { reason: 'evidencia viva pero status declarado dev/unverified — no es producción completa', fix: 'subir claim.status si hay E2E, o bajar published' },
  FAIL: { reason: 'claim publicado cuya evidencia no responde o falta la página', fix: 'arreglar el producto o bajar el claim en .harness/claims-ledger.json' },
  SKIP: { reason: 'evidencia no sondeable en este modo — deuda, no PASS encubierto', fix: 'dar evidencia http/route sondeable o bajar published' },
  STALE: { reason: `atestación manual mayor a ${MANUAL_STALE_DAYS} días — la evidencia envejeció`, fix: 're-verificar el claim y actualizar verified_at en el ledger' },
};

async function main() {
  if (!existsSync(LEDGER_PATH)) {
    console.error(`No existe ${LEDGER_PATH}`);
    process.exit(2);
  }
  const ledger = JSON.parse(readFileSync(LEDGER_PATH, 'utf8'));
  const claims = ledger.claims ?? [];

  // Probes con concurrencia acotada (default 4) — Promise.all sin límite
  // saturaba Next.js dev (:3100) y provocaba falsos 20 FAIL por timeout.
  const CONCURRENCY = Math.max(1, Number(process.env.CLAIMS_CONCURRENCY) || 4);
  const results = new Array(claims.length);
  let nextIdx = 0;
  async function worker() {
    while (nextIdx < claims.length) {
      const i = nextIdx++;
      const claim = claims[i];
      const probe = await probeClaim(claim);
      results[i] = { claim, probe, verdict: classify(claim, probe) };
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, claims.length) }, () => worker()));

  const counts = { PASS: 0, WARN: 0, FAIL: 0, SKIP: 0, STALE: 0 };
  for (const r of results) counts[r.verdict] = (counts[r.verdict] ?? 0) + 1;

  const enriched = results.map((r) => ({
    ...r,
    reason: VERDICT_META[r.verdict]?.reason ?? '',
    fix: VERDICT_META[r.verdict]?.fix ?? null,
    evidence: r.probe.detail,
  }));

  // Resultado siempre persistido: session-check, session:next, el deploy y
  // el Chat Hub leen .local-runtime/claims-latest.json sin re-correr probes.
  // claims-history.jsonl guarda el histórico con timestamp por corrida.
  try {
    const rtDir = join(ROOT, '.local-runtime');
    mkdirSync(rtDir, { recursive: true });
    const snapshot = {
      generated_at: new Date().toISOString(),
      mode: PROD ? 'prod' : 'local',
      counts,
      fails: results.filter((r) => r.verdict === 'FAIL').map((r) => r.claim.id),
      warns: results.filter((r) => r.verdict === 'WARN').map((r) => r.claim.id),
      stale: results.filter((r) => r.verdict === 'STALE').map((r) => r.claim.id),
      skips: results.filter((r) => r.verdict === 'SKIP').map((r) => r.claim.id),
      results: enriched.map((r) => ({
        id: r.claim.id,
        claim: r.claim.claim,
        surface: r.claim.surface,
        status: r.claim.status,
        published: r.claim.published,
        verdict: r.verdict,
        reason: r.reason,
        fix: r.fix,
        evidence: r.evidence,
      })),
    };
    writeFileSync(join(rtDir, 'claims-latest.json'), JSON.stringify(snapshot, null, 2));
    writeFileSync(
      HISTORY_PATH,
      JSON.stringify({ ts: snapshot.generated_at, mode: snapshot.mode, counts, fails: snapshot.fails, warns: snapshot.warns, stale: snapshot.stale }) + '\n',
      { flag: 'a' }
    );
  } catch {
    /* noop — la persistencia nunca rompe el gate */
  }

  if (JSON_OUT) {
    console.log(JSON.stringify({ generated_at: new Date().toISOString(), mode: PROD ? 'prod' : 'local', counts, results: enriched.map((r) => ({ id: r.claim.id, claim: r.claim.claim, surface: r.claim.surface, status: r.claim.status, published: r.claim.published, verdict: r.verdict, reason: r.reason, fix: r.fix, evidence: r.evidence })) }, null, 2));
  } else {
    console.log(`Claims ledger — modo ${PROD ? 'PROD' : 'local'}${NO_HTTP ? ' (sin http)' : ''}`);
    console.log(`${'='.repeat(78)}`);
    for (const r of results) {
      const icon = { PASS: '✅', WARN: '⚠️ ', FAIL: '❌', SKIP: '⏭️ ', STALE: '🕰️ ' }[r.verdict];
      console.log(`${icon} [${r.verdict}] ${r.claim.id}`);
      console.log(`     claim:    ${r.claim.claim}`);
      console.log(`     declared: ${r.claim.status}${r.claim.verified_at ? ` (verificado ${r.claim.verified_at})` : ''}`);
      console.log(`     probe:    ${r.probe.detail}`);
      if (r.verdict !== 'PASS') console.log(`     fix:      ${VERDICT_META[r.verdict]?.fix ?? '-'}`);
    }
    console.log(`${'='.repeat(78)}`);
    console.log(`Total: ${claims.length} claims — ✅ ${counts.PASS} · ⚠️ ${counts.WARN} · ❌ ${counts.FAIL} · ⏭️ ${counts.SKIP} · 🕰️ ${counts.STALE}`);
    if (counts.FAIL > 0) {
      console.log('FAIL = claim publicado cuya evidencia no responde. Corregir el claim o arreglar el producto.');
    }
    if (counts.WARN > 0) {
      console.log('WARN = evidencia viva pero madurez declarada baja (dev/unverified) — subir status si hay E2E.');
    }
    if (counts.SKIP > 0) {
      console.log('SKIP = evidencia no sondeable — deuda registrada, no cuenta como PASS.');
    }
    if (counts.STALE > 0) {
      console.log('STALE = atestación manual vencida (>30d) — re-verificar y actualizar verified_at.');
    }
  }

  if (MD_OUT) {
    const dir = join(ROOT, 'reports');
    mkdirSync(dir, { recursive: true });
    const lines = [
      `# Claims verify — ${new Date().toISOString()}`,
      '',
      `Modo: ${PROD ? 'prod' : 'local'} · Total ${claims.length} · PASS ${counts.PASS} · WARN ${counts.WARN} · FAIL ${counts.FAIL} · SKIP ${counts.SKIP} · STALE ${counts.STALE}`,
      '',
      '| Claim | Superficie | Declarado | Veredicto | Evidencia | Cómo resolver |',
      '|---|---|---|---|---|---|',
      ...results.map((r) => `| ${r.claim.id} | ${r.claim.surface} | ${r.claim.status} | ${r.verdict} | ${r.probe.detail.replace(/\|/g, '/')} | ${(VERDICT_META[r.verdict]?.fix ?? '').replace(/\|/g, '/')} |`),
      '',
    ];
    writeFileSync(join(dir, 'claims-latest.md'), lines.join('\n'));
    if (!JSON_OUT) console.log(`Reporte MD: reports/claims-latest.md`);
  }

  process.exit(counts.FAIL > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
