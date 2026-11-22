'use client';

/**
 * CasinoHost — host/avatar procedural del casino.
 *
 * Reacciona a eventos del juego con expresión (halo + boca animada del
 * roster `concierge/avatars.tsx`) y una burbuja con frase corta.
 *
 * Frases: hardcodeadas por evento (siempre funcionan). Si el LLM
 * sidecar responde (`NEXT_PUBLIC_LLM_SIDECAR_URL` → :8092, o el rewrite
 * `/api/llm/chat` → sidecar `/api/chat`), se intenta enriquecer la frase
 * con timeout corto — nunca bloquea la UI ni la jugada.
 */

import { useEffect, useRef, useState } from 'react';
import { AVATAR_META, type AvatarId } from '@/components/concierge/avatars';
import { casinoAudio } from '@/lib/casinoAudio';
import { CasinoAvatar } from './CasinoAvatar';
import type { CasinoSkin } from './skins';

export type CasinoHostEvent =
  'spin' | 'win' | 'bigwin' | 'jackpot' | 'bonus' | 'bust' | 'cashout' | 'idle';

interface CasinoHostProps {
  event: CasinoHostEvent;
  /** Dato contextual opcional (monto, multiplicador, pocket…). */
  message?: string;
  /** Incrementar para re-disparar el mismo evento. */
  tick?: number;
  gameName?: string;
  skin?: CasinoSkin;
}

const HOST_AVATAR: AvatarId = 'drac';
const LLM_MODEL = 'byebut-mistral:latest';

/** Host por tema: cada skin tiene su animador del casino. */
const AVATAR_BY_SKIN: Record<string, AvatarId> = {
  olympus: 'nef', // elegancia ceremonial → Zeus/Afrodita
  vegas: 'drac', // premium dramático → la casa clásica
  neon: 'neo', // android IA → cyber night
  fruit: 'sher', // outsider festivo → frutas tropicales
  crypto: 'kai', // curioso extraterrestre → web3/futuro
};

/** Frases fallback por evento — español rioplatense, cortas. */
const PHRASES: Record<CasinoHostEvent, string[]> = {
  spin: [
    '¡Dale que va!',
    'Giro en camino…',
    'La suerte está cargada, escuchá.',
    '¡Rodillos, arriba!',
  ],
  win: ["¡Ganaste! Eso es pa' la foto.", 'La casa tiembla un poquito.', '¡Bien ahí! Eso suma.'],
  bigwin: [
    '¡Increíble! Eso fue enorme.',
    '¡Eso sí es un premio de verdad!',
    '¡La mesa entera te ovaciona!',
  ],
  jackpot: [
    '¡JACKPOT! Esto queda en la historia.',
    '¡El pozo es tuyo! Contalo donde sea.',
    '¡Esto no pasa todos los días!',
  ],
  bonus: [
    '¡Bonus activado! Giros gratis.',
    '¡Modo fiesta! El bonus es tuyo.',
    '¡Scatters a full — fiesta total!',
  ],
  bust: [
    'Cayó. La próxima es tuya.',
    'Crash feo — a recuperar créditos.',
    'El cohete explotó. Paciencia.',
  ],
  cashout: [
    'Retiraste a tiempo. Genio.',
    'Cashout perfecto — eso es oficio.',
    'Te bajaste en la cima. Bravo.',
  ],
  idle: ['Cuando quieras, giramos.', 'Acá estoy para la próxima.', 'Los créditos están listos.'],
};

/** Color del halo/burbuja por evento. */
const EVENT_TINT: Record<CasinoHostEvent, { halo: string; bubble: string; label: string }> = {
  spin: {
    halo: 'bg-amber-400/20',
    bubble: 'border-amber-400/40 text-amber-200',
    label: 'text-amber-300',
  },
  win: {
    halo: 'bg-emerald-400/25',
    bubble: 'border-emerald-400/40 text-emerald-200',
    label: 'text-emerald-300',
  },
  bigwin: {
    halo: 'bg-emerald-300/30',
    bubble: 'border-emerald-300/50 text-emerald-100',
    label: 'text-emerald-300',
  },
  jackpot: {
    halo: 'bg-yellow-300/35',
    bubble: 'border-yellow-300/60 text-yellow-100',
    label: 'text-yellow-300',
  },
  bonus: {
    halo: 'bg-sky-400/25',
    bubble: 'border-sky-400/40 text-sky-200',
    label: 'text-sky-300',
  },
  bust: {
    halo: 'bg-red-500/25',
    bubble: 'border-red-500/50 text-red-200',
    label: 'text-red-400',
  },
  cashout: {
    halo: 'bg-emerald-400/25',
    bubble: 'border-emerald-400/40 text-emerald-200',
    label: 'text-emerald-300',
  },
  idle: {
    halo: 'bg-zinc-500/15',
    bubble: 'border-zinc-700 text-zinc-300',
    label: 'text-zinc-500',
  },
};

