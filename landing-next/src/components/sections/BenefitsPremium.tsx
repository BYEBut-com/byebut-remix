"use client";

// Performance optimization applied: Optimize maintainability in C:\Users\byebu\Desktop\ByeBut Remix\landing-next\src\components\sections\BenefitsPremium.tsx
// Applied by ByeBut Prediction Engine - 2026-09-22 05:51:23 UTC

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useScrollEffect } from '@/hooks/useScrollEffect';
import { Shield, Lightbulb, TrendingUp } from 'lucide-react';

// Constants
const SCROLL_THRESHOLD = 0.1;
const DIFFERENTIALS = [
  {
    tag: 'Privacidad',
    headline: 'Tus datos, tuyos.',
    body: 'ByeBut trabaja con tiempo de uso y hábitos, no con mensajes ni pantallas grabadas. Cada modo deja claro qué datos se procesan y dónde.',
    stat: { value: '0', label: 'pantallas grabadas' },
    accent: '#10B981',
    size: 'sm',
    icon: Shield,
    image: '/screenshots/dashboard-desktop.png',
  },
  {
    tag: 'Hábitos',
    headline: 'La desconexión se ve.',
    body: 'Cada pausa suma progreso y hábitos sostenibles. El sistema convierte una intención en una señal que puedes sostener.',
    stat: { value: '1', label: 'señal clara por hábito' },
    accent: '#C9A227',
    size: 'sm',
    icon: Lightbulb,
    image: '/screenshots/carbon-mobile.png',
  },
  {
    tag: 'Impacto',
    headline: 'Menos uso, también medible.',
    body: 'ByeBut estima el impacto de la desconexión y muestra la metodología, el estado de los datos y los límites de cada cálculo.',
    stat: { value: 'CO₂', label: 'impacto estimado con trazabilidad' },
    accent: '#C9A227',
    size: 'sm',
    icon: TrendingUp,
    image: '/screenshots/marketplace-desktop.png',
  },
] as const;

