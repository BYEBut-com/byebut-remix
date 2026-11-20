'use client';

/**
 * ConciergeLayer - UI del Landing Concierge ("el mozo").
 *
 * Tarjeta sutil fixed bottom-right que muestra la intervención que el
 * backend decidió para esta sesión. Nunca es modal ni bloquea: un click
 * en el CTA ejecuta la acción (scroll a sección o navegación) y la X
 * descarta permanentemente esa intervención.
 *
 * Se monta una sola vez en la home (LandingPageClient).
 */

import { useEffect } from 'react';
import { useConcierge } from '@/hooks/useConcierge';

export function ConciergeLayer() {
  const { action, dismiss, click } = useConcierge();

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

  if (action.type === 'none' || !action.intervention_id) return null;

  const handleCta = () => {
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

  return (
    <aside
      role="complementary"
      aria-label="Sugerencia de ByeBut"
      className="fixed bottom-4 right-4 z-50 w-[min(92vw,360px)] animate-in fade-in slide-in-from-bottom-4 duration-300"
    >
      <div className="rounded-2xl border border-emerald-500/20 bg-[#0B1120]/90 backdrop-blur-xl shadow-[0_8px_40px_rgba(16,185,129,0.15)] p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white leading-snug">
              {action.headline}
            </p>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">{action.body}</p>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Descartar sugerencia"
            className="shrink-0 rounded-full p-1 text-slate-500 hover:text-slate-300 hover:bg-white/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 14 14"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M1 1l12 12M13 1L1 13"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        {(action.cta_label || action.href || action.section) && (
          <button
            type="button"
            onClick={handleCta}
            className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/90 hover:bg-emerald-400 text-[#04110B] text-xs font-semibold px-4 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            {action.cta_label || 'Ver más'}
            <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
    </aside>
  );
}