const SYSTEM_PROMPT = `Sos el host de un casino play-money (sin dinero real).
Reglas: español rioplatense, UNA frase de máx 12 palabras, tono festivo y
cálido, nunca insistas en apostar ni prometas ganancias. Sin emojis.`;

const LLM_BASE = process.env.NEXT_PUBLIC_LLM_SIDECAR_URL?.replace(/\/$/, '');

/** Intenta pedir una frase al LLM sidecar; null si no responde a tiempo. */
async function fetchHostLine(
  event: CasinoHostEvent,
  message: string | undefined,
  gameName: string | undefined
): Promise<string | null> {
  // Sidecar directo si está configurado; si no, el rewrite /api/llm/chat
  // de next.config (mismo protocolo Ollama → sidecar /api/chat).
  const url = LLM_BASE ? `${LLM_BASE}/api/chat` : '/api/llm/chat';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({
        model: LLM_MODEL,
        stream: false,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content:
              `Evento del juego "${gameName ?? 'casino'}": ${event}` +
              (message ? ` (detalle: ${message})` : '') +
              '. Escribí la frase del host.',
          },
        ],
        options: { temperature: 0.8, num_predict: 60 },
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { message?: { content?: string }; response?: string };
    const out = String(data?.message?.content ?? data?.response ?? '').trim();
    // Limpiar comillas envolventes y truncar a algo presentable.
    const clean = out.replace(/^["'«»]+|["'«»]+$/g, '').trim();
    return clean.length > 0 ? clean.slice(0, 140) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function pickPhrase(event: CasinoHostEvent): string {
  const list = PHRASES[event];
  return list[Math.floor(Math.random() * list.length)];
}

export function CasinoHost({ event, message, tick = 0, gameName, skin }: CasinoHostProps) {
  const [phrase, setPhrase] = useState<string>(() => pickPhrase('idle'));
  const [speaking, setSpeaking] = useState(false);
  const seqRef = useRef(0);
  const talkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const seq = ++seqRef.current;
    const alive = () => seq === seqRef.current;

    // Frase inmediata (fallback siempre visible, UI nunca bloqueada).
    setPhrase(pickPhrase(event));
    setSpeaking(true);
    // Ducking sutil del master mientras el host "habla" (sidechain-lite).
    casinoAudio.duck(0.45, 2400);
    if (talkTimerRef.current) clearTimeout(talkTimerRef.current);
    talkTimerRef.current = setTimeout(() => alive() && setSpeaking(false), 2200);

    // Enriquecimiento opcional vía LLM (fire-and-forget).
    if (event !== 'idle') {
      void fetchHostLine(event, message, gameName).then((line) => {
        if (!alive() || !line) return;
        setPhrase(line);
        setSpeaking(true);
        if (talkTimerRef.current) clearTimeout(talkTimerRef.current);
        talkTimerRef.current = setTimeout(() => alive() && setSpeaking(false), 2600);
      });
    }

    return () => {
      if (talkTimerRef.current) clearTimeout(talkTimerRef.current);
    };
  }, [event, message, tick, gameName]);

  const tint = EVENT_TINT[event];
  const glow = skin?.hostGlow ?? '#F5C542';
  const avatarId = (skin && AVATAR_BY_SKIN[skin.id]) || HOST_AVATAR;
  const hostName = AVATAR_META[avatarId]?.name ?? 'Host';

  return (
    <div className="flex items-center gap-2.5" aria-live="polite">
      {/* Avatar procedural — mismo roster que el concierge, halo por tema. */}
      <div className="relative h-11 w-11 shrink-0">
        <div
          className={`absolute inset-0 rounded-full blur-md transition-colors duration-500 ${tint.halo}`}
          style={{ boxShadow: `0 0 18px ${glow}55` }}
        />
        <div className="relative h-full w-full rounded-full border border-zinc-700 bg-zinc-950/80 p-0.5">
          <CasinoAvatar id={avatarId} speaking={speaking} pulse={tick} />
        </div>
      </div>

      {/* Burbuja de diálogo */}
      <div
        className={`max-w-[240px] rounded-xl border bg-zinc-950/90 px-3 py-1.5 text-xs leading-snug backdrop-blur transition-colors duration-500 ${tint.bubble}`}
      >
        <span className={`mr-1.5 text-[9px] font-black uppercase tracking-[0.2em] ${tint.label}`}>
          {hostName}
        </span>
        {phrase}
        {message && event !== 'idle' && (
          <span className="ml-1 font-mono text-[10px] opacity-70">· {message}</span>
        )}
      </div>
    </div>
  );
}
