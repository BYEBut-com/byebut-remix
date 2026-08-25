"use client";

import { useEffect, useRef, useState } from 'react';

// Cada bloque responde UNA pregunta real del usuario
// "¿Por qué ByeBut y no cualquier otra app de control parental?"
const DIFFERENTIALS = [
  {
    tag: 'Para familias',
    headline: 'Menos peleas, no más reglas.',
    body: 'Otras apps bloquean y generan conflicto. ByeBut establece acuerdos digitales que toda la familia firma. Los chicos entienden por qué, no solo qué está bloqueado.',
    stat: { value: '87%', label: 'menos conflictos reportados el primer mes' },
    accent: '#10B981',
    size: 'lg',
  },
  {
    tag: 'Privacidad',
    headline: 'No espiamos. Nunca.',
    body: 'No grabamos pantallas, no leemos mensajes, no registramos teclas. Solo gestionamos el tiempo de uso. Tus datos se quedan en tus dispositivos.',
    stat: { value: '0', label: 'servidores de terceros con tus datos' },
    accent: '#C9A227',
    size: 'sm',
  },
  {
    tag: 'Para menores',
    headline: 'Sus Brotes crecen mientras descansan de las pantallas.',
    body: 'Cada hora desconectada genera Brotes — puntos canjeables por deporte, descuentos y actividades reales. Los chicos tienen un motivo propio para desconectarse.',
    stat: { value: '3x', label: 'más motivación que el bloqueo simple' },
    accent: '#10B981',
    size: 'sm',
  },
  {
    tag: 'Para empresas',
    headline: 'Bienestar que aparece en los reportes ESG.',
    body: 'El CO₂ evitado por tu equipo se certifica y exporta automáticamente para tus informes de sostenibilidad. No hace falta una consultora externa para eso.',
    stat: { value: '40%', label: 'menos burnout en equipos con ByeBut activo' },
    accent: '#C9A227',
    size: 'sm',
  },
  {
    tag: 'Para escuelas',
    headline: 'Aulas con foco sin conflicto docente.',
    body: 'El docente activa el modo clase en segundos desde cualquier dispositivo. Sin IT, sin configuraciones complejas. Y el director tiene el reporte del ministerio generado solo.',
    stat: { value: '48h', label: 'para implementar en toda la institución' },
    accent: '#10B981',
    size: 'sm',
  },
  {
    tag: 'Impacto real',
    headline: 'Cada desconexión reduce la huella de carbono del planeta.',
    body: 'Los dispositivos consumen energía incluso en espera. Menos uso = menos CO₂. ByeBut mide ese ahorro en tiempo real y lo convierte en algo tangible para tu familia o empresa.',
    stat: { value: '18 t', label: 'CO₂ evitado por la comunidad ByeBut este mes' },
    accent: '#C9A227',
    size: 'lg',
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
    <section className="py-20 sm:py-24 bg-[#F7F8F7]">
      <div className="max-w-6xl mx-auto px-5 sm:px-8">

        {/* Encabezado */}
        <div className="max-w-xl mb-14">
          <p className="text-xs font-semibold text-[#1A5F1A] uppercase tracking-widest mb-3">
            Por qué ByeBut
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold text-[#0D1117] leading-tight">
            No es control parental. Es un acuerdo familiar con impacto real.
          </h2>
        </div>

        {/* Bento grid asimétrico */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 auto-rows-auto">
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
                  ${isLarge ? 'lg:col-span-2' : ''}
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
                <p className="text-[#4B5563] text-sm leading-relaxed mb-6">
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
