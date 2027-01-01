'use client';

/**
 * FinalCTAEditorial — Banda de cierre monumental sobre #0F0E0D que conecta
 * de forma natural con FooterPremium (INTACTO, bg-transparent text-zinc-100).
 */

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export function FinalCTAEditorial() {
  return (
    <section className="le-band-obsidian relative pt-24 pb-20 sm:pt-32 sm:pb-24 overflow-hidden">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 text-center">
        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#B8F53C] mb-6">
          Empezá con el plan gratuito
        </p>

        <h2 className="font-editorial text-[clamp(2.6rem,6.4vw,5.6rem)] font-medium leading-[0.98] tracking-[-0.03em] text-[#F6F3EC] max-w-4xl mx-auto">
          Menos pestañas abiertas.{' '}
          <em className="italic font-normal text-[#E8451E]">Más claridad.</em>
        </h2>

        <p className="mt-6 max-w-xl mx-auto text-base sm:text-lg leading-relaxed text-[#B0A89C]">
          Creá una cuenta gratuita para explorar las superficies disponibles. El alcance y el flujo
          de datos varían según el módulo y su configuración.
        </p>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-x-7 gap-y-4">
          <Link href="/signup" className="le-btn-primary text-base">
            <span>Empezar gratis</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
          <Link
            href="/demo"
            className="le-link-underline text-base text-[#F6F3EC] hover:text-[#B8F53C] transition-colors"
          >
            <span>Explorar demos y herramientas</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
