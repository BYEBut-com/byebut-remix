#!/usr/bin/env node
/**
 * social-dispatch.mjs — Distribuidor gratuito (RSS / Releases -> Telegram & Discord)
 *
 * Principios:
 * - Cero proveedores pagos: usa únicamente Telegram Bot API y Discord Webhooks.
 * - Safe by default: sin `--send` siempre corre en modo `--dry-run`.
 * - Tracking UTM automático compatible con `landing-next/src/lib/leadAttribution.ts`.
 * - Estado local (`.local-runtime/social-dispatch-state.json`) para evitar duplicados.
 *
 * Uso:
 *   node scripts/growth/social-dispatch.mjs --title "FactCheck gratis sin cuenta" --url "/factcheck" --campaign "tg_w1"
 *   node scripts/growth/social-dispatch.mjs --rss "$SUBSTACK_RSS_FEED_URL" --campaign "substack_rss" --dry-run
 *   node scripts/growth/social-dispatch.mjs --title "Release v1.2" --url "https://github.com/byebut" --send
 *
 * Env requeridas solo con `--send`:
 *   TELEGRAM_BOT_TOKEN, TELEGRAM_CHANNEL_ID
 *   DISCORD_WEBHOOK_URL
 *   BYEBUT_PUBLIC_URL (default https://byebut.com)
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const STATE_PATH = resolve(ROOT, '.local-runtime/social-dispatch-state.json');
const BASE_URL = (process.env.BYEBUT_PUBLIC_URL || 'https://byebut.com').replace(/\/+$/, '');

function arg(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const has = (flag) => process.argv.includes(flag);

function withUtm(pathOrUrl, source, medium, campaign, content = 'auto_dispatch') {
  const full = /^https?:\/\//i.test(pathOrUrl)
    ? pathOrUrl
    : `${BASE_URL}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
  const url = new URL(full);
  url.searchParams.set('utm_source', source);
  url.searchParams.set('utm_medium', medium);
  url.searchParams.set('utm_campaign', campaign);
  url.searchParams.set('utm_content', content);
  return url.toString();
}

function loadState() {
  try {
    if (existsSync(STATE_PATH)) {
      const parsed = JSON.parse(readFileSync(STATE_PATH, 'utf8'));
      return Array.isArray(parsed?.sent) ? parsed : { sent: [] };
    }
  } catch {
    // ignore corrupt state
  }
  return { sent: [] };
}

function saveState(state) {
  mkdirSync(dirname(STATE_PATH), { recursive: true });
  // Cap history to last 500 items
  const trimmed = { sent: state.sent.slice(-500), updatedAt: new Date().toISOString() };
  writeFileSync(STATE_PATH, JSON.stringify(trimmed, null, 2) + '\n', 'utf8');
}

function parseRssItems(xml) {
  const items = [];
  const itemRegex = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1];
    const title = (block.match(/<title\b[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i)?.[1] || '').trim();
    const link = (block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i)?.[1] || '').trim();
    const guid = (block.match(/<guid\b[^>]*>([\s\S]*?)<\/guid>/i)?.[1] || link).trim();
    if (title && link) {
      items.push({ id: guid, title, url: link });
    }
  }
  return items;
}

async function sendTelegram(item, campaign) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHANNEL_ID;
  const trackedUrl = withUtm(item.url, 'telegram', 'social', campaign);
  const text = `${item.title}\n\nProbá o leé más: ${trackedUrl}`;

  if (!token || !chatId) {
    return { network: 'telegram', skipped: true, reason: 'missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHANNEL_ID', preview: text };
  }

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: false,
    }),
  });
  const ok = res.ok;
  return { network: 'telegram', ok, status: res.status };
}

async function sendDiscord(item, campaign) {
  const webhook = process.env.DISCORD_WEBHOOK_URL;
  const trackedUrl = withUtm(item.url, 'discord', 'community', campaign);
  const payload = {
    embeds: [
      {
        title: item.title,
        url: trackedUrl,
        color: 0x10b981,
        footer: { text: 'ByeBut · Distribución autónoma con UTM' },
      },
    ],
  };

  if (!webhook) {
    return { network: 'discord', skipped: true, reason: 'missing DISCORD_WEBHOOK_URL', preview: payload };
  }

  const res = await fetch(webhook, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return { network: 'discord', ok: res.ok, status: res.status };
}

async function main() {
  const shouldSend = has('--send') && !has('--dry-run');
  const campaign = arg('--campaign') || 'social_auto';
  const rssUrl = arg('--rss') || process.env.SUBSTACK_RSS_FEED_URL;
  const directTitle = arg('--title');
  const directUrl = arg('--url');

  let candidates = [];
  if (directTitle && directUrl) {
    candidates = [{ id: `${directUrl}|${directTitle}`, title: directTitle, url: directUrl }];
  } else if (rssUrl) {
    const res = await fetch(rssUrl);
    if (!res.ok) {
      throw new Error(`No se pudo leer RSS (${res.status}): ${rssUrl}`);
    }
    const xml = await res.text();
    candidates = parseRssItems(xml).slice(0, 5);
  } else {
    console.log(
      'Uso: node scripts/growth/social-dispatch.mjs (--title "..." --url "/factcheck" | --rss URL) [--campaign NAME] [--send]'
    );
    process.exit(0);
  }

  const state = loadState();
  const seen = new Set(state.sent);
  const pending = candidates.filter((c) => !seen.has(c.id));

  if (pending.length === 0) {
    console.log(JSON.stringify({ mode: shouldSend ? 'send' : 'dry-run', dispatched: 0, message: 'Sin items nuevos.' }, null, 2));
    return;
  }

  const results = [];
  for (const item of pending) {
    if (!shouldSend) {
      results.push({
        id: item.id,
        title: item.title,
        telegram_url: withUtm(item.url, 'telegram', 'social', campaign),
        discord_url: withUtm(item.url, 'discord', 'community', campaign),
        mode: 'dry-run',
      });
      continue;
    }

    const tg = await sendTelegram(item, campaign);
    const dc = await sendDiscord(item, campaign);
    results.push({ id: item.id, title: item.title, telegram: tg, discord: dc });

    if (tg.ok || dc.ok) {
      state.sent.push(item.id);
    }
  }

  if (shouldSend) {
    saveState(state);
  }

  console.log(JSON.stringify({ mode: shouldSend ? 'send' : 'dry-run', dispatched: results.length, results }, null, 2));
}

main().catch((err) => {
  console.error('[social-dispatch] error:', err.message);
  process.exit(1);
});
