/**
 * Media Generate — generación de imágenes real para la biblioteca.
 *
 * Providers (auto):
 *  - 'openai'      → OpenAI Images API (gpt-image-1 / dall-e-3) si OPENAI_API_KEY está.
 *  - 'pollinations'→ https://image.pollinations.ai (flux) — gratis, sin key.
 *  - 'auto'        → openai si hay key, si no pollinations.
 *
 * El binario resultante se persiste como media_asset kind='image' (mismo
 * pipeline que saveAsset: bucket privado + fila). Errores de provider se
 * propagan con prefijo PROVIDER_* para que la ruta mapee status codes.
 */

import { saveAsset } from './mediaStudio.js';

const POLLINATIONS_BASE = 'https://image.pollinations.ai';
const FETCH_TIMEOUT_MS = 120_000;

export interface GenerateImageInput {
  prompt: string;
  width?: number;
  height?: number;
  provider?: 'auto' | 'openai' | 'pollinations';
  project_id?: string;
  organization_id?: string;
}

interface ProviderResult {
  buffer: Buffer;
  mimeType: string;
  provider: string;
  meta: Record<string, unknown>;
}

function clampDim(v: number | undefined, fallback: number): number {
  const n = Math.round(Number(v) || fallback);
  return Math.min(2048, Math.max(256, n - (n % 8)));
}

