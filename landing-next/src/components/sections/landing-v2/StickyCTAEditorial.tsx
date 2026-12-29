'use client';

/**
 * StickyCTAEditorial — Barra píldora flotante minimalista acorde a la paleta
 * #0F0E0D / #E8451E / #B8F53C. Aparece al scrollear >700px y es descartable.
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, X } from 'lucide-react';

const SHOW_AFTER_PX = 700;
const DISMISS_KEY = 'byebut:sticky-cta-v2-dismissed';

export function StickyCTAEditorial() {
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === '1') setDismissed(true);
    } catch {
      // sessionStorage bloqueado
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
      // sin storage
    }
  };

  return (
    <div
      role="region"
      aria-label="Acceso rápido"
      className={`fixed bottom-20 sm:bottom-4 inset-x-4 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-40 transition-[transform,opacity] duration-250 ease-out ${
        visible ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0 pointer-events-none'
      }`}
    >
      <div className="flex items-center justify-between sm:justify-start gap-3 rounded-full border border-[#2A2622] bg-[#0F0E0D]/95 backdrop-blur-md pl-5 pr-2 py-2 shadow-[0_14px_38px_-10px_rgba(15,14,13,0.65)]">
        <p className="hidden md:block text-xs text-[#E3DDD2] whitespace-nowrap">
          Todo tu ecosistema — <span className="text-[#B8F53C] font-medium">bajo tu ritmo</span>
        </p>
        <div className="flex items-center gap-2">
          <Link
            href="/pricing"
            className="px-3 py-1.5 text-xs font-medium text-[#B0A89C] hover:text-[#F6F3EC] rounded-full transition-colors whitespace-nowrap"
          >
            Ver precios
          </Link>
          <Link
            href="/signup"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#E8451E] hover:bg-[#CF3A17] px-4 py-1.5 text-xs font-semibold text-[#FAF8F4] transition-colors whitespace-nowrap"
          >
            <span>Empezar gratis</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Descartar aviso"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#B0A89C] hover:bg-white/10 hover:text-[#F6F3EC] transition-colors"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
