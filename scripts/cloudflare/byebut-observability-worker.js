/**
 * byebut-observability — Worker cron que absorbe analítica de Cloudflare
 * y la persiste en D1 (byebut-telemetry.edge_metrics) para el enjambre.
 *
 * - Cron: cada 15 min (configurado vía API de schedules).
 * - Fetch manual: /collect?key=<OBSERVE_KEY> dispara una corrida on-demand.
 * - Secrets: CF_API_TOKEN (API token de la cuenta), OBSERVE_KEY.
 * - Binding: DB -> D1 byebut-telemetry.
 */

const CF_API = 'https://api.cloudflare.com/client/v4';
const ZONE_TAG = '12f8677fcdcb23b39d9d40dd9f5b5d43';
const WINDOW_MIN = 15;

const COLLECT_QUERY = `query($zone:String!,$start:Time!,$end:Time!){
  viewer{zones(filter:{zoneTag:$zone}){
    totals:httpRequestsAdaptiveGroups(limit:1,filter:{datetime_geq:$start,datetime_leq:$end}){
      count
      sum{edgeResponseBytes}
    }
    byColo:httpRequestsAdaptiveGroups(limit:10,filter:{datetime_geq:$start,datetime_leq:$end},orderBy:[count_DESC]){
      count
      dimensions{coloCode}
    }
    byCountry:httpRequestsAdaptiveGroups(limit:10,filter:{datetime_geq:$start,datetime_leq:$end},orderBy:[count_DESC]){
      count
      dimensions{clientCountryName}
    }
  }}
}`;

async function graphql(token, query, variables) {
  const r = await fetch(`${CF_API}/graphql`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json();
  if (j.errors) throw new Error(`GraphQL: ${JSON.stringify(j.errors)}`);
  return j.data;
}

function topList(groups, dim) {
  return (groups || [])
    .map((g) => ({ k: g.dimensions?.[dim] || 'unknown', n: g.count || 0 }))
    .filter((x) => x.k !== 'unknown' || x.n > 0)
    .slice(0, 5);
}

async function collect(env) {
  const end = new Date();
  const start = new Date(end.getTime() - WINDOW_MIN * 60_000);
  const data = await graphql(env.CF_API_TOKEN, COLLECT_QUERY, {
    zone: ZONE_TAG,
    start: start.toISOString(),
    end: end.toISOString(),
  });
  const zone = data?.viewer?.zones?.[0] || {};
  const t = (zone.totals || [])[0] || {};
  const sum = t.sum || {};

  const row = {
    ts: end.toISOString(),
    window_start: start.toISOString(),
    window_end: end.toISOString(),
    requests: t.count ?? 0,
    bytes: sum.edgeResponseBytes ?? 0,
    threats: 0,
    cached_requests: 0,
    uniques: 0,
    top_colos: JSON.stringify(topList(zone.byColo, 'coloCode')),
    top_countries: JSON.stringify(topList(zone.byCountry, 'clientCountryName')),
    created_at: end.toISOString(),
  };

  await env.DB.prepare(
    `INSERT INTO edge_metrics
     (ts, window_start, window_end, requests, bytes, threats, cached_requests, uniques, top_colos, top_countries, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`
  )
    .bind(
      row.ts,
      row.window_start,
      row.window_end,
      row.requests,
      row.bytes,
      row.threats,
      row.cached_requests,
      row.uniques,
      row.top_colos,
      row.top_countries,
      row.created_at
    )
    .run();

  return row;
}

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      collect(env).catch((e) => console.error('[byebut-observability] cron falló:', e.message))
    );
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/health' || url.pathname.endsWith('/health')) {
      return Response.json({ service: 'byebut-observability', ts: new Date().toISOString() });
    }
    if (url.pathname === '/debug' || url.pathname.endsWith('/debug')) {
      const r = await fetch(`${CF_API}/zones?name=byebut.com`, {
        headers: { Authorization: `Bearer ${env.CF_API_TOKEN}` },
      });
      const j = await r.json().catch(() => null);
      return Response.json({ status: r.status, success: j && j.success, errors: j && j.errors });
    }
    if (url.pathname === '/collect' || url.pathname.endsWith('/collect')) {
      if (!env.OBSERVE_KEY || url.searchParams.get('key') !== env.OBSERVE_KEY) {
        return new Response('forbidden', { status: 403 });
      }
      try {
        const row = await collect(env);
        return Response.json({ ok: true, row });
      } catch (e) {
        return Response.json(
          {
            ok: false,
            error: e.message,
            debug: { tokenLen: (env.CF_API_TOKEN || '').length, hasDb: Boolean(env.DB) },
          },
          { status: 500 }
        );
      }
    }
    return new Response('not found', { status: 404 });
  },
};
