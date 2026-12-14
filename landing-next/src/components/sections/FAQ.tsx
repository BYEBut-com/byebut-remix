'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Plus, Minus } from 'lucide-react';
import { useLandingContent } from '@/hooks/useLandingContent';
import { getLandingFaqs } from '@/lib/landing-faq';
import { FAQSchema } from '@/components/seo/StructuredData';

export function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const { get } = useLandingContent(null);
  const content = get('faq');
  const faqs = getLandingFaqs(content);
  const toggle = (index: number) => setOpenIndex(openIndex === index ? null : index);

  return (
    <>
      <FAQSchema content={content} />
      <section id="faq" className="border-t border-[#E5E7EB] bg-zinc-900 py-12 sm:py-16">
        <div className="mx-auto max-w-3xl px-5 sm:px-8">
          <div className="mb-8 flex items-end justify-between gap-6">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-[#1A5F1A]">
                Preguntas frecuentes
              </p>
              <h2 className="text-2xl font-bold leading-tight text-[#09090b] sm:text-3xl">
                Preguntas frecuentes
              </h2>
            </div>
            <Link
              href="/contact"
              className="hidden shrink-0 text-sm font-semibold text-[#1A5F1A] hover:underline sm:block"
            >
              ¿Necesitás ayuda?
            </Link>
          </div>

          <div className="grid gap-2 md:grid-cols-2">
            {faqs.map(({ q, a }, index) => {
              const isOpen = openIndex === index;
              return (
                <div
                  key={q}
                  className={`rounded-xl border transition-all duration-200 ${
                    isOpen
                      ? 'border-[#1A5F1A]/30 bg-zinc-900 shadow-sm'
                      : 'border-[#EAECEB] bg-zinc-900 hover:border-[#1A5F1A]/20'
                  }`}
                >
                  <button
                    onClick={() => toggle(index)}
                    aria-expanded={isOpen}
                    className="flex w-full cursor-pointer items-start justify-between gap-4 rounded-xl px-5 py-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A5F1A]"
                  >
                    <span className="font-semibold text-[#09090b] text-base leading-snug">{q}</span>
                    <span className="flex-shrink-0 mt-0.5 text-[#4B5563]">
                      {isOpen ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                    </span>
                  </button>

                  <div
                    className={`overflow-hidden transition-all duration-300 ${
                      isOpen ? 'max-h-96' : 'max-h-0'
                    }`}
                  >
                    <p className="px-6 pb-6 text-[#4B5563] text-sm leading-relaxed border-t border-[#F0F1F0] pt-4">
                      {a}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-7 text-center">
            <p className="text-sm text-[#6B7280]">
              ¿Tenés otra pregunta?{' '}
              <Link href="/contact" className="text-[#1A5F1A] font-medium hover:underline">
                Escribinos
              </Link>{' '}
              desde el formulario de contacto.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
