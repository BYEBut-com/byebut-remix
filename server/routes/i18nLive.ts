/**
 * i18n Live — traducción en vivo de strings visibles de la UI.
 *
 * POST /api/v1/i18n/translate
 * Body: { texts: string[], target?: 'es'|'en'|'pt' }
 * Res:  { translations: string[] } — mismo orden y largo que `texts`.
 *
 * El widget LiveTranslator del frontend manda lotes de textos crudos
 * (hardcodeados en español o inglés) y recibe la traducción. El motor es
 * rust-llm-sidecar :8092 (gemini-3.1-flash-lite, provider gratuito).
 * Cache en memoria por (target,text) — los textos de UI se repiten mucho.
 */
import { Router, Request, Response } from 'express';
import { logger } from '../services/logger.js';

const router = Router();

const LLM_SIDECAR_URL =
  process.env.BYEBUT_LLM_SIDECAR_URL ||
  process.env.RUST_LLM_SIDECAR_URL ||
  'http://127.0.0.1:8092';
const TRANSLATE_MODEL = process.env.I18N_LIVE_MODEL || 'gemini-3.1-flash-lite';
const MAX_TEXTS = 40;
const MAX_TEXT_LEN = 300;
const CACHE_MAX = 5000;
const ALLOWED_TARGETS = new Set(['es', 'en', 'pt']);

const cache = new Map<string, string>();

function cacheGet(key: string): string | undefined {
  const v = cache.get(key);
  if (v !== undefined) {
    // refresh LRU-ish
    cache.delete(key);
    cache.set(key, v);
  }
  return v;
}

function cacheSet(key: string, value: string) {
  if (cache.size >= CACHE_MAX) {
    const first = cache.keys().next().value;
    if (first !== undefined) cache.delete(first);
  }
  cache.set(key, value);
}

const SYSTEM_PROMPT =
  'You are a UI string translator. You receive a JSON array of interface ' +
  'strings (buttons, labels, titles, messages) possibly in any language or ' +
  'mixed Spanglish. Translate EVERY element to the target language naturally, ' +
  'as a native product would write it (rioplatense Spanish for "es"). ' +
  'Keep placeholders like {name}, %s, {{var}}, HTML entities and emojis ' +
  'intact. Do NOT translate brand names (ByeBut, Mercado Pago, Supabase). ' +
  'Reply ONLY with a JSON array of strings, same length and order. No ' +
  'markdown, no commentary.';

function buildUserPrompt(texts: string[], target: string): string {
  return `Target language: ${target}\nStrings:\n${JSON.stringify(texts)}`;
}

async function callLlm(texts: string[], target: string): Promise<string[]> {
  const res = await fetch(`${LLM_SIDECAR_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: TRANSLATE_MODEL,
      stream: false,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserPrompt(texts, target) },
      ],
      options: { temperature: 0.1, num_predict: 2048 },
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`llm_sidecar_${res.status}`);
  const data = (await res.json()) as {
    message?: { content?: string };
    done?: boolean;
  };
  const raw = data.message?.content ?? '';
  // El modelo puede envolver en ```json ... ``` — extraer el array.
  const match = raw.match(/\[[\s\S]*\]/);
  if (!match) throw new Error('llm_no_json_array');
  const parsed = JSON.parse(match[0]);
  if (!Array.isArray(parsed)) throw new Error('llm_not_array');
  return parsed.map((t) => String(t));
}

router.post('/translate', async (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as { texts?: unknown; target?: unknown };
    const texts = Array.isArray(body.texts) ? body.texts : null;
    if (!texts || texts.length === 0) {
      return res.status(400).json({ error: 'texts_required' });
    }
    if (texts.length > MAX_TEXTS) {
      return res.status(400).json({ error: 'too_many_texts', max: MAX_TEXTS });
    }
    const clean = texts.map((t) =>
      typeof t === 'string' ? t.slice(0, MAX_TEXT_LEN) : ''
    );
    if (clean.some((t) => t.trim().length === 0)) {
      return res.status(400).json({ error: 'empty_text' });
    }
    const target =
      typeof body.target === 'string' && ALLOWED_TARGETS.has(body.target)
        ? body.target
        : 'es';

    // Resolver desde cache; solo lo que falta va al LLM.
    const result: string[] = new Array(clean.length);
    const missingIdx: number[] = [];
    const missingTexts: string[] = [];
    clean.forEach((t, i) => {
      const key = `${target}|${t}`;
      const hit = cacheGet(key);
      if (hit !== undefined) {
        result[i] = hit;
      } else {
        missingIdx.push(i);
        missingTexts.push(t);
      }
    });

    if (missingTexts.length > 0) {
      try {
        const translated = await callLlm(missingTexts, target);
        if (translated.length !== missingTexts.length) {
          throw new Error('llm_length_mismatch');
        }
        missingIdx.forEach((idx, j) => {
          const value = translated[j];
          const text = missingTexts[j];
          if (value === undefined || text === undefined) return;
          result[idx] = value;
          cacheSet(`${target}|${text}`, value);
        });
      } catch (err) {
        logger.warn('[i18n-live] translate fallback', { error: String(err) });
        // Fail-open honesto: devolver el original para lo que falló.
        missingIdx.forEach((idx, j) => {
          const text = missingTexts[j];
          if (text !== undefined) result[idx] = text;
        });
      }
    }

    return res.json({ translations: result, target, cached: clean.length - missingTexts.length });
  } catch (err) {
    logger.error('[i18n-live] translate error:', err);
    return res.status(500).json({ error: 'translate_failed' });
  }
});

/** Estado del cache para diagnóstico (admin/monitoreo). */
router.get('/stats', (_req: Request, res: Response) => {
  res.json({ cache_size: cache.size, cache_max: CACHE_MAX, model: TRANSLATE_MODEL });
});

export default router;
