/**
 * avatarChat — helper client-side del chat del Avatar3D de ByeBut.
 *
 * Flujo texto: sendAvatarChat / sendAvatarChatStream →
 * POST /api/llm/chat (rewrite Next → rust-llm-sidecar :8092, tier FAST
 * qwen2.5:1.5b-instruct). stream:true devuelve NDJSON por token
 * (protocolo Ollama): una línea JSON por chunk, done:true al final.
 *
 * Flujo voz: synthesizeAvatarSpeech → POST /api/v1/speech/synthesize
 * (Express :3002 → Piper ES / Flite) → HTMLAudioElement.
 * Soporta voice packs (voice_id = id de pack) y diseño paramétrico
 * (`config.design`, ej. el voiceDesign del avatar forge).
 *
 * Memoria: avatarMemory.ts — nombre, visitas y turnos alimentan el
 * system prompt y se sincronizan con Supabase si hay sesión.
 *
 * Nunca lanza excepciones: los fallos devuelven fallback/null honestos.
 */

import {
  detectUserName,
  loadAvatarMemory,
  memoryContext,
  rememberTurn,
  syncAvatarMemory,
} from './avatarMemory';
import { loadForgeSpec, type ForgeVoiceDesign } from './avatarForge';

const LLM_MODEL = 'qwen2.5:1.5b-instruct';

const SYSTEM_PROMPT = `Sos Bye, la mascota 3D de ByeBut, plataforma de bienestar digital.
Respondé en español rioplatense, breve (máx 3 líneas), cálido y concreto.
Nunca inventes precios ni funciones.`;

const CHAT_FALLBACK = 'Perdoná, estoy con la cabeza en otro lado. Probá de nuevo.';

export interface AvatarVoice {
  id: string;
  name: string;
  gender: string;
  accent: string;
  locale: string;
  /** 'voice' = .onnx suelto; 'pack' = voice pack paramétrico. */
  kind?: 'voice' | 'pack';
}

const VOICE_STORAGE_KEY = 'byebut:avatar3d:voice';
const DEFAULT_VOICE_ID = 'es_AR-daniela-high';
let voiceCache: AvatarVoice[] | null = null;

interface VoicesResponse {
  voices?: Array<Omit<AvatarVoice, 'kind'>>;
  voice_packs?: Array<{
    id: string;
    name: string;
    locale?: string;
    design?: ForgeVoiceDesign;
  }>;
}

export async function listAvatarVoices(): Promise<AvatarVoice[]> {
  if (voiceCache) return voiceCache;
  try {
    const res = await fetch('/api/v1/speech/voices');
    if (res.ok) {
      const data = (await res.json()) as VoicesResponse;
      const merged: AvatarVoice[] = [];
      if (Array.isArray(data?.voices)) {
        for (const v of data.voices) merged.push({ ...v, kind: 'voice' });
      }
      if (Array.isArray(data?.voice_packs)) {
        for (const p of data.voice_packs) {
          merged.push({
            id: p.id,
            name: p.name,
            gender: '',
            accent: 'spanish',
            locale: p.locale ?? '',
            kind: 'pack',
          });
        }
      }
      if (merged.length > 0) {
        voiceCache = merged;
        return voiceCache;
      }
    }
  } catch {
    /* fallback estático */
  }
  voiceCache = [
    {
      id: DEFAULT_VOICE_ID,
      name: 'Bye (rioplatense)',
      gender: 'female',
      accent: 'spanish',
      locale: 'es-AR',
      kind: 'voice',
    },
  ];
  return voiceCache;
}

export function getAvatarVoiceId(): string {
  try {
    return localStorage.getItem(VOICE_STORAGE_KEY) || DEFAULT_VOICE_ID;
  } catch {
    return DEFAULT_VOICE_ID;
  }
}

export function setAvatarVoiceId(id: string): void {
  try {
    localStorage.setItem(VOICE_STORAGE_KEY, id);
  } catch {
    /* noop */
  }
}

