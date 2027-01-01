'use client';

/**
 * FaqEditorialV2 — Acordeón semántico nativo (<details>/<summary>)
 * sobre Papel Piedra (#EFEBE2), siguiendo las mejores prácticas de accesibilidad
 * (buscable vía Ctrl+F, sin headings dentro de <summary>, indicador junto al texto).
 */

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { getLandingFaqs, groupLandingFaqs } from '@/lib/landing-faq';

export function FaqEditorialV2({ content }: { content?: Record<string, unknown> }) {
  const groups = groupLandingFaqs(getLandingFaqs(content));

  return (
    <section
      id="faq-home"
      aria-labelledby="faq-editorial-heading"
      className="le-band-stone relative py-20 sm:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          {/* Columna izquierda sticky */}
          <div className="lg:col-span-5 lg:sticky lg:top-28">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#E8451E] mb-3">
              Preguntas frecuentes
            </p>
            <h2
              id="faq-editorial-heading"
              className="font-editorial text-4xl sm:text-5xl font-medium tracking-[-0.03em] leading-[1.04] text-[#141210]"
            >
              Lo que todos preguntan.{' '}
              <em className="italic font-normal text-[#5C564D]">Sin letra chica.</em>
            </h2>
            <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#5C564D] max-w-sm">
              Respuestas directas sobre precios, alcance por módulo y cómo cuidamos tus datos.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-6">
              <Link
                href="/faq"
                className="le-link-underline text-sm font-semibold text-[#141210] hover:text-[#E8451E] transition-colors"
              >
                <span>Ver FAQ completo</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                href="/contact"
                className="le-link-underline text-sm font-semibold text-[#5C564D] hover:text-[#141210] transition-colors"
              >
                <span>Escribinos directo</span>
              </Link>
            </div>
          </div>

          {/* Columna derecha: acordeón nativo <details> */}
          <div className="lg:col-span-7 space-y-8">
            {groups.map((group, groupIndex) => (
              <section key={group.category} aria-label={group.category}>
                <h3 className="mb-3 font-mono text-[11px] uppercase tracking-[0.18em] text-[#5C564D]">
                  {group.category}
                </h3>
                <div className="le-faq-list border-t border-[#C8BFB0] divide-y divide-[#C8BFB0]">
                  {group.faqs.map((item, index) => (
                    <details
                      key={item.q}
                      open={groupIndex === 0 && index === 0}
                      className="le-faq-item"
                    >
                      <summary className="le-faq-summary py-5 sm:py-6 text-left text-base sm:text-lg font-medium text-[#141210] hover:text-[#E8451E] transition-colors">
                        <span>{item.q}</span>
                      </summary>
                      <div className="le-faq-content pb-6 pl-7 pr-4 text-sm sm:text-[15px] leading-relaxed text-[#5C564D]">
                        <p>{item.a}</p>
                      </div>
                    </details>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
