#!/usr/bin/env node
/**
 * Trend Signals harvest — metadata pública de video (YouTube).
 * Spec: docs/TREND_SIGNALS_SPEC.md
 *
 * Por cada canal de .harness/video-watchlist.json:
 *   1. RSS del canal (T1, keyless) → últimos uploads
 *   2. oEmbed por video (T1, keyless) → title/author
 *   3. Data API v3 si hay YOUTUBE_API_KEY (T1) → stats/tags/duration + subs
 *
 * Salida: .agents/data/public-research/video-signals.jsonl (append-only,
 * dedup por video_id+source dentro de --refresh-hours). Nunca media ni
 * transcripts. Trackers T3 NO se fetchean acá — son manual bajo demanda.
 *
 * Uso:
 *   node scripts/research/video-signals-harvest.mjs [--dry-run]
 *     [--limit N] [--no-api] [--refresh-hours H]
 */
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const WATCHLIST_PATH = join(ROOT, '.harness', 'video-watchlist.json');

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : dflt;
};
const DRY_RUN = args.includes('--dry-run');
const NO_API = args.includes('--no-api');
const LIMIT = Number(opt('limit', 0)) || 0;
const REFRESH_HOURS = Number(opt('refresh-hours', 20));

function loadJson(path, fallback) {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return fallback; }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchText(url, accept = '*/*') {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 20_000);
  try {
    const res = await fetch(url, {
      signal: ctl.signal,
      headers: {
        'user-agent': 'ByeBut-TrendSignals/1.0 (+https://byebut.com; public metadata research)',
        accept,
      },
      redirect: 'follow',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally { clearTimeout(t); }
}

// ── RSS (Atom) parser mínimo — formato controlado de YouTube ──────────────
function tag(block, name) {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  return m ? m[1].trim() : '';
}
function unescapeXml(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
}
function parseChannelRss(xml) {
  const entries = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const b = m[1];
    const id = tag(b, 'yt\\:videoId') || tag(b, 'videoId');
    if (!id) continue;
    entries.push({
      video_id: id,
      title: unescapeXml(tag(b, 'title')),
      published_at: tag(b, 'published'),
      channel_name: unescapeXml(tag(b, 'name')),
      description: unescapeXml(tag(b, 'media\\:description') || tag(b, 'description')),
    });
  }
  return entries;
}

// ── YouTube Data API ────────────────────────────────────────────────────────
const API = 'https://www.googleapis.com/youtube/v3';
async function apiGet(path, apiKey) {
  const url = `${API}${path}${path.includes('?') ? '&' : '?'}key=${apiKey}`;
  const data = JSON.parse(await fetchText(url));
  if (data.error) throw new Error(`YT API ${data.error.code}: ${data.error.message}`);
  return data;
}
async function fetchVideoStats(ids, apiKey) {
  const out = new Map();
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const data = await apiGet(
      `/videos?part=statistics,snippet,contentDetails&id=${chunk.join(',')}`, apiKey);
    for (const it of data.items ?? []) {
      const sn = it.snippet ?? {}; const st = it.statistics ?? {};
      const dur = it.contentDetails?.duration ?? '';
      const dm = dur.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
      out.set(it.id, {
        title: sn.title, channel_id: sn.channelId, channel_name: sn.channelTitle,
        published_at: sn.publishedAt, duration_sec: dm
          ? (Number(dm[1] ?? 0) * 3600 + Number(dm[2] ?? 0) * 60 + Number(dm[3] ?? 0)) : null,
        category_id: sn.categoryId, tags: sn.tags ?? [],
        views: Number(st.viewCount ?? NaN) || null,
        likes: Number(st.likeCount ?? NaN) || null,
        comments: Number(st.commentCount ?? NaN) || null,
      });
    }
    await sleep(350);
  }
  return out;
}
async function fetchChannelSubs(channelIds, apiKey) {
  const out = new Map();
  for (let i = 0; i < channelIds.length; i += 50) {
    const chunk = channelIds.slice(i, i + 50);
    const data = await apiGet(
      `/channels?part=statistics,snippet&id=${chunk.join(',')}`, apiKey);
    for (const it of data.items ?? []) {
      out.set(it.id, {
        channel_name: it.snippet?.title,
        channel_subs: Number(it.statistics?.subscriberCount ?? NaN) || null,
      });
    }
    await sleep(350);
  }
  return out;
}

// ── Dedup contra el jsonl existente ────────────────────────────────────────
function recentSources(jsonlPath, refreshHours) {
  const seen = new Map(); // `${video_id}|${source_id}` → fetched_at ms
  if (!existsSync(jsonlPath)) return seen;
  const cutoff = Date.now() - refreshHours * 3_600_000;
  for (const line of readFileSync(jsonlPath, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      const r = JSON.parse(line);
      const t = Date.parse(r.fetched_at ?? '');
      if (t >= cutoff) seen.set(`${r.video_id}|${r.source_id}`, t);
    } catch { /* línea rota: ignorar */ }
  }
  return seen;
}

function sha256(s) { return createHash('sha256').update(s, 'utf8').digest('hex'); }

