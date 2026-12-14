'use client';

/**
 * StickyCTA — Barra de conversión compacta que aparece al scrollear
 * más allá del hero. Patrón enterprise: una sola acción primaria,
 * una secundaria, dismiss persistente en la sesión de pestaña.
 *
 * - Aparece a los ~70vh de scroll (cuando el hero queda atrás).
 * - Slide-up de 200ms; respeta prefers-reduced-motion vía CSS global.
 * - En móvil ocupa el ancho completo inferior; nunca tapa el footer
 *   de forma permanente porque se puede descartar con la X.
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, X } from 'lucide-react';

const SHOW_AFTER_PX = 700;
const DISMISS_KEY = 'byebut:sticky-cta-dismissed';

export function StickyCTA() {
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === '1') setDismissed(true);
    } catch {
      // sessionStorage puede fallar en modo privado — ignorar
    }
  }, []);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        setVisible(window.scrollY > SHOW_AFTER_PX);
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  if (dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // sin storage: el dismiss dura solo esta montada
    }
  };

  return (
    <div
      role="region"
      aria-label="Llamado a la acción"
      className={`fixed bottom-4 inset-x-4 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-auto z-40 transition-[transform,opacity] duration-200 ease-out ${
        visible ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0 pointer-events-none'
      }`}
    >
      <div className="flex items-center gap-3 rounded-full border border-zinc-700/80 bg-zinc-900/90 backdrop-blur-md pl-5 pr-2 py-2 shadow-[0_8px_30px_rgba(0,0,0,0.5)]">
        <p className="hidden md:block text-xs text-zinc-400 whitespace-nowrap">
          Controlá tu ecosistema — <span className="text-emerald-400">y que te ahorre</span>
        </p>
        <div className="flex items-center gap-2">
          <Link
            href="/pricing"
            className="px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-zinc-100 rounded-full transition-colors"
          >
            Ver precios
          </Link>
          <Link
            href="/auth?mode=register"
            className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold px-4 py-1.5 rounded-full transition-colors"
          >
            Empezar gratis
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Descartar"
          className="ml-1 w-7 h-7 rounded-full flex items-center justify-center text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
