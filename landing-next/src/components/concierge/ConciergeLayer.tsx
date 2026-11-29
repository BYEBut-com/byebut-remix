'use client';

/**
 * ConciergeLayer - UI del Landing Concierge ("el mozo").
 *
 * Tarjeta sutil fixed bottom-right. Nunca modal ni bloqueante:
 * - CTA → ejecuta la acción decidida por el backend (scroll/navegación).
 * - "Escuchar" → TTS local (Flite :8080) habla la sugerencia.
 * - "Preguntar" → input de texto → LLM sidecar :8092 (contexto de sesión)
 *   → respuesta en texto + voz opcional.
 * - X → descarta permanente. Sin autoplay, sin intrusión.
 *
 * Avatar: roster procedural (`avatars.tsx`), elegido por segmento o prop.
 */

import { useEffect, useRef, useState } from 'react';
import { useConcierge } from '@/hooks/useConcierge';
import { GuideAvatar } from './GuideAvatar';
import { AVATAR_META, type AvatarId } from './avatars';

const LLM_MODEL = 'qwen2.5:1.5b-instruct';

const SYSTEM_PROMPT = `Sos un guía de ByeBut, plataforma de bienestar digital.
Reglas: respondé en español rioplatense, breve (máx 3 líneas), concreto.
Nunca inventes precios, funciones ni datos. Si no sabés, decí que el equipo
puede ayudar. Tu tono: cálido, preciso, cero letra chica.`;

interface ConciergeLayerProps {
  avatarId?: AvatarId;
}