/** Mensajes del chat: system + memoria + últimos turnos + mensaje actual. */
function buildChatMessages(message: string, context?: { page?: string }) {
  const mem = loadAvatarMemory();
  const name = detectUserName(message);
  if (name && name !== mem.name) {
    mem.name = name;
    try {
      localStorage.setItem('byebut:avatar3d:memory', JSON.stringify(mem));
    } catch {
      /* noop */
    }
  }
  const userContent = context?.page ? `${message} (página actual: ${context.page})` : message;
  const history = loadAvatarMemory()
    .turns.slice(-8)
    .map((t) => ({ role: t.role, content: t.content }));
  const system = SYSTEM_PROMPT + memoryContext(loadAvatarMemory());
  return [{ role: 'system', content: system }, ...history, { role: 'user', content: userContent }];
}

export async function sendAvatarChat(
  message: string,
  context?: { page?: string }
): Promise<string> {
  try {
    const res = await fetch('/api/llm/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: LLM_MODEL,
        stream: false,
        messages: buildChatMessages(message, context),
        options: { temperature: 0.5, num_predict: 150 },
      }),
    });
    if (!res.ok) return CHAT_FALLBACK;
    const data = await res.json();
    const out: unknown = data?.message?.content ?? data?.response;
    const reply = typeof out === 'string' && out.trim() ? out.trim() : CHAT_FALLBACK;
    rememberTurn(message, reply);
    void syncAvatarMemory();
    return reply;
  } catch {
    return CHAT_FALLBACK;
  }
}

const CODE_CHAT_FALLBACK =
  'No pude hablar con el sistema ahora. Revisá que los sidecars estén levantados.';

/**
 * Chat del "espíritu del repo": POST /api/v1/avatar/chat (Express :3002).
 * El backend agrega el estado real del sistema (sidecars, agentes, git)
 * y se lo pasa al LLM sidecar — el modelo narra, no analiza.
 * No-streaming por ahora (el endpoint devuelve la respuesta completa).
 */
export async function sendCodeAvatarChat(
  message: string,
  context?: { page?: string }
): Promise<string> {
  try {
    const history = loadAvatarMemory()
      .turns.slice(-8)
      .map((t) => ({ role: t.role, content: t.content }));
    const res = await fetch('/api/v1/avatar/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, page: context?.page, history }),
    });
    if (!res.ok) return CODE_CHAT_FALLBACK;
    const data = (await res.json()) as { reply?: string };
    const reply =
      typeof data?.reply === 'string' && data.reply.trim() ? data.reply.trim() : CODE_CHAT_FALLBACK;
    rememberTurn(message, reply);
    void syncAvatarMemory();
    return reply;
  } catch {
    return CODE_CHAT_FALLBACK;
  }
}

export interface AvatarStreamHandlers {
  /** Texto acumulado parcial (para burbuja incremental). */
  onPartial?: (text: string) => void;
  /** Oración completa detectada — dispara TTS por oración. */
  onSentence?: (sentence: string) => void;
}

interface OllamaChunk {
  message?: { content?: string };
  done?: boolean;
}

/** Extrae oraciones completas del texto acumulado (una por llamada). */
function takeSentence(buffer: string): { sentence: string; rest: string } | null {
  const m = /^([\s\S]*?[.!?…]+["')\]]*)(\s+|$)/.exec(buffer);
  if (!m) return null;
  return { sentence: m[1].trim(), rest: buffer.slice(m[0].length) };
}

/**
 * Lee un body NDJSON (protocolo Ollama: una línea JSON por token,
 * done:true al final) y reporta parciales/oraciones. Compartido por
 * el chat mascota (/api/llm/chat) y el chat del espíritu del repo
 * (/api/v1/avatar/chat?stream).
 */
async function pumpNdjsonStream(
  res: Response,
  handlers: AvatarStreamHandlers
): Promise<string> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let pending = '';
  let full = '';
  let done = false;

  const emitReady = () => {
    for (;;) {
      const hit = takeSentence(pending);
      if (!hit || !hit.sentence) return;
      pending = hit.rest;
      handlers.onSentence?.(hit.sentence);
    }
  };

  while (!done) {
    const { value, done: streamDone } = await reader.read();
    if (streamDone) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      let chunk: OllamaChunk;
      try {
        chunk = JSON.parse(trimmed) as OllamaChunk;
      } catch {
        continue;
      }
      const piece = chunk.message?.content ?? '';
      if (piece) {
        full += piece;
        pending += piece;
        handlers.onPartial?.(full);
        emitReady();
      }
      if (chunk.done) done = true;
    }
  }

  const tail = pending.trim();
  if (tail) handlers.onSentence?.(tail);
  return full.trim();
}

