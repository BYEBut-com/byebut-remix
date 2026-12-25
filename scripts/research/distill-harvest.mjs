#!/usr/bin/env node
/**
 * distill-harvest.mjs — Zona 1 (staging, metadata-only, fuera del RAG).
 *
 * Lee `.harness/knowledge-domains.json` y cosecha candidatos públicos con
 * provenance, licencia, fecha de publicación, métricas de credibilidad,
 * content_sha256 y simhash64 hacia:
 *   .agents/data/public-research/staging/raw_candidates.jsonl
 *
 * Fuentes soportadas (todas gratuitas/public API, sin scraping):
 *   - github_velocity: GitHub Search API (created:>/pushed:>) + delta de stars
 *   - stackexchange: preguntas + top answers (accepted/high-score) por site/tag
 *   - arxiv: Atom XML (id, title, summary, published, categories) + OpenAlex citations
 *   - official_rss: feeds RSS 2.0 / Atom oficiales (Next.js, Rust, Supabase, etc.)
 *   - npm_stats: api.npmjs.org/downloads/point/last-month
 *   - hackernews: Algolia search_by_date con filtro de recencia y points
 *   - reddit: opcional detrás de REDDIT_OAUTH_TOKEN (sin token → skipped_no_auth)
 *
 * Google Trends queda marcado manual_t3 en el manifiesto (sin API oficial estable).
 *
 * Uso:
 *   node scripts/research/distill-harvest.mjs --domains codebase,ai_ml,frontend --per-query 4
 *   node scripts/research/distill-harvest.mjs --sources github_velocity,official_rss,npm_stats,hackernews --dry-run
 */

import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publishEvent } from '../agent-observer/event_bus.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const MANIFEST_PATH = join(ROOT, '.harness', 'knowledge-domains.json');
const UA = 'ByeBut-DistillLoop/1.0 (+https://byebut.com; public metadata research)';

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : dflt;
};
const DRY_RUN = args.includes('--dry-run');
const PER_QUERY = Math.max(1, Math.min(20, Number(opt('per-query', 3)) || 3));
const MAX_AGE_DAYS = Math.max(30, Number(opt('max-age-days', 365)) || 365);
const ONLY_DOMAINS = opt('domains', '')
  ? new Set(opt('domains', '').split(',').map((s) => s.trim()).filter(Boolean))
  : null;
const ONLY_SOURCES = opt('sources', '')
  ? new Set(opt('sources', '').split(',').map((s) => s.trim()).filter(Boolean))
  : null;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
const STAGING_DIR = join(ROOT, manifest.canonical_zones.staging_dir);
const SNAP_DIR = join(ROOT, manifest.canonical_zones.snapshots_dir);
const RAW_FILE = join(STAGING_DIR, 'raw_candidates.jsonl');
const GH_SNAP_FILE = join(SNAP_DIR, 'github_snapshots.json');

const GH_TOKEN = (process.env.GITHUB_TOKEN || '').trim();
const REDDIT_TOKEN = (process.env.REDDIT_OAUTH_TOKEN || '').trim();

