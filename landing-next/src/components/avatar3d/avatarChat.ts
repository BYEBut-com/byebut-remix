/**
 * avatarChat — helper client-side del chat del Avatar3D de ByeBut.
 *
 * Flujo texto: sendAvatarChat / sendAvatarChatStream →
 * POST /api/llm/chat (rewrite Next → rust-llm-sidecar :8092, tier FAST
 * qwen2.5:1.5b-instruct). stream:true devuelve NDJSON por token
 * (protocolo Ollama): una línea JSON por chunk, done:true al final.
 *
 * Flujo voz: synthesizeAvatarSpeech → POST /api/v1/speech/synthesize
 * (Express :3102 → Piper ES / Flite) → HTMLAudioElement.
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
import { avatarPersonaFor } from './avatarPersona';
import type { AvatarCharacterId } from './avatarRig';

const LLM_MODEL = 'qwen2.5:1.5b-instruct';

const SYSTEM_PROMPT = `Sos Bye, la mascota 3D de ByeBut, una plataforma ecosistémica con herramientas web, agente de dispositivo y CLI.
Respondé en español rioplatense, breve (máx 3 líneas), cálido y concreto.
Nunca inventes precios ni funciones.`;

const CHAT_FALLBACK = 'Perdoná, estoy con la cabeza en otro lado. Probá de nuevo.';

/** Timeout del chat: si el LLM sidecar cuelga, el fetch aborta solo. */
const CHAT_TIMEOUT_MS = 60_000;

/**
 * Signal compuesta: aborta por cancelación del usuario (stop) o por
 * timeout. Devuelve el signal para fetch y `done()` para limpiar.
 */
function chatSignal(external?: AbortSignal): { signal: AbortSignal; done: () => void } {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), CHAT_TIMEOUT_MS);
  const onAbort = () => ctl.abort();
  external?.addEventListener('abort', onAbort);
  return {
    signal: ctl.signal,
    done: () => {
      clearTimeout(timer);
      external?.removeEventListener('abort', onAbort);
    },
  };
}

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

interface AvatarChatContext {
  page?: string;
  /** Personaje activo — define la personalidad del system prompt. */
  character?: AvatarCharacterId | null;
  /** Contexto del vertical donde vive el avatar (ej. "dashboard de familias"). */
  hint?: string;
}

/** Mensajes del chat: system (+traits del personaje) + memoria + turnos. */
function buildChatMessages(message: string, context?: AvatarChatContext) {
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
  const persona = avatarPersonaFor(context?.character);
  const hint = context?.hint
    ? `\nEstás en ${context.hint}: mencioná temas de ese vertical cuando aporten, sin forzarlo.`
    : '';
  const system = `${SYSTEM_PROMPT}\n${persona.traits}${hint}` + memoryContext(loadAvatarMemory());
  return [{ role: 'system', content: system }, ...history, { role: 'user', content: userContent }];
}