/**
 * Chat con streaming NDJSON (protocolo Ollama vía :8092).
 * Devuelve el texto completo; '' si falla (el caller usa el fallback
 * no-stream). Las oraciones completas se reportan por onSentence para
 * sintetizar TTS apenas están listas — jaw sync empieza antes de que
 * termine el texto.
 */
export async function sendAvatarChatStream(
  message: string,
  context: { page?: string } | undefined,
  handlers: AvatarStreamHandlers
): Promise<string> {
  try {
    const res = await fetch('/api/llm/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: LLM_MODEL,
        stream: true,
        messages: buildChatMessages(message, context),
        options: { temperature: 0.5, num_predict: 150 },
      }),
    });
    if (!res.ok || !res.body) return '';
    const full = await pumpNdjsonStream(res, handlers);
    if (!full) return '';
    rememberTurn(message, full);
    void syncAvatarMemory();
    return full;
  } catch {
    return '';
  }
}

/**
 * Streaming del espíritu del repo: POST /api/v1/avatar/chat con
 * stream:true — Express proxea el NDJSON crudo del LLM sidecar.
 * Mismo parser Ollama; el backend ya inyectó el estado del sistema.
 */
export async function sendCodeAvatarChatStream(
  message: string,
  context: { page?: string } | undefined,
  handlers: AvatarStreamHandlers
): Promise<string> {
  try {
    const history = loadAvatarMemory()
      .turns.slice(-8)
      .map((t) => ({ role: t.role, content: t.content }));
    const res = await fetch('/api/v1/avatar/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        page: context?.page,
        history,
        stream: true,
      }),
    });
    if (!res.ok || !res.body) return '';
    const full = await pumpNdjsonStream(res, handlers);
    if (!full) return '';
    rememberTurn(message, full);
    void syncAvatarMemory();
    return full;
  } catch {
    return '';
  }
}

export interface SpeakOptions {
  /** voice_id explícito (voz suelta o id de voice pack). */
  voiceId?: string;
  /** Diseño paramétrico ad-hoc (ej. forge). Pisa al del pack. */
  design?: ForgeVoiceDesign;
}

export async function synthesizeAvatarSpeech(
  text: string,
  opts?: SpeakOptions
): Promise<HTMLAudioElement | null> {
  try {
    // Diseño: forge spec del usuario + override explícito del caller.
    const forgeDesign = loadForgeSpec()?.voiceDesign;
    const design: ForgeVoiceDesign = { ...(forgeDesign ?? {}), ...(opts?.design ?? {}) };
    const hasDesign = Object.values(design).some((v) => v !== undefined);
    const res = await fetch('/api/v1/speech/synthesize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        config: {
          voice_profile: {
            gender: 'female',
            accent: 'spanish',
            voice_id: opts?.voiceId ?? getAvatarVoiceId(),
          },
          speed: 1.0,
          pitch: 1.0,
          ...(hasDesign ? { design } : {}),
        },
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.audio_base64) return null;
    const bytes = Uint8Array.from(atob(data.audio_base64), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], {
      type: data.content_type || 'audio/wav',
    });
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    const release = () => URL.revokeObjectURL(url);
    audio.onended = release;
    audio.onerror = release;
    return audio;
  } catch {
    return null;
  }
}

const HAPPY_RE = /genial|excelente|buen[ií]simo|feliz|qu[eé] bueno|me alegro|genial!/i;
const SAD_RE = /triste|lamento|perd[oó]n|error|problema|no pude|fall[oó]/i;
const SURPRISED_RE = /sorpresa|no puede ser|en serio|impresionante|inolvidable|wow/i;

export function detectAvatarEmotion(text: string): 'happy' | 'sad' | 'surprised' | 'thinking' {
  if (SURPRISED_RE.test(text)) return 'surprised';
  if (SAD_RE.test(text)) return 'sad';
  if (HAPPY_RE.test(text)) return 'happy';
  return 'thinking';
}