async function main() {
  const wl = loadJson(WATCHLIST_PATH, null);
  if (!wl?.channels?.length) throw new Error(`Watchlist inválida: ${WATCHLIST_PATH}`);
  const cfg = wl.config ?? {};
  const outPath = join(ROOT, cfg.output_jsonl ?? '.agents/data/public-research/video-signals.jsonl');
  const apiKey = NO_API ? '' : (process.env[cfg.youtube_api_key_env ?? 'YOUTUBE_API_KEY'] ?? '');
  const seen = recentSources(outPath, REFRESH_HOURS);
  const delay = cfg.request_delay_ms ?? 350;
  const channels = LIMIT ? wl.channels.slice(0, LIMIT) : wl.channels;

  const records = [];
  const push = (rec) => {
    if (DRY_RUN) { console.log('[dry]', rec.source_id, rec.video_id, (rec.title ?? '').slice(0, 60)); return; }
    records.push(JSON.stringify(rec));
  };

  // 1) RSS por canal → videos nuevos del canal
  const pendingStats = new Map(); // video_id → {niche, channel_id}
  for (const ch of channels) {
    const rssUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${ch.channel_id}`;
    let videos;
    try {
      videos = parseChannelRss(await fetchText(rssUrl, 'application/atom+xml,application/xml'));
    } catch (e) {
      console.error(`[harvest] RSS falló ${ch.name}: ${e.message}`);
      continue;
    }
    await sleep(delay);
    for (const v of videos) {
      const key = `${v.video_id}|yt-rss`;
      if (!seen.has(key)) {
        push({
          type: 'video_signal', video_id: v.video_id,
          canonical_url: `https://youtube.com/watch?v=${v.video_id}`,
          source_id: 'yt-rss', tier: 'T1', fetched_at: new Date().toISOString(),
          niche: ch.niche, channel_id: ch.channel_id,
          channel_name: v.channel_name || ch.name,
          title: v.title, published_at: v.published_at,
          payload: { description: (v.description ?? '').slice(0, 500) },
          body_sha256: sha256(`${v.video_id}|${v.title}|${v.published_at}`),
        });
      }
      pendingStats.set(v.video_id, { niche: ch.niche, channel_id: ch.channel_id });
      await sleep(delay);
    }
  }

  // 2) oEmbed por video pendiente (keyless, da author confirmado)
  for (const [videoId, meta] of pendingStats) {
    if (seen.has(`${videoId}|yt-oembed`)) continue;
    try {
      const oe = JSON.parse(await fetchText(
        `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`));
      push({
        type: 'video_signal', video_id: videoId,
        canonical_url: `https://www.youtube.com/watch?v=${videoId}`,
        source_id: 'yt-oembed', tier: 'T1', fetched_at: new Date().toISOString(),
        niche: meta.niche, channel_id: meta.channel_id,
        channel_name: oe.author_name,
        title: oe.title,
        payload: { author_url: oe.author_url, thumbnail_url: oe.thumbnail_url },
        body_sha256: sha256(`${videoId}|${oe.title}|${oe.author_name}`),
      });
    } catch (e) {
      console.error(`[harvest] oEmbed falló ${videoId}: ${e.message}`);
    }
    await sleep(delay);
  }

  // 3) Data API — stats + subs (solo videos sin 'yt-data-api' fresco)
  if (apiKey) {
    const needStats = [...pendingStats.keys()]
      .filter((id) => !seen.has(`${id}|yt-data-api`));
    if (needStats.length) {
      try {
        const stats = await fetchVideoStats(needStats, apiKey);
        const chanIds = [...new Set(
          [...stats.values()].map((s) => s.channel_id).filter(Boolean))];
        const subs = await fetchChannelSubs(chanIds, apiKey);
        for (const [videoId, s] of stats) {
          const meta = pendingStats.get(videoId) ?? {};
          const sub = subs.get(s.channel_id) ?? {};
          const views = s.views; const schan = sub.channel_subs;
          push({
            type: 'video_signal', video_id: videoId,
            canonical_url: `https://www.youtube.com/watch?v=${videoId}`,
            source_id: 'yt-data-api', tier: 'T1', fetched_at: new Date().toISOString(),
            niche: meta.niche ?? null, channel_id: s.channel_id ?? meta.channel_id ?? null,
            channel_name: s.channel_name ?? sub.channel_name ?? null,
            channel_subs: schan ?? null,
            title: s.title, published_at: s.published_at,
            duration_sec: s.duration_sec, category_id: s.category_id,
            tags: s.tags, views, likes: s.likes, comments: s.comments,
            outlier_ratio: (views != null && schan) ? views / schan : null,
            payload: { etag_free: true },
            body_sha256: sha256(`${videoId}|${views}|${s.likes}|${s.published_at}`),
          });
        }
      } catch (e) {
        console.error(`[harvest] Data API falló: ${e.message} (seguimos sin stats)`);
      }
    }
  } else {
    console.log('[harvest] YOUTUBE_API_KEY ausente — solo RSS+oEmbed (sin stats).');
  }

  // 4) Manual videos (URLs sueltas en la watchlist)
  for (const url of wl.manual_videos ?? []) {
    const m = url.match(/(?:v=|shorts\/|youtu\.be\/)([\w-]{11})/);
    if (!m) { console.error(`[harvest] URL manual inválida: ${url}`); continue; }
    const videoId = m[1];
    if (seen.has(`${videoId}|yt-oembed`)) continue;
    try {
      const oe = JSON.parse(await fetchText(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`));
      push({
        type: 'video_signal', video_id: videoId, canonical_url: url,
        source_id: 'yt-oembed', tier: 'T1', fetched_at: new Date().toISOString(),
        niche: 'manual', channel_name: oe.author_name, title: oe.title,
        payload: { author_url: oe.author_url },
        body_sha256: sha256(`${videoId}|${oe.title}|${oe.author_name}`),
      });
    } catch (e) { console.error(`[harvest] manual ${videoId}: ${e.message}`); }
    await sleep(delay);
  }

  if (!DRY_RUN && records.length) {
    mkdirSync(dirname(outPath), { recursive: true });
    appendFileSync(outPath, records.join('\n') + '\n', 'utf8');
  }
  console.log(`[harvest] done — ${records.length} records ${DRY_RUN ? '(dry-run)' : `→ ${outPath}`}`);
}

main().catch((e) => { console.error(`video-signals-harvest: ${e.message}`); process.exit(1); });
