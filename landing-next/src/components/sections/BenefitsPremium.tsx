"use client";

import { useEffect, useRef, useState } from 'react';

const DIFFERENTIALS = [
  {
    tag: 'Privacidad',
    headline: 'El bienestar no necesita vigilancia.',
    body: 'ByeBut trabaja con tiempo de uso y hábitos, no con mensajes, teclas ni pantallas grabadas. Cada modo de almacenamiento deja claro qué datos se procesan y dónde.',
    stat: { value: '0', label: 'pantallas grabadas' },
    accent: '#10B981',
    size: 'sm',
  },
  {
    tag: 'Hábitos',
    headline: 'La desconexión se vuelve visible.',
    body: 'Cada pausa suma progreso, acuerdos y Brotes no monetarios. El sistema convierte una intención abstracta en una señal que personas y equipos pueden sostener.',
    stat: { value: '1', label: 'señal clara para cada hábito' },
    accent: '#C9A227',
    size: 'sm',
  },
  {
    tag: 'Impacto',
    headline: 'Menos uso también puede medirse.',
    body: 'ByeBut estima el impacto asociado a la desconexión y muestra la metodología, el estado de los datos y los límites de cada cálculo.',
    stat: { value: 'CO₂', label: 'impacto estimado con trazabilidad' },
    accent: '#C9A227',
    size: 'sm',
  },
];

export function BenefitsPremium() {
  const [visibleItems, setVisibleItems] = useState<Set<number>>(new Set());
  const refs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const observers = refs.current.map((el, idx) => {
      if (!el) return null;
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            setVisibleItems(prev => new Set([...prev, idx]));
          }
        },
        { threshold: 0.15 }
      );
      observer.observe(el);
      return observer;
    });
    return () => observers.forEach(o => o?.disconnect());
  }, []);

  return (
    <section className="relative overflow-hidden border-t border-[#E5E7EB] bg-gradient-to-b from-[#111820] via-[#18231F] to-[#F7F8F7] py-12 sm:py-16">
      <div className="max-w-6xl mx-auto px-5 sm:px-8">

        {/* Encabezado */}
        <div className="mb-8 max-w-xl">
          <p className="text-xs font-semibold text-[#1A5F1A] uppercase tracking-widest mb-3">
            Por qué ByeBut
          </p>
          <h2 className="text-3xl font-bold leading-tight text-white sm:text-4xl">
            Una forma más clara de cuidar tu relación con la tecnología.
          </h2>
        </div>

        {/* Bento grid asimétrico */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {DIFFERENTIALS.map((item, idx) => {
            const isLarge = item.size === 'lg';
            return (
              <div
                key={idx}
                ref={el => { refs.current[idx] = el; }}
                className={`
                  group relative rounded-2xl p-7 bg-white border border-[#EAECEB]
                  hover:border-[#1A5F1A]/30 hover:shadow-lg
                  transition-all duration-300 ease-out
                  ${visibleItems.has(idx)
                    ? 'opacity-100 translate-y-0'
                    : 'opacity-0 translate-y-5'
                  }
                `}
                style={{ transitionDelay: `${idx * 60}ms` }}
              >
                {/* Tag */}
                <span
                  className="inline-block text-xs font-semibold px-2.5 py-1 rounded-full mb-4"
                  style={{
                    backgroundColor: `${item.accent}15`,
                    color: item.accent,
                  }}
                >
                  {item.tag}
                </span>

                {/* Headline */}
                <h3 className="text-lg font-bold text-[#0D1117] mb-3 leading-snug group-hover:text-[#1A5F1A] transition-colors duration-300">
                  {item.headline}
                </h3>

                {/* Body */}
                  <p className="mb-5 text-sm leading-relaxed text-[#4B5563]">
                  {item.body}
                </p>

                {/* Stat */}
                <div className="border-t border-[#F0F1F0] pt-4 flex items-baseline gap-2">
                  <span
                    className="text-2xl font-bold"
                    style={{ color: item.accent }}
                  >
                    {item.stat.value}
                  </span>
                  <span className="text-xs text-[#6B7280] leading-tight">
                    {item.stat.label}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

      </div>
    </section>
  );
}