export function ConciergeLayer({ avatarId = 'neo' }: ConciergeLayerProps) {
  const { action, dismiss, click } = useConcierge();
  const [speaking, setSpeaking] = useState(false);
  const [voiceAvailable, setVoiceAvailable] = useState(true);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [reply, setReply] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const stopVoice = () => {
    audioRef.current?.pause();
    audioRef.current = null;
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setSpeaking(false);
  };

  const speakText = async (text: string) => {
    if (!text.trim()) return;
    stopVoice();
    try {
      const res = await fetch('/api/v1/speech/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          config: {
            voice_profile: { gender: 'female', accent: 'spanish' },
            speed: 1.0,
            pitch: 1.0,
          },
        }),
      });
      if (!res.ok) {
        setVoiceAvailable(false);
        return;
      }
      const data = await res.json();
      if (!data?.audio_base64) {
        setVoiceAvailable(false);
        return;
      }
      const bytes = Uint8Array.from(atob(data.audio_base64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: data.content_type || 'audio/wav' });
      objectUrlRef.current = URL.createObjectURL(blob);
      const audio = new Audio(objectUrlRef.current);
      audioRef.current = audio;
      audio.onended = () => {
        audioRef.current = null;
        if (objectUrlRef.current) {
          URL.revokeObjectURL(objectUrlRef.current);
          objectUrlRef.current = null;
        }
        setSpeaking(false);
      };
      audio.onerror = () => {
        setVoiceAvailable(false);
        stopVoice();
      };
      setSpeaking(true);
      await audio.play();
    } catch {
      setVoiceAvailable(false);
      stopVoice();
    }
  };

  // Expiración de la acción en servidor → limpiar local.
  useEffect(() => {
    if (!action.expires_at) return;
    const ms = new Date(action.expires_at).getTime() - Date.now();
    if (ms <= 0) {
      dismiss();
      return;
    }
    const t = setTimeout(dismiss, ms);
    return () => clearTimeout(t);
  }, [action.expires_at, action.intervention_id, dismiss]);

  // Nueva intervención → cortar audio y respuesta previa.
  useEffect(() => {
    stopVoice();
    setReply(null);
    setChatOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action.intervention_id]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [reply, chatLoading]);

  const handleCta = () => {
    stopVoice();
    click();
    if (action.href) {
      window.location.href = action.href;
      return;
    }
    if (action.section) {
      const el = document.getElementById(action.section);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    dismiss();
  };

  const handleDismiss = () => {
    stopVoice();
    dismiss();
  };

  const sendChat = async () => {
    const text = chatInput.trim();
    if (!text || chatLoading) return;
    setChatInput('');
    setChatLoading(true);
    setReply(null);
    try {
      const res = await fetch('/api/llm/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: LLM_MODEL,
          stream: false,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: text },
          ],
          options: { temperature: 0.4, num_predict: 120 },
        }),
      });
      if (!res.ok) throw new Error('llm_error');
      const data = await res.json();
      const out = data?.message?.content ?? data?.response ?? '';
      const clean = String(out).trim();
      setReply(clean || 'Hmm, no me salió una buena respuesta. Probá de nuevo.');
      if (clean && voiceAvailable) void speakText(clean);
    } catch {
      setReply('El guía no responde ahora mismo. El equipo puede ayudarte desde Contacto.');
    } finally {
      setChatLoading(false);
    }
  };

  // Sin acción del backend → el concierge no aparece (pero el chat podría
  // vivir standalone en el futuro; por ahora va dentro de la tarjeta).
  if (action.type === 'none' || !action.intervention_id) return null;

  const avatarName = AVATAR_META[avatarId]?.name ?? 'Guide';

  return (
    <aside
      role="complementary"
      aria-label={`Guía ${avatarName} de ByeBut`}
      className="fixed bottom-4 right-4 z-50 w-[min(92vw,400px)] animate-in fade-in slide-in-from-bottom-4 duration-300"
    >
      <div className="rounded-2xl border border-emerald-500/20 bg-[#0B1120]/90 backdrop-blur-xl shadow-[0_8px_40px_rgba(16,185,129,0.15)] p-4">
        <div className="flex items-start gap-3">
          <GuideAvatar speaking={speaking} avatar={avatarId} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white leading-snug">
              {action.headline}
              <span className="ml-2 text-[10px] font-normal uppercase tracking-wider text-emerald-400/70">
                {avatarName}
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">{action.body}</p>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Descartar sugerencia"
            className="shrink-0 rounded-full p-1 text-slate-500 hover:text-slate-300 hover:bg-white/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path
                d="M1 1l12 12M13 1L1 13"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        {/* Respuesta del guía */}
        {(reply || chatLoading) && (
          <div className="mt-3 ml-[52px] rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-xs text-slate-200 leading-relaxed">
            {chatLoading ? (
              <span className="flex items-center gap-2 text-slate-400">
                <span className="w-3 h-3 border-2 border-emerald-400/40 border-t-emerald-300 rounded-full animate-spin" />
                {avatarName} está pensando…
              </span>
            ) : (
              <>
                <span className="text-emerald-300 font-semibold text-[10px] uppercase tracking-wider">
                  {avatarName} ·
                </span>
                {reply}
              </>
            )}
            <div ref={chatEndRef} />
          </div>
        )}

        <div className="mt-3 flex items-center gap-2 pl-[52px] flex-wrap">
          {(action.cta_label || action.href || action.section) && (
            <button
              type="button"
              onClick={handleCta}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/90 hover:bg-emerald-400 text-[#04110B] text-xs font-semibold px-4 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
            >
              {action.cta_label || 'Ver más'}
              <span aria-hidden="true">→</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const text = `${action.headline}. ${action.body}`.trim();
              if (speaking) stopVoice();
              else void speakText(text);
            }}
            disabled={!voiceAvailable}
            aria-label={speaking ? 'Detener audio' : 'Escuchar sugerencia en voz'}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-40 ${
              speaking
                ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                : 'border-white/10 text-slate-400 hover:text-slate-200 hover:bg-white/[0.05]'
            }`}
          >
            {speaking ? 'Silenciar' : 'Escuchar'}
          </button>
          <button
            type="button"
            onClick={() => setChatOpen((v) => !v)}
            aria-expanded={chatOpen}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-2 text-xs font-semibold text-slate-400 hover:text-slate-200 hover:bg-white/[0.05] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            Preguntar
          </button>
        </div>

        {chatOpen && (
          <form
            className="mt-3 ml-[52px] flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void sendChat();
            }}
          >
            <input
              id="concierge-chat-input"
              name="concierge-message"
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={`Preguntale a ${avatarName}…`}
              aria-label={`Mensaje para ${avatarName}`}
              autoComplete="off"
              maxLength={500}
              className="flex-1 min-w-0 rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/20 transition-all"
            />
            <button
              type="submit"
              disabled={chatLoading || !chatInput.trim()}
              aria-label="Enviar pregunta"
              className="shrink-0 rounded-xl bg-emerald-500/90 hover:bg-emerald-400 disabled:opacity-40 text-[#04110B] text-xs font-bold px-3 transition-colors"
            >
              →
            </button>
          </form>
        )}
      </div>
    </aside>
  );
}