// ── Hashing & SimHash64 (dedup exacto + near-dup) ──────────────────────────
function normalizeText(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sha256Hex(s) {
  return createHash('sha256').update(normalizeText(s)).digest('hex');
}

export function simhash64(text) {
  const tokens = normalizeText(text).split(' ').filter((t) => t.length > 2);
  if (!tokens.length) return '0000000000000000';
  const weights = new Int32Array(64);
  for (const tok of tokens) {
    const digest = createHash('sha256').update(tok).digest();
    const hi = digest.readUInt32BE(0);
    const lo = digest.readUInt32BE(4);
    for (let i = 0; i < 32; i++) {
      weights[i] += (lo >>> i) & 1 ? 1 : -1;
      weights[32 + i] += (hi >>> i) & 1 ? 1 : -1;
    }
  }
  let outHi = 0;
  let outLo = 0;
  for (let i = 0; i < 32; i++) {
    if (weights[i] > 0) outLo |= 1 << i;
    if (weights[32 + i] > 0) outHi |= 1 << i;
  }
  return (
    (outHi >>> 0).toString(16).padStart(8, '0') +
    (outLo >>> 0).toString(16).padStart(8, '0')
  );
}

function technicalDensity(text) {
  const s = String(text || '');
  if (s.length < 40) return 0.1;
  const lower = s.toLowerCase();
  const codeHits = (s.match(/[`{}()[\];=><]|::|->|fn |async |await |SELECT |CREATE TABLE|HTTP \d{3}|\bv?\d+\.\d+/g) || []).length;
  const numberHits = (s.match(/\b\d+(?:\.\d+)?(?:ms|s|%|x|kb|mb|gb|tok|rps|hz)?\b/gi) || []).length;
  const techTerms = (lower.match(/\b(benchmark|latency|throughput|algorithm|compiler|regression|evaluation|complexity|parallelism|memory|cache|index|schema|protocol|verification|calibration|entropy|gradient|quantization|embedding|fts5|sqlite|postgres|theorem|bounds|ablation)\b/g) || []).length;
  const fluffHits = (lower.match(/\b(revolutionary|game-changing|skyrocket|unlock your|seamless|10x your|ultimate guide|best ever|magic|mind-blowing|disruptive synergy)\b/g) || []).length;
  const density = Math.min(1, 0.25 + (codeHits * 0.08) + (numberHits * 0.05) + (techTerms * 0.06) - (fluffHits * 0.15));
  return Number(Math.max(0.05, density).toFixed(3));
}

function stripHtml(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function xmlTag(block, name) {
  const re = new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i');
  const m = block.match(re);
  return m ? stripHtml(m[1]) : '';
}

function xmlAttr(block, tag, attr) {
  const re = new RegExp(`<${tag}[^>]*\\b${attr}=["']([^"']+)["']`, 'i');
  const m = block.match(re);
  return m ? m[1].trim() : '';
}

async function fetchJson(url, headers = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'user-agent': UA, accept: 'application/json', ...headers },
    });
    if (!res.ok) {
      let detail = '';
      try { detail = (await res.text()).slice(0, 200); } catch { /* ignore */ }
      throw new Error(`HTTP ${res.status}${detail ? ` ${detail}` : ''}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url, headers = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'user-agent': UA, ...headers },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function isoDateDaysAgo(days) {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

function loadJson(path, fallback) {
  try {
    return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback;
  } catch {
    return fallback;
  }
}

function loadExistingHashes() {
  const seen = new Set();
  if (!existsSync(RAW_FILE)) return seen;
  for (const line of readFileSync(RAW_FILE, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const rec = JSON.parse(line);
      if (rec.candidate_id) seen.add(rec.candidate_id);
      if (rec.content_sha256) seen.add(rec.content_sha256);
    } catch { /* ignore malformed historical line */ }
  }
  return seen;
}

function makeCandidate({
  domain,
  source_kind,
  title,
  summary_seed,
  url,
  published_at,
  license_spdx,
  metrics,
  evergreen = false,
  tags = [],
  verifiable_refs = [],
}) {
  const maxExt = manifest.quality_gate.anti_verbatim_max_chars || 400;
  const boundedExcerpt = String(summary_seed || '').replace(/\s+/g, ' ').trim().slice(0, maxExt);
  const contentBasis = `${title} ${boundedExcerpt}`;
  const content_sha256 = sha256Hex(contentBasis);
  const candidate_id = createHash('sha256')
    .update(`${domain}\0${source_kind}\0${url}`)
    .digest('hex')
    .slice(0, 24);
  return {
    candidate_id,
    domain,
    source: {
      kind: source_kind,
      url,
      retrieved_at: new Date().toISOString(),
      published_at: published_at || null,
      license_spdx: license_spdx || null,
      license_status: license_spdx ? 'identified' : 'unknown',
    },
    title: String(title || '').slice(0, 200),
    excerpt_bounded: boundedExcerpt,
    evergreen,
    tags: tags.slice(0, 12),
    metrics: metrics || {},
    verifiable_refs: verifiable_refs.slice(0, 6),
    technical_density: technicalDensity(contentBasis),
    content_sha256,
    simhash64: simhash64(contentBasis),
    promotion_status: 'pending_gate',
  };
}

// ── Source adapters ────────────────────────────────────────────────────────
async function harvestGitHubVelocity(domain, cfg, ghSnaps) {
  const out = [];
  const pushedAfter = isoDateDaysAgo(MAX_AGE_DAYS);
  const minStars = cfg.credibility_min?.github_stars ?? 20;
  const headers = { accept: 'application/vnd.github+json' };
  if (GH_TOKEN) headers.authorization = `Bearer ${GH_TOKEN}`;

  for (const q of (cfg.github_queries || []).slice(0, 2)) {
    const fullQ = `${q} pushed:>${pushedAfter} stars:>=${minStars}`;
    const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(fullQ)}&sort=stars&order=desc&per_page=${PER_QUERY}`;
    const body = await fetchJson(url, headers);
    for (const item of body.items || []) {
      const full = item.full_name;
      if (!full || !item.html_url) continue;
      const nowMs = Date.now();
      const prev = ghSnaps[full];
      const stars = Number(item.stargazers_count || 0);
      let starsPerDay = null;
      if (prev && prev.stars != null && prev.ts) {
        const dtDays = Math.max(1 / 24, (nowMs - prev.ts) / 86_400_000);
        starsPerDay = Number(((stars - prev.stars) / dtDays).toFixed(2));
      } else if (item.created_at) {
        const ageDays = Math.max(1, (nowMs - Date.parse(item.created_at)) / 86_400_000);
        starsPerDay = Number((stars / ageDays).toFixed(2));
      }
      ghSnaps[full] = { stars, ts: nowMs };
      const spdx = item.license?.spdx_id && item.license.spdx_id !== 'NOASSERTION'
        ? item.license.spdx_id
        : null;
      const desc = item.description || '';
      out.push(makeCandidate({
        domain,
        source_kind: 'github_velocity',
        title: `${full} (${item.language || 'multi'})`,
        summary_seed: `${desc} | lang=${item.language || 'unknown'} stars=${stars} velocity=${starsPerDay ?? 'n/a'}/d topics=${(item.topics || []).slice(0, 6).join(',')}`,
        url: item.html_url,
        published_at: item.pushed_at || item.updated_at,
        license_spdx: spdx,
        metrics: { stars, forks: item.forks_count || 0, stars_per_day: starsPerDay, open_issues: item.open_issues_count || 0 },
        evergreen: cfg.ttl_days === null,
        tags: item.topics || [],
        verifiable_refs: [item.html_url],
      }));
    }
    await sleep(GH_TOKEN ? 1200 : 6500);
  }
  return out;
}

async function harvestStackExchange(domain, cfg) {
  const out = [];
  const minScore = cfg.credibility_min?.se_score ?? 5;
  const fromDate = Math.floor((Date.now() - MAX_AGE_DAYS * 86_400_000) / 1000);
  for (const spec of (cfg.se_sites || []).slice(0, 2)) {
    const qUrl =
      `https://api.stackexchange.com/2.3/questions?order=desc&sort=votes` +
      `&tagged=${encodeURIComponent(spec.tagged)}&site=${encodeURIComponent(spec.site)}` +
      `&fromdate=${fromDate}&pagesize=${PER_QUERY}&filter=default`;
    const body = await fetchJson(qUrl);
    const items = (body.items || []).filter((q) => (q.score || 0) >= minScore && q.is_answered);
    if (!items.length) continue;
    const ids = items.map((q) => q.question_id).join(';');
    let answersByQ = new Map();
    try {
      const aUrl =
        `https://api.stackexchange.com/2.3/questions/${ids}/answers` +
        `?order=desc&sort=votes&site=${encodeURIComponent(spec.site)}&pagesize=20&filter=default`;
      const aBody = await fetchJson(aUrl);
      for (const a of aBody.items || []) {
        const cur = answersByQ.get(a.question_id);
        if (!cur || (a.is_accepted && !cur.is_accepted) || a.score > cur.score) {
          answersByQ.set(a.question_id, a);
        }
      }
    } catch { /* metadata-only fallback */ }
    for (const q of items) {
      const topAns = answersByQ.get(q.question_id);
      const published = q.last_activity_date
        ? new Date(q.last_activity_date * 1000).toISOString()
        : null;
      out.push(makeCandidate({
        domain,
        source_kind: 'stackexchange',
        title: stripHtml(q.title),
        summary_seed: `site=${spec.site} q_score=${q.score} answers=${q.answer_count} top_answer_score=${topAns?.score ?? 'n/a'} accepted=${Boolean(topAns?.is_accepted)} tags=${(q.tags || []).join(',')}`,
        url: q.link,
        published_at: published,
        license_spdx: 'CC-BY-SA-4.0',
        metrics: {
          q_score: q.score || 0,
          answer_count: q.answer_count || 0,
          top_answer_score: topAns?.score ?? 0,
          is_accepted: Boolean(topAns?.is_accepted),
          view_count: q.view_count || 0,
        },
        evergreen: cfg.ttl_days === null,
        tags: q.tags || [],
        verifiable_refs: [q.link],
      }));
    }
    await sleep(600);
  }
  return out;
}

async function openAlexCitations(title) {
  try {
    const url = `https://api.openalex.org/works?search=${encodeURIComponent(title)}&per-page=1&select=doi,cited_by_count,publication_year`;
    const body = await fetchJson(url);
    const work = body.results?.[0];
    return work ? { cited_by_count: work.cited_by_count || 0, doi: work.doi || null } : null;
  } catch {
    return null;
  }
}

async function harvestArxiv(domain, cfg) {
  const out = [];
  const cats = (cfg.arxiv_categories || []).slice(0, 2);
  if (!cats.length) return out;
  const catExpr = cats.map((c) => `cat:${c}`).join('+OR+');
  const url = `https://export.arxiv.org/api/query?search_query=(${catExpr})&sortBy=submittedDate&sortOrder=descending&max_results=${PER_QUERY}`;
  const xml = await fetchText(url);
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const b = m[1];
    const idUrl = xmlTag(b, 'id');
    const title = xmlTag(b, 'title');
    const summary = xmlTag(b, 'summary');
    const published = xmlTag(b, 'published');
    const updated = xmlTag(b, 'updated');
    const catTags = [...b.matchAll(/<category[^>]*term=["']([^"']+)["']/g)].map((c) => c[1]);
    if (!title || !idUrl) continue;
    const cite = await openAlexCitations(title);
    await sleep(250);
    out.push(makeCandidate({
      domain,
      source_kind: 'arxiv',
      title,
      summary_seed: summary,
      url: idUrl,
      published_at: updated || published,
      license_spdx: 'arXiv-non-exclusive',
      metrics: {
        cited_by_count: cite?.cited_by_count ?? 0,
        doi: cite?.doi ?? null,
      },
      evergreen: cfg.ttl_days === null,
      tags: catTags,
      verifiable_refs: [idUrl, ...(cite?.doi ? [cite.doi] : [])],
    }));
  }
  await sleep(1000);
  return out;
}

async function harvestOfficialRss(domain, cfg) {
  const out = [];
  for (const feedUrl of (cfg.rss_feeds || []).slice(0, 2)) {
    const xml = await fetchText(feedUrl, { accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' });
    const isAtom = /<entry[\s>]/i.test(xml);
    const blocks = isAtom
      ? [...xml.matchAll(/<entry[\s>][\s\S]*?<\/entry>/gi)].map((m) => m[0])
      : [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].map((m) => m[0]);
    for (const b of blocks.slice(0, PER_QUERY)) {
      const title = xmlTag(b, 'title');
      const link = isAtom ? (xmlAttr(b, 'link', 'href') || xmlTag(b, 'id')) : xmlTag(b, 'link');
      const pubRaw = isAtom ? (xmlTag(b, 'published') || xmlTag(b, 'updated')) : xmlTag(b, 'pubDate');
      const desc = isAtom ? (xmlTag(b, 'summary') || xmlTag(b, 'content')) : xmlTag(b, 'description');
      const parsedDate = pubRaw && !Number.isNaN(Date.parse(pubRaw)) ? new Date(Date.parse(pubRaw)).toISOString() : null;
      if (!title || !link) continue;
      out.push(makeCandidate({
        domain,
        source_kind: 'official_rss',
        title,
        summary_seed: desc || title,
        url: link,
        published_at: parsedDate,
        license_spdx: 'official-docs-reference',
        metrics: { official_source: true, feed: feedUrl },
        evergreen: cfg.ttl_days === null,
        tags: ['official_docs'],
        verifiable_refs: [link, feedUrl],
      }));
    }
    await sleep(400);
  }
  return out;
}

async function harvestNpmStats(domain, cfg) {
  const out = [];
  for (const pkg of (cfg.npm_packages || []).slice(0, 4)) {
    const statsUrl = `https://api.npmjs.org/downloads/point/last-month/${encodeURIComponent(pkg)}`;
    const metaUrl = `https://registry.npmjs.org/${encodeURIComponent(pkg)}/latest`;
    const stats = await fetchJson(statsUrl);
    let meta = {};
    try { meta = await fetchJson(metaUrl); } catch { /* downloads still useful */ }
    const downloads = Number(stats.downloads || 0);
    const license = typeof meta.license === 'string' ? meta.license : null;
    out.push(makeCandidate({
      domain,
      source_kind: 'npm_stats',
      title: `npm:${pkg}@${meta.version || 'latest'} (${downloads.toLocaleString('en-US')}/mo)`,
      summary_seed: `${meta.description || pkg} | monthly_downloads=${downloads} version=${meta.version || 'n/a'} range=${stats.start || ''}..${stats.end || ''}`,
      url: `https://www.npmjs.com/package/${pkg}`,
      published_at: stats.end || new Date().toISOString().slice(0, 10),
      license_spdx: license,
      metrics: { monthly_downloads: downloads, version: meta.version || null },
      evergreen: false,
      tags: ['npm', 'adoption'],
      verifiable_refs: [statsUrl, `https://www.npmjs.com/package/${pkg}`],
    }));
    await sleep(250);
  }
  return out;
}

async function harvestHackerNews(domain, cfg) {
  const out = [];
  const minPts = cfg.credibility_min?.hn_points ?? 20;
  const sinceSec = Math.floor((Date.now() - MAX_AGE_DAYS * 86_400_000) / 1000);
  for (const q of (cfg.hn_queries || []).slice(0, 1)) {
    const url =
      `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(q)}` +
      `&tags=story&numericFilters=created_at_i>${sinceSec},points>=${minPts}&hitsPerPage=${PER_QUERY}`;
    const body = await fetchJson(url);
    for (const hit of body.hits || []) {
      const targetUrl = hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`;
      out.push(makeCandidate({
        domain,
        source_kind: 'hackernews',
        title: hit.title || 'HN story',
        summary_seed: `HN points=${hit.points || 0} comments=${hit.num_comments || 0} title=${hit.title || ''}`,
        url: targetUrl,
        published_at: hit.created_at || null,
        license_spdx: 'public-link-reference',
        metrics: { points: hit.points || 0, num_comments: hit.num_comments || 0, hn_id: hit.objectID },
        evergreen: cfg.ttl_days === null,
        tags: ['hackernews'],
        verifiable_refs: [`https://news.ycombinator.com/item?id=${hit.objectID}`, targetUrl],
      }));
    }
    await sleep(300);
  }
  return out;
}

async function harvestReddit(domain, cfg) {
  if (!REDDIT_TOKEN) {
    return { skipped: 'skipped_no_auth', items: [] };
  }
  const out = [];
  for (const sub of (cfg.subreddits || []).slice(0, 1)) {
    const url = `https://oauth.reddit.com/r/${encodeURIComponent(sub)}/top?t=month&limit=${PER_QUERY}`;
    const body = await fetchJson(url, { authorization: `Bearer ${REDDIT_TOKEN}` });
    for (const child of body?.data?.children || []) {
      const d = child.data || {};
      if (!d.title || (d.score || 0) < 10) continue;
      out.push(makeCandidate({
        domain,
        source_kind: 'reddit',
        title: `r/${sub}: ${d.title}`,
        summary_seed: `score=${d.score} comments=${d.num_comments || 0} title=${d.title}`,
        url: `https://www.reddit.com${d.permalink || ''}`,
        published_at: d.created_utc ? new Date(d.created_utc * 1000).toISOString() : null,
        license_spdx: 'public-link-reference',
        metrics: { score: d.score || 0, num_comments: d.num_comments || 0, subreddit: sub },
        evergreen: false,
        tags: ['reddit', sub],
        verifiable_refs: [`https://www.reddit.com${d.permalink || ''}`],
      }));
    }
    await sleep(1000);
  }
  return { skipped: null, items: out };
}

// ── Main runner ────────────────────────────────────────────────────────────
async function main() {
  const ghSnaps = loadJson(GH_SNAP_FILE, {});
  const seen = loadExistingHashes();
  const report = {
    ran_at: new Date().toISOString(),
    dry_run: DRY_RUN,
    staged: 0,
    deduplicated: 0,
    skipped_sources: {},
    errors: [],
    by_domain: {},
    by_source: {},
  };

  const wantSource = (name) => (!ONLY_SOURCES || ONLY_SOURCES.has(name));
  const candidates = [];

  let seThrottled = false;
  for (const [domain, cfg] of Object.entries(manifest.domains)) {
    if (ONLY_DOMAINS && !ONLY_DOMAINS.has(domain)) continue;
    let domainCount = 0;

    const run = async (srcName, fn) => {
      if (!wantSource(srcName)) return;
      if (!manifest.sources[srcName]?.enabled && srcName !== 'reddit') return;
      if (srcName === 'stackexchange' && seThrottled) return;
      try {
        const res = await fn();
        if (res && !Array.isArray(res) && res.skipped) {
          report.skipped_sources[srcName] = res.skipped;
          return;
        }
        const items = Array.isArray(res) ? res : (res?.items || []);
        for (const item of items) {
          if (seen.has(item.candidate_id) || seen.has(item.content_sha256)) {
            report.deduplicated++;
            continue;
          }
          seen.add(item.candidate_id);
          seen.add(item.content_sha256);
          candidates.push(item);
          domainCount++;
          report.by_source[srcName] = (report.by_source[srcName] || 0) + 1;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (srcName === 'stackexchange' && msg.includes('throttle_violation')) {
          seThrottled = true;
          report.skipped_sources.stackexchange = 'throttle_violation';
          return;
        }
        report.errors.push(`${domain}:${srcName}: ${msg}`);
      }
    };

    await run('github_velocity', () => harvestGitHubVelocity(domain, cfg, ghSnaps));
    await run('stackexchange', () => harvestStackExchange(domain, cfg));
    await run('arxiv', () => harvestArxiv(domain, cfg));
    await run('official_rss', () => harvestOfficialRss(domain, cfg));
    await run('npm_stats', () => harvestNpmStats(domain, cfg));
    await run('hackernews', () => harvestHackerNews(domain, cfg));
    await run('reddit', () => harvestReddit(domain, cfg));
    report.by_domain[domain] = domainCount;
  }

  report.staged = candidates.length;
  if (!DRY_RUN) {
    mkdirSync(STAGING_DIR, { recursive: true });
    mkdirSync(SNAP_DIR, { recursive: true });
    if (candidates.length) {
      appendFileSync(
        RAW_FILE,
        candidates.map((c) => JSON.stringify(c)).join('\n') + '\n',
        'utf8',
      );
    }
    writeFileSync(GH_SNAP_FILE, JSON.stringify(ghSnaps, null, 2), 'utf8');
  }

  // Publicar evento al event bus del observer
  try {
    await publishEvent('distill.harvest', {
      candidates_staged: candidates.length,
      domains_covered: Object.keys(report.by_domain).length,
      by_source: report.by_source,
      errors: report.errors.length,
      throttle_skipped: !!report.skipped_sources.stackexchange,
    });
  } catch (e) {
    // Event bus es best-effort; no fallar el harvest si falla el publish
    console.warn('[distill-harvest] Failed to publish event to bus:', e);
  }

  console.log(JSON.stringify(report, null, 2));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
