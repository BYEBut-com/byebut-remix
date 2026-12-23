/**
 * mediaAiReview — análisis de imagen/audio/video con modelos multimodales
 * a través del rust-llm-sidecar (:8092).
 *
 * Flujo real (contrato OpenAI Responses API, verificado en docs oficiales
 * 2026-12):
 *   1. El binario se sube a POST {LLM}/v1/files (multipart, purpose=user_data)
 *      → file_id. El sidecar stremeá a temp file en disco (videos grandes).
 *   2. POST {LLM}/v1/responses con el file_id:
 *      - image → content {type:"input_image",file_id}
 *      - video → tools:[{type:"video_read",execution:"server"}] +
 *        content {type:"input_video_reference",execution:"server",file_id}
 *      - audio → content {type:"input_audio",file_id}
 *      Ambos + {type:"input_text",text:prompt}.
 *   3. keep_file=false (default) → DELETE /v1/files/{id} best-effort.
 *
 * `persistent:true` usa POST /api/v1/persistent del sidecar (background +
 * polling interno hasta 24h) — para videos largos o razonamiento profundo.
 * El caller consulta GET /api/v1/persistent/{id} (proxy:
 * GET /api/v1/media/analyze-media/persistent/:id).
 *
 * Requiere OPENAI_API_KEY en el entorno del sidecar (:8092) — sin ella el
 * provider remote:openai no registra modelos y los endpoints responden 503.
 */

const LLM_BASE = (
  process.env.BYEBUT_LLM_URL ||
  process.env.BYEBUT_OLLAMA_URL ||
  process.env.OLLAMA_URL ||
  process.env.LLM_SIDECAR_URL ||
  'http://127.0.0.1:8092'
).replace(/\/$/, '');

const LLM_KEY = process.env.BYEBUT_LLM_API_KEY?.trim();
const DEFAULT_MODEL = process.env.MEDIA_AI_MODEL || 'gpt-6.3-astra';
// Videos pueden ser pesados; cap defensivo de descarga/base64 (default 400MB).
const MAX_BYTES = Number(process.env.MEDIA_AI_MAX_MB || '400') * 1024 * 1024;
const SYNC_TIMEOUT_MS = Number(process.env.MEDIA_AI_TIMEOUT_MS || '600000');

export type MediaKind = 'image' | 'video' | 'audio';

export interface MediaSource {
  type: 'url' | 'base64';
  value: string;
  filename?: string;
  content_type?: string;
}

export interface AnalyzeMediaOptions {
  kind: MediaKind;
  source: MediaSource;
  prompt: string;
  model?: string;
  timeout_ms?: number;
  keep_file?: boolean;
  persistent?: boolean;
}

function authHeaders(json = true): Record<string, string> {
  const h: Record<string, string> = {};
  if (json) h['Content-Type'] = 'application/json';
  if (LLM_KEY) h['x-api-key'] = LLM_KEY;
  return h;
}

async function llmFetch(path: string, init: RequestInit): Promise<Response> {
  return fetch(`${LLM_BASE}${path}`, init);
}

function kindDefaults(kind: MediaKind): { mime: string; ext: string } {
  switch (kind) {
    case 'image':
      return { mime: 'image/png', ext: 'png' };
    case 'video':
      return { mime: 'video/mp4', ext: 'mp4' };
    case 'audio':
      return { mime: 'audio/mpeg', ext: 'mp3' };
  }
}

/** Resuelve el source a bytes + filename + mime. Sin `path` a propósito:
 *  leer archivos locales y mandarlos a un tercero es un vector de
 *  exfiltración — url/base64 alcanzan para los casos reales. */
async function resolveSource(
  source: MediaSource,
  kind: MediaKind
): Promise<{ bytes: Buffer; filename: string; mime: string }> {
  const def = kindDefaults(kind);
  if (source.type === 'url') {
    const u = new URL(source.value);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      throw new Error('source.url debe ser http(s)');
    }
    const r = await fetch(u, { signal: AbortSignal.timeout(120_000) });
    if (!r.ok) throw new Error(`descarga falló: HTTP ${r.status}`);
    const len = Number(r.headers.get('content-length') || '0');
    if (len > MAX_BYTES) throw new Error(`archivo excede MEDIA_AI_MAX_MB (${MAX_BYTES} bytes)`);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > MAX_BYTES) throw new Error(`archivo excede MEDIA_AI_MAX_MB`);
    const filename =
      source.filename ||
      decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '') ||
      `media.${def.ext}`;
    const mime = source.content_type || r.headers.get('content-type')?.split(';')[0] || def.mime;
    return { bytes: buf, filename, mime };
  }
  // base64 — acepta data URL o base64 crudo.
  let b64 = source.value;
  let mime = source.content_type || def.mime;
  const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(source.value);
  if (m) {
    if (m[1]) mime = m[1];
    b64 = m[3] ?? '';
  }
  const buf = Buffer.from(b64, 'base64');
  if (buf.length === 0) throw new Error('source.value no decodifica a bytes');
  if (buf.length > MAX_BYTES) throw new Error(`archivo excede MEDIA_AI_MAX_MB`);
  const filename = source.filename || `media.${def.ext}`;
  return { bytes: buf, filename, mime };
}

