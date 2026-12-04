'use client';

/**
 * LandingFAQ - Preguntas frecuentes de la home (dark)
 *
 * Contenido orientado a conversión: precio, privacidad, datos, segmentos,
 * referidos. Acordeón accesible, mismo lenguaje visual que ProblemDark.
 */

import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Plus } from 'lucide-react';
import Link from 'next/link';

const FAQS = [
  {
    q: '¿ByeBut es gratis?',
    a: 'Hay un plan de entrada sin costo para probar la experiencia base. Los planes pagos agregan funciones avanzadas según el segmento (familia, escuela, empresa). Los precios vigentes están en la sección de planes de esta página.',
  },
  {
    q: '¿Mis datos quedan en servidores de ByeBut?',
    a: 'No para lo esencial. ByeBut está pensado para correr en tu propio dispositivo: las reglas, los hábitos y la información básica no se suben a servidores centralizados. Si usás funciones de cuenta o nube, te mostramos exactamente qué se almacena antes de activarlas.',
  },
  {
    q: '¿Sirve para más que familias?',
    a: 'Sí. La misma lógica de bienestar digital aplica a escuelas, empresas, organismos públicos y otros contextos. Cada segmento tiene su propia landing con casos de uso específicos.',
  },
  {
    q: '¿Cómo funciona el programa de referidos?',
    a: 'Al crear tu cuenta recibís un link único. Cada persona que se registre con tu link queda asociada a tu cuenta y los beneficios se acreditan en tu panel de referidos. Los detalles de tiers y recompensas están siempre visibles en tu dashboard.',
  },
  {
    q: '¿Puedo cancelar cuando quiera?',
    a: 'Sí. No hay permanencia forzada ni contratos anuales obligatorios en los planes estándar. Las condiciones específicas de cada plan están en la página de precios y en los términos de servicio.',
  },
  {
    q: '¿Qué pasa con los dispositivos de chicos o empleados?',
    a: 'ByeBut trabaja con acuerdos explícitos: cada persona ve las reglas, puede proponer cambios y el progreso es visible para todos los involucrados. No es una herramienta de vigilancia oculta.',
  },
];

export function LandingFAQ({ content }: { content?: Record<string, unknown> }) {
  const sectionRef = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  // Content store override: faqs[] live gana sobre el FAQ hardcodeado.
  const str = (v: unknown): string | undefined =>
    typeof v === 'string' && v.trim() ? v : undefined;
  const contentFaqs = Array.isArray(content?.faqs)
    ? (content!.faqs as any[])
        .filter((f) => f && typeof f === 'object' && str(f.q) && str(f.a))
        .map((f) => ({ q: str(f.q)!, a: str(f.a)! }))
    : null;
  const faqs = contentFaqs?.length ? contentFaqs : FAQS;

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setVisible(true);
      },
      { threshold: 0.1 }
    );
    if (sectionRef.current) observer.observe(sectionRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      id="faq-home"
      ref={sectionRef}
      className="relative py-24 sm:py-32 bg-transparent text-zinc-100 overflow-hidden border-t border-zinc-800/60"
    >
      <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-14">
          <span className="inline-block text-xs font-medium tracking-wide text-emerald-400 mb-4">
            Preguntas frecuentes
          </span>
          <h2 className="font-display text-3xl sm:text-5xl font-bold text-zinc-50 tracking-tight leading-[1.1]">
            Lo que todos preguntan.{' '}
            <span className="text-zinc-500">Respondido sin letra chica.</span>
          </h2>
        </div>

        <div className="space-y-3">
          {faqs.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <motion.div
                key={item.q}
                initial={{ opacity: 0, y: 16 }}
                animate={visible ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.4, delay: idx * 0.06 }}
                className={`rounded-lg border transition-colors duration-200 overflow-hidden ${
                  isOpen
                    ? 'bg-zinc-900 border-emerald-500/25'
                    : 'bg-zinc-900/60 border-zinc-800 hover:border-zinc-700'
                }`}
              >
                <button
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full flex items-center justify-between gap-4 px-6 py-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <span className="font-display text-base font-semibold text-zinc-100">
                    {item.q}
                  </span>
                  <span
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-[transform,background-color,color] duration-200 ${
                      isOpen ? 'bg-emerald-500/15 rotate-45' : 'bg-zinc-800'
                    }`}
                  >
                    <Plus className={`w-4 h-4 ${isOpen ? 'text-emerald-400' : 'text-zinc-400'}`} />
                  </span>
                </button>
                <div
                  className={`grid transition-[grid-template-rows] duration-200 ${isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
                >
                  <div className="overflow-hidden">
                    <p className="px-6 pb-6 text-sm leading-relaxed text-zinc-400">{item.a}</p>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        <p className="mt-8 text-center text-sm text-zinc-500">
          ¿Tenés otra pregunta?{' '}
          <Link href="/faq" className="text-emerald-400 hover:text-emerald-300 font-semibold">
            Ver el FAQ completo
          </Link>{' '}
          o{' '}
          <Link href="/contact" className="text-emerald-400 hover:text-emerald-300 font-semibold">
            escribinos directo
          </Link>
          .
        </p>
      </div>
    </section>
  );
}