export function BenefitsPremium() {
  const [visibleItems, setVisibleItems] = useState<Set<number>>(new Set());
  const [hoveredItem, setHoveredItem] = useState<number | null>(null);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const { elementRef: sectionRef, isVisible: sectionVisible } = useScrollEffect({ threshold: SCROLL_THRESHOLD });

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
    <section ref={sectionRef} className="relative overflow-hidden border-t border-[#E5E7EB] bg-gradient-to-b from-[#111820] via-[#18231F] to-[#F7F8F7] py-20 sm:py-24 md:py-32">
      {/* Background effects - más sutiles, menos genérico */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className={`absolute top-0 right-[25%] w-[400px] h-[400px] bg-[#10B981]/4 rounded-full blur-[120px] transition-transform duration-1000 ${sectionVisible ? 'scale-100' : 'scale-75'}`} />
        <div className={`absolute bottom-0 left-[15%] w-[300px] h-[300px] bg-[#C9A227]/3 rounded-full blur-[100px] transition-transform duration-1000 ${sectionVisible ? 'scale-100' : 'scale-75'}`} style={{ transitionDelay: '0.2s' }} />
      </div>

      {/* ASIMETRÍA INTENCIONAL: 60/40 split */}
      <div className={`relative max-w-7xl mx-auto px-4 sm:px-6 md:px-8 transition-all duration-1000 ${sectionVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}>

        {/* TYPOGRAPHY-FIRST: Tight tracking, larger headline */}
        <div className="mb-16 max-w-2xl">
          <p className="text-xs font-semibold text-[#10B981] uppercase tracking-widest mb-4">
            Por qué ByeBut
          </p>
          <h2 className="text-4xl sm:text-5xl md:text-6xl font-bold leading-tight text-white" style={{ letterSpacing: '-0.02em' }}>
            Una forma más clara de cuidar tu relación con la tecnología.
          </h2>
        </div>

        {/* Bento grid asimétrico - 60/40 split */}
        <div className="grid grid-cols-1 gap-8 md:grid-cols-[1.8fr_1.2fr]">
          {/* Card grande (60%) */}
          <div
            ref={el => { refs.current[0] = el; }}
            className={`
              group relative rounded-3xl overflow-hidden bg-white border border-[#EAECEB]
              hover:border-[#10B981]/40 hover:shadow-2xl hover:shadow-[#10B981]/10
              transition-all duration-500 ease-out
              ${visibleItems.has(0)
                ? 'opacity-100 translate-y-0'
                : 'opacity-0 translate-y-8'
              }
              ${hoveredItem === 0 ? 'scale-[1.01]' : ''}
            `}
            style={{ transitionDelay: '0ms' }}
            onMouseEnter={() => setHoveredItem(0)}
            onMouseLeave={() => setHoveredItem(null)}
          >
            {/* Glow effect - más sutil */}
            <div
              className={`absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 blur-2xl`}
              style={{ backgroundColor: '#10B98110' }}
            />

            {/* Content */}
            <div className="relative z-10 p-8 sm:p-10">
              {/* Icon */}
              <div className={`mb-6 w-16 h-16 rounded-2xl flex items-center justify-center transition-all duration-300 ${hoveredItem === 0 ? 'scale-110' : ''}`} style={{ backgroundColor: '#10B98115' }}>
                <Shield className={`w-8 h-8 transition-colors duration-300`} style={{ color: '#10B981' }} />
              </div>

              {/* Tag */}
              <span
                className="inline-block text-xs font-semibold px-4 py-2 rounded-full mb-6 transition-all duration-300"
                style={{
                  backgroundColor: '#10B98115',
                  color: '#10B981',
                }}
              >
                Privacidad
              </span>

              {/* Headline - Typography-first */}
              <h3 className="text-2xl sm:text-3xl font-bold text-[#0D1117] mb-4 leading-snug group-hover:text-[#10B981] transition-colors duration-300" style={{ letterSpacing: '-0.01em' }}>
                Tus datos, tuyos.
              </h3>

              {/* Body - Simplificado, 5th-7th grade */}
              <p className="mb-8 text-base sm:text-lg leading-relaxed text-[#4B5563] group-hover:text-[#0D1117]/80 transition-colors duration-300" style={{ lineHeight: '1.6' }}>
                ByeBut trabaja con tiempo de uso y hábitos, no con mensajes ni pantallas grabadas. Cada modo deja claro qué datos se procesan y dónde.
              </p>

              {/* Image preview */}
              <div className="mb-8 rounded-2xl overflow-hidden border border-[#EAECEB] group-hover:border-[#10B981]/20 transition-colors duration-300">
                <div className="relative h-48 w-full bg-gradient-to-br from-[#F7F8F7] to-[#EAECEB]">
                  <Image
                    src={DIFFERENTIALS[0].image}
                    alt={DIFFERENTIALS[0].headline}
                    fill
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  />
                </div>
              </div>

              {/* Stat */}
              <div className="border-t border-[#F0F1F0] pt-6 flex items-baseline gap-3">
                <span
                  className="text-4xl font-bold transition-all duration-300 group-hover:scale-110"
                  style={{ color: '#10B981' }}
                >
                  {DIFFERENTIALS[0].stat.value}
                </span>
                <span className="text-sm text-[#6B7280] leading-tight group-hover:text-[#0D1117]/60 transition-colors duration-300">
                  {DIFFERENTIALS[0].stat.label}
                </span>
              </div>
            </div>
          </div>

          {/* Cards pequeños (40%) */}
          <div className="flex flex-col gap-8">
            {DIFFERENTIALS.slice(1).map((item, idx) => {
              const arrayIdx = idx + 1;
              const Icon = item.icon;
              return (
                <div
                  key={arrayIdx}
                  ref={el => { refs.current[arrayIdx] = el; }}
                  className={`
                    group relative rounded-2xl overflow-hidden bg-white border border-[#EAECEB]
                    hover:border-[#C9A227]/40 hover:shadow-xl hover:shadow-[#C9A227]/10
                    transition-all duration-500 ease-out
                    ${visibleItems.has(arrayIdx)
                      ? 'opacity-100 translate-y-0'
                      : 'opacity-0 translate-y-8'
                    }
                    ${hoveredItem === arrayIdx ? 'scale-[1.02]' : ''}
                  `}
                  style={{ transitionDelay: `${arrayIdx * 150}ms` }}
                  onMouseEnter={() => setHoveredItem(arrayIdx)}
                  onMouseLeave={() => setHoveredItem(null)}
                >
                  {/* Glow effect */}
                  <div
                    className={`absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 blur-xl`}
                    style={{ backgroundColor: `${item.accent}15` }}
                  />

                  {/* Content */}
                  <div className="relative z-10 p-6 sm:p-8">
                    {/* Icon */}
                    <div className={`mb-4 w-12 h-12 rounded-xl flex items-center justify-center transition-all duration-300 ${hoveredItem === arrayIdx ? 'scale-110' : ''}`} style={{ backgroundColor: `${item.accent}15` }}>
                      <Icon className={`w-6 h-6 transition-colors duration-300`} style={{ color: item.accent }} />
                    </div>

                    {/* Tag */}
                    <span
                      className="inline-block text-xs font-semibold px-3 py-1.5 rounded-full mb-4 transition-all duration-300"
                      style={{
                        backgroundColor: `${item.accent}15`,
                        color: item.accent,
                      }}
                    >
                      {item.tag}
                    </span>

                    {/* Headline */}
                    <h3 className="text-lg font-bold text-[#0D1117] mb-3 leading-snug group-hover:text-[#C9A227] transition-colors duration-300">
                      {item.headline}
                    </h3>

                    {/* Body */}
                    <p className="mb-6 text-sm leading-relaxed text-[#4B5563] group-hover:text-[#0D1117]/80 transition-colors duration-300">
                      {item.body}
                    </p>

                    {/* Stat */}
                    <div className="border-t border-[#F0F1F0] pt-4 flex items-baseline gap-2">
                      <span
                        className="text-2xl font-bold transition-all duration-300 group-hover:scale-110"
                        style={{ color: item.accent }}
                      >
                        {item.stat.value}
                      </span>
                      <span className="text-xs text-[#6B7280] leading-tight group-hover:text-[#0D1117]/60 transition-colors duration-300">
                        {item.stat.label}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>
    </section>
  );
}