/** Sube el binario a /v1/files del sidecar → file_id de OpenAI. */
async function uploadFile(
  bytes: Buffer,
  filename: string,
  mime: string,
  timeoutMs: number
): Promise<string> {
  const form = new FormData();
  form.append('purpose', 'user_data');
  form.append('file', new Blob([bytes], { type: mime }), filename);
  const r = await llmFetch('/v1/files', {
    method: 'POST',
    headers: LLM_KEY ? { 'x-api-key': LLM_KEY } : {},
    body: form,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const v = (await r.json().catch(() => ({}))) as { id?: string; error?: unknown };
  if (!r.ok || !v.id) {
    throw new Error(
      `files upload falló (${r.status}): ${JSON.stringify(v.error ?? v).slice(0, 300)}`
    );
  }
  return v.id;
}

/** DELETE /v1/files/{id} best-effort — libera cuota de OpenAI. */
async function deleteFile(fileId: string): Promise<void> {
  try {
    await llmFetch(`/v1/files/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
      headers: authHeaders(false),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    /* best-effort: si falla, el file queda huérfano del lado de OpenAI */
  }
}

function responsesBody(
  kind: MediaKind,
  fileId: string,
  prompt: string,
  model: string,
  persistent: boolean
): Record<string, unknown> {
  const mediaRef =
    kind === 'image'
      ? { type: 'input_image', file_id: fileId }
      : kind === 'video'
        ? { type: 'input_video_reference', execution: 'server', file_id: fileId }
        : { type: 'input_audio', file_id: fileId };
  const body: Record<string, unknown> = {
    model,
    input: [
      {
        role: 'user',
        content: [mediaRef, { type: 'input_text', text: prompt }],
      },
    ],
  };
  if (kind === 'video') {
    body.tools = [{ type: 'video_read', execution: 'server' }];
  }
  if (persistent) {
    // /api/v1/persistent fuerza background+store y pollea internamente.
    body.poll_interval_secs = 20;
  }
  return body;
}

export interface AnalyzeMediaResult {
  file_id?: string;
  model: string;
  kind: MediaKind;
  /** Respuesta completa de la Responses API (sync) o del task (persistent). */
  response: unknown;
  /** output_text si la response lo trae — la respuesta lista para mostrar. */
  analysis?: string;
  persistent?: { task_id: string; status: string; poll: string };
}

export async function analyzeMedia(opts: AnalyzeMediaOptions): Promise<AnalyzeMediaResult> {
  const model = opts.model || DEFAULT_MODEL;
  const timeoutMs = opts.timeout_ms ?? SYNC_TIMEOUT_MS;
  const { bytes, filename, mime } = await resolveSource(opts.source, opts.kind);
  const fileId = await uploadFile(bytes, filename, mime, timeoutMs);

  const endpoint = opts.persistent ? '/api/v1/persistent' : '/v1/responses';
  const body = responsesBody(opts.kind, fileId, opts.prompt, model, !!opts.persistent);

  try {
    const r = await llmFetch(endpoint, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const v = (await r.json().catch(() => ({}))) as Record<string, unknown> & {
      error?: { message?: string } | string;
      output_text?: string;
    };
    if (!r.ok) {
      throw new Error(
        `responses falló (${r.status}): ${
          typeof v.error === 'string'
            ? v.error
            : (v.error?.message ?? JSON.stringify(v).slice(0, 300))
        }`
      );
    }
    const result: AnalyzeMediaResult = {
      file_id: opts.keep_file ? fileId : undefined,
      model,
      kind: opts.kind,
      response: v,
      analysis: typeof v.output_text === 'string' ? v.output_text : undefined,
    };
    if (opts.persistent && typeof v.task_id === 'string') {
      result.persistent = {
        task_id: v.task_id,
        status: String(v.status ?? 'running'),
        poll: String(v.poll ?? ''),
      };
    }
    return result;
  } finally {
    if (!opts.keep_file && !opts.persistent) {
      // En modo sync el file ya cumplió; en persistent puede seguir
      // necesitándose para follow-ups del task → no borrar.
      await deleteFile(fileId);
    }
  }
}

/** GET /api/v1/persistent/{id} — estado de un análisis persistente. */
export async function getPersistentTask(id: string): Promise<unknown> {
  const r = await llmFetch(`/api/v1/persistent/${encodeURIComponent(id)}`, {
    headers: authHeaders(false),
    signal: AbortSignal.timeout(30_000),
  });
  const v = await r.json().catch(() => ({}));
  if (!r.ok) {
    throw new Error(`persistent get falló (${r.status}): ${JSON.stringify(v).slice(0, 300)}`);
  }
  return v;
}