async function fetchBuffer(
  url: string,
  init?: RequestInit
): Promise<{ buffer: Buffer; contentType: string }> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`PROVIDER_HTTP_${res.status}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length < 500) throw new Error('PROVIDER_EMPTY_OUTPUT');
  return { buffer, contentType: res.headers.get('content-type') || 'application/octet-stream' };
}

async function genOpenAI(prompt: string, w: number, h: number): Promise<ProviderResult> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('PROVIDER_NO_KEY: OPENAI_API_KEY not set');
  const size = w === h ? '1024x1024' : w > h ? '1536x1024' : '1024x1536';
  const { buffer, contentType } = await fetchBuffer(
    'https://api.openai.com/v1/images/generations',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: process.env.OPENAI_IMAGE_MODEL || 'gpt-image-1',
        prompt,
        size,
        n: 1,
      }),
    }
  );
  const json = JSON.parse(buffer.toString('utf8'));
  const b64 = json?.data?.[0]?.b64_json;
  if (!b64) throw new Error('PROVIDER_BAD_RESPONSE: no b64_json');
  return {
    buffer: Buffer.from(b64, 'base64'),
    mimeType: 'image/png',
    provider: 'openai',
    meta: {
      model: json.model ?? null,
      revised_prompt: json.data?.[0]?.revised_prompt ?? null,
      requested: { w, h },
    },
  };
}

async function genPollinations(prompt: string, w: number, h: number): Promise<ProviderResult> {
  const url =
    `${POLLINATIONS_BASE}/prompt/${encodeURIComponent(prompt)}` +
    `?width=${w}&height=${h}&nologo=true&model=flux`;
  const { buffer, contentType } = await fetchBuffer(url);
  const mime = contentType.startsWith('image/')
    ? (contentType.split(';')[0] ?? 'image/jpeg')
    : 'image/jpeg';
  return {
    buffer,
    mimeType: mime,
    provider: 'pollinations',
    meta: { model: 'flux', requested: { w, h } },
  };
}

export async function generateImage(ownerUserId: string, input: GenerateImageInput) {
  const prompt = input.prompt?.trim();
  if (!prompt) throw new Error('INVALID_PROMPT');
  if (prompt.length > 2000) throw new Error('PROMPT_TOO_LONG');

  const w = clampDim(input.width, 1024);
  const h = clampDim(input.height, 1024);
  const wanted = input.provider ?? 'auto';
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY);

  const attempts: Array<'openai' | 'pollinations'> =
    wanted === 'openai'
      ? ['openai']
      : wanted === 'pollinations'
        ? ['pollinations']
        : hasOpenAI
          ? ['openai', 'pollinations']
          : ['pollinations'];

  let lastError: Error | null = null;
  for (const provider of attempts) {
    try {
      const result =
        provider === 'openai' ? await genOpenAI(prompt, w, h) : await genPollinations(prompt, w, h);
      const asset = await saveAsset(ownerUserId, {
        project_id: input.project_id,
        organization_id: input.organization_id,
        kind: 'image',
        prompt,
        provider: result.provider,
        mime_type: result.mimeType,
        data_base64: result.buffer.toString('base64'),
        width: w,
        height: h,
        generation_meta: { ...result.meta, fallback_chain: attempts },
      });
      return {
        asset,
        provider: result.provider,
        warnings:
          attempts.length > 1 && result.provider !== attempts[0]
            ? [`primary provider failed, used ${result.provider}`]
            : [],
      };
    } catch (e) {
      lastError = e instanceof Error ? e : new Error(String(e));
      // openai sin key → pasar al siguiente provider en auto.
      if (
        wanted === 'auto' &&
        provider === 'openai' &&
        lastError.message.includes('PROVIDER_NO_KEY')
      )
        continue;
      if (wanted === 'auto') continue; // fallback a pollinations ante cualquier fallo de openai
      throw lastError;
    }
  }
  throw lastError ?? new Error('GENERATION_FAILED');
}

// ─── Video (rust-media-sidecar :8083, render procedural BSRE) ────────────────

const SIDECAR_URL = process.env.RUST_MEDIA_SIDECAR_URL || 'http://localhost:8083';
const VIDEO_TIMEOUT_MS = 240_000;

export interface GenerateVideoInput {
  prompt: string;
  duration_seconds?: number;
  fps?: number;
  resolution?: '720p' | '1080p' | '4k' | 'draft';
  project_id?: string;
  organization_id?: string;
}

/**
 * Genera video procedural (SOvereign Render Engine) vía media sidecar y lo
 * persiste como media_asset kind='video'. Honesto: es render por partículas
 * + ffmpeg, NO difusión neuronal — el campo provider lo declara.
 */
export async function generateVideo(ownerUserId: string, input: GenerateVideoInput) {
  const prompt = input.prompt?.trim();
  if (!prompt) throw new Error('INVALID_PROMPT');
  if (prompt.length > 500) throw new Error('PROMPT_TOO_LONG');

  let res: Response;
  try {
    const sidecarKey = process.env.SIDECAR_API_KEY;
    res = await fetch(`${SIDECAR_URL}/api/v1/media/generate-video`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(sidecarKey ? { 'x-sidecar-key': sidecarKey } : {}),
      },
      body: JSON.stringify({
        prompt,
        duration_seconds: Math.min(15, Math.max(1, Math.round(input.duration_seconds ?? 4))),
        fps: Math.min(30, Math.max(1, Math.round(input.fps ?? 15))),
        resolution: input.resolution ?? 'draft',
      }),
      signal: AbortSignal.timeout(VIDEO_TIMEOUT_MS),
    });
  } catch (e) {
    throw new Error(`MEDIA_SIDECAR_UNAVAILABLE: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`MEDIA_SIDECAR_ERROR_${res.status}: ${detail.slice(0, 300)}`);
  }
  const data = (await res.json()) as {
    video_base64?: string;
    execution_time_ms?: number;
    carbon_footprint_g?: number;
    carbon_source?: string;
  };
  const b64url = data.video_base64;
  if (!b64url) throw new Error('PROVIDER_EMPTY_OUTPUT');
  const b64 = b64url.includes('base64,') ? (b64url.split('base64,')[1] ?? '') : b64url;
  const buffer = Buffer.from(b64, 'base64');
  if (buffer.length < 1000) throw new Error('PROVIDER_EMPTY_OUTPUT');

  const durationSec = Math.min(15, Math.max(1, Math.round(input.duration_seconds ?? 4)));
  const asset = await saveAsset(ownerUserId, {
    project_id: input.project_id,
    organization_id: input.organization_id,
    kind: 'video',
    prompt,
    provider: 'sovereign-bsre',
    mime_type: 'video/mp4',
    data_base64: buffer.toString('base64'),
    duration_seconds: durationSec,
    generation_meta: {
      engine: 'rust-media-sidecar/bsre',
      execution_time_ms: data.execution_time_ms ?? null,
      resolution: input.resolution ?? 'draft',
      carbon_footprint_g: data.carbon_footprint_g ?? null,
      carbon_source: data.carbon_source ?? null,
    },
  });
  return { asset, provider: 'sovereign-bsre' };
}