export async function sendAvatarChat(
  message: string,
  context?: AvatarChatContext,
  signal?: AbortSignal
): Promise<string> {
  const { signal: sig, done } = chatSignal(signal);
  try {
    const res = await fetch('/api/llm/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: sig,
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
  } finally {
    done();
  }
}

const CODE_CHAT_FALLBACK =
  'No pude hablar con el sistema ahora. Revisá que los sidecars estén levantados.';

/**
 * Chat del "espíritu del repo": POST /api/v1/avatar/chat (Express :3102).
 * El backend agrega el estado real del sistema (sidecars, agentes, git)
 * y se lo pasa al LLM sidecar — el modelo narra, no analiza.
 * No-streaming por ahora (el endpoint devuelve la respuesta completa).
 */
export async function sendCodeAvatarChat(
  message: string,
  context?: { page?: string },
  signal?: AbortSignal
): Promise<string> {
  const { signal: sig, done } = chatSignal(signal);
  try {
    const history = loadAvatarMemory()
      .turns.slice(-8)
      .map((t) => ({ role: t.role, content: t.content }));
    const res = await fetch('/api/v1/avatar/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: sig,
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
  } finally {
    done();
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
async function pumpNdjsonStream(res: Response, handlers: AvatarStreamHandlers): Promise<string> {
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
  context: AvatarChatContext | undefined,
  handlers: AvatarStreamHandlers,
  signal?: AbortSignal
): Promise<string> {
  const { signal: sig, done } = chatSignal(signal);
  try {
    const res = await fetch('/api/llm/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: sig,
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
  } finally {
    done();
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
  handlers: AvatarStreamHandlers,
  signal?: AbortSignal
): Promise<string> {
  const { signal: sig, done } = chatSignal(signal);
  try {
    const history = loadAvatarMemory()
      .turns.slice(-8)
      .map((t) => ({ role: t.role, content: t.content }));
    const res = await fetch('/api/v1/avatar/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: sig,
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
  } finally {
    done();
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
    // Timeout propio: si el sidecar de voz cuelga, no puede trabar el chat.
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 30_000);
    const res = await fetch('/api/v1/speech/synthesize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctl.signal,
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
    clearTimeout(timer);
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

// ─── Intents de la mascota (lectura + navegación, sin LLM) ───────────
// "Llevame a wallet" / "abrí el dashboard de carbono" navega directo;
// "cómo está el sistema" lee /api/v1/avatar/state. Nada escribe ni
// ejecuta agentes — eso queda para soul='code' con sus confirmaciones.

export type AvatarIntent = { type: 'navigate'; path: string; label: string } | { type: 'status' };

interface NavDestination {
  re: RegExp;
  path: string;
  label: string;
}

const NAV_DESTINATIONS: NavDestination[] = [
  { re: /wallet|billetera|cripto/i, path: '/dashboard/wallet', label: 'tu wallet' },
  { re: /carbon|co2|huella/i, path: '/dashboard/carbon', label: 'Carbono' },
  {
    re: /billing|facturaci[oó]n|pagos|cobros|suscripci[oó]n/i,
    path: '/dashboard/billing',
    label: 'Billing',
  },
  { re: /marketplace|mercado/i, path: '/dashboard/marketplace', label: 'el Marketplace' },
  { re: /nft/i, path: '/dashboard/nft', label: 'NFTs' },
  { re: /familia|family/i, path: '/dashboard/family', label: 'Familia' },
  { re: /escuela|school|colegio|estudiante/i, path: '/dashboard/school', label: 'Escuela' },
  { re: /enterprise|empresa|negocio/i, path: '/dashboard/enterprise', label: 'Enterprise' },
  { re: /salud|health|m[eé]dic|doctor/i, path: '/dashboard/healthcare', label: 'Salud' },
  { re: /gobierno|government|municipal/i, path: '/dashboard/government', label: 'Gobierno' },
  { re: /retail|tienda|comercio/i, path: '/dashboard/retail', label: 'Retail' },
  {
    re: /casino|tragamonedas|blackjack|ruleta|eco.?timing/i,
    path: '/dashboard/eco-timing',
    label: 'Eco Timing',
  },
  { re: /video|studio/i, path: '/admin/internal/video-studio', label: 'Video Studio' },
  { re: /esg|sostenibilidad/i, path: '/dashboard/esg', label: 'ESG' },
  {
    re: /dispositivo|device|smart ?tv|tele/i,
    path: '/admin/internal/devices',
    label: 'Dispositivos',
  },
  {
    re: /ajustes|settings|configuraci[oó]n|perfil/i,
    path: '/admin/internal/settings',
    label: 'Ajustes',
  },
  { re: /predicci[oó]n|prediction/i, path: '/admin/internal/predictions', label: 'Predicciones' },
  { re: /referid|referral/i, path: '/dashboard/referrals', label: 'Referidos' },
  { re: /marketing|campaña/i, path: '/admin/internal/marketing', label: 'Marketing' },
  {
    re: /monitoreo|monitoring|m[eé]tricas/i,
    path: '/admin/internal/monitoring',
    label: 'Monitoreo',
  },
  { re: /tv.?fleet|flota/i, path: '/dashboard/tv-fleet', label: 'TV Fleet' },
  { re: /zkp|zero.?knowledge/i, path: '/dashboard/zkp', label: 'ZKP' },
  { re: /mis apps|my.?apps/i, path: '/dashboard', label: 'el Dashboard' },
  { re: /kyc|verificaci[oó]n/i, path: '/admin/internal/kyc', label: 'Verificación KYC' },
  { re: /sistema|system|dashboard|panel|inicio|home/i, path: '/dashboard', label: 'el Dashboard' },
  { re: /ide|editor|c[oó]digo|code/i, path: '/ide', label: 'el IDE' },
];

// Solo imperativos claros — evita falsos positivos ("¿cómo está el
// dashboard de ayer?"). El destino puede ir antes o después del verbo.
const NAV_VERB_RE =
  /(?:llevame|ll[eé]vame|and[aá]|abr[ií]|mostrame|mostr[aá]|sacame|sac[aá]|entr[aá]|quiero ir|vamos a|ir a|pasame a|pasame al|show me|take me|open|go to|navigate)\b/i;

const STATUS_RE =
  /(?:c[oó]mo est[aá]|como esta|estado de|salud de|status de|qu[eé] tal|anda bien)?\s*(?:el |la |los |las )?(?:sistema|sidecar|servidor|backend|repo|servicios|agentes)\b/i;

export function detectAvatarIntent(message: string): AvatarIntent | null {
  const m = message.trim();
  if (!m) return null;

  if (NAV_VERB_RE.test(m)) {
    for (const d of NAV_DESTINATIONS) {
      if (d.re.test(m)) return { type: 'navigate', path: d.path, label: d.label };
    }
  }

  // "cómo está el sistema" / "estado del repo" — solo si no hay verbo
  // de navegación ("llevame al sistema" navega, no consulta).
  if (!NAV_VERB_RE.test(m) && STATUS_RE.test(m)) {
    return { type: 'status' };
  }

  return null;
}

/** Resumen honesto del estado del sistema para la mascota (2 líneas). */
export async function fetchAvatarSystemStatus(): Promise<string> {
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 15_000);
    const res = await fetch('/api/v1/avatar/state', {
      cache: 'no-store',
      signal: ctl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return 'No pude leer el estado del sistema ahora.';
    const s = (await res.json()) as {
      autonomous_sidecar?: { reachable?: boolean; agents_online?: number };
      prediction_sidecar?: { reachable?: boolean };
      llm_sidecar?: { reachable?: boolean };
    };
    const sc = s.autonomous_sidecar;
    const parts: string[] = [];
    parts.push(
      sc?.reachable
        ? `Sidecar autónomo online (${sc.agents_online ?? '?'} agentes)`
        : 'Sidecar autónomo CAÍDO'
    );
    parts.push(s.prediction_sidecar?.reachable ? 'predicción ok' : 'predicción caída');
    if (s.llm_sidecar) parts.push(s.llm_sidecar.reachable ? 'LLM ok' : 'LLM caído');
    const allOk = sc?.reachable && s.prediction_sidecar?.reachable !== false;
    return `${allOk ? 'Todo en verde' : 'Ojo, hay cosas caídas'}: ${parts.join(' · ')}.`;
  } catch {
    return 'No pude leer el estado del sistema ahora.';
  }
}
