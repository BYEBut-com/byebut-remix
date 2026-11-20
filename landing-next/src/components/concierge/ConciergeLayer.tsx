'use client';

/**
 * ConciergeLayer - UI del Landing Concierge ("el mozo").
 *
 * Tarjeta sutil fixed bottom-right que muestra la intervención que el
 * backend decidió para esta sesión. Nunca es modal ni bloquea: un click
 * en el CTA ejecuta la acción (scroll a sección o navegación) y la X
 * descarta permanentemente esa intervención.
 *
 * Voz opcional: el botón "Escuchar" sintetiza el texto con el TTS local
 * del stack (Flite vía /api/v1/speech/synthesize → rust-sidecar) y lo
 * reproduce. Sin autoplay — el usuario decide. Si el TTS no responde, el
 * botón se oculta solo.
 *
 * Se monta una sola vez en la home (LandingPageClient).
 */

import { useEffect, useRef, useState } from 'react';
import { useConcierge } from '@/hooks/useConcierge';
import { GuideAvatar } from './GuideAvatar';

export function ConciergeLayer() {
  const { action, dismiss, click } = useConcierge();
  const [speaking, setSpeaking] = useState(false);
  const [voiceAvailable, setVoiceAvailable] = useState(true);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const stopVoice = () => {
    audioRef.current?.pause();
    audioRef.current = null;
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setSpeaking(false);
  };

  // Al expirar la acción en servidor, limpiarla localmente.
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

  // Nueva intervención o dismiss → cortar audio en curso.
  useEffect(() => {
    return () => stopVoice();
  }, [action.intervention_id]);

  const speak = async () => {
    if (speaking) {
      stopVoice();
      return;
    }
    const text = `${action.headline}. ${action.body}`.trim();
    if (!text) return;
    try {
      const res = await fetch('/api/v1/speech/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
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

  if (action.type === 'none' || !action.intervention_id) return null;

  const handleCta = () => {
    stopVoice();
    click();
    if (action.href) {
      window.location.href = action.href;
      return;
    }
    if (action.section) {
      const el = document.getElementById(action.section);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
    dismiss();
  };

  const handleDismiss = () => {
    stopVoice();
    dismiss();
  };

  return (
    <aside
      role="complementary"
      aria-label="Sugerencia de ByeBut"
      className="fixed bottom-4 right-4 z-50 w-[min(92vw,380px)] animate-in fade-in slide-in-from-bottom-4 duration-300"
    >
      <div className="rounded-2xl border border-emerald-500/20 bg-[#0B1120]/90 backdrop-blur-xl shadow-[0_8px_40px_rgba(16,185,129,0.15)] p-4">
        <div className="flex items-start gap-3">
          <GuideAvatar speaking={speaking} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white leading-snug">{action.headline}</p>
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

        <div className="mt-3 flex items-center gap-2 pl-[52px]">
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
          {voiceAvailable && (
            <button
              type="button"
              onClick={speak}
              aria-label={speaking ? 'Detener audio' : 'Escuchar sugerencia en voz'}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                speaking
                  ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                  : 'border-white/10 text-slate-400 hover:text-slate-200 hover:bg-white/[0.05]'
              }`}
            >
              {speaking ? (
                <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
                  <rect x="1" y="1" width="10" height="10" rx="1.5" />
                </svg>
              ) : (
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                  <path d="M2 4v4h2.5L8 10.5v-9L4.5 4H2z" fill="currentColor" />
                </svg>
              )}
              {speaking ? 'Silenciar' : 'Escuchar'}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
