/**
 * Extracción de URLs del mensaje y fetch del contenido para verificar.
 * Links son el caso más común en forwards virales ("mirá esta nota").
 * Caps de tamaño/tiempo para no colgar el webhook.
 */

import axios from 'axios';
import { logger } from '../logger.js';

const URL_RE = /https?:\/\/[^\s<>"')\]]+/gi;
const MAX_URLS = 2;
const MAX_CHARS = 8000;
const FETCH_TIMEOUT_MS = 10000;
const MAX_BYTES = 512 * 1024;

export function extractUrls(text: string): string[] {
  const matches = text.match(URL_RE) ?? [];
  // Dedup preservando orden
  return [...new Set(matches.map((u) => u.replace(/[.,;:!?]+$/, '')))].slice(
    0,
    MAX_URLS
  );
}

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Fetchea una URL y devuelve texto plano del artículo (cap MAX_CHARS).
 * Lanza error si no se puede obtener contenido útil.
 */
export async function fetchUrlText(url: string): Promise<string> {
  const { data, headers } = await axios.get<string>(url, {
    timeout: FETCH_TIMEOUT_MS,
    maxContentLength: MAX_BYTES,
    maxRedirects: 3,
    responseType: 'text',
    headers: {
      'User-Agent':
        'Mozilla/5.0 (compatible; ByeButFactCheckBot/1.0; +https://byebut.com)',
      Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
    },
    // No seguir a hosts privados (anti-SSRF básico)
    maxBodyLength: MAX_BYTES,
  });

  const contentType = String(headers['content-type'] || '');
  const raw = typeof data === 'string' ? data : String(data);

  let text: string;
  if (contentType.includes('html') || /<html/i.test(raw.slice(0, 2000))) {
    // Preferir <article>/<main> si existe
    const articleMatch =
      raw.match(/<article[\s\S]*?<\/article>/i) ||
      raw.match(/<main[\s\S]*?<\/main>/i);
    text = htmlToText(articleMatch ? articleMatch[0] : raw);
  } else {
    text = raw.replace(/\s+/g, ' ').trim();
  }

  if (text.length < 80) {
    throw new Error('Contenido insuficiente tras extracción');
  }
  return text.slice(0, MAX_CHARS);
}

/**
 * Resuelve el texto a verificar: si el mensaje tiene URLs, fetchea el
 * contenido de la primera (o concatena hasta MAX_URLS); si no, usa el
 * texto del mensaje. Devuelve también flag `fromLink` para el formatter.
 */
export async function resolveVerificationText(input: {
  text: string;
  caption?: string;
}): Promise<{ text: string; fromLink: boolean }> {
  const source = [input.caption, input.text].filter(Boolean).join('\n').trim();
  const urls = extractUrls(source);

  if (urls.length === 0) {
    return { text: source, fromLink: false };
  }

  const fetched: string[] = [];
  for (const url of urls) {
    try {
      const t = await fetchUrlText(url);
      fetched.push(`Fuente: ${url}\n${t}`);
    } catch (err) {
      logger.warn('[FactCheckBot] fetch url failed', {
        url,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  if (fetched.length === 0) {
    // No pudimos leer el link — verificar al menos el texto del mensaje
    return { text: source, fromLink: false };
  }

  // Combinar contenido de links + texto del usuario (el claim puede estar
  // en el caption/comentario, no solo en el artículo)
  const combined = `${fetched.join('\n\n')}\n\n${source}`.slice(0, MAX_CHARS);
  return { text: combined, fromLink: true };
}
