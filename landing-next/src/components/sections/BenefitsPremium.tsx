'use client';

import { useEffect, useRef, useState } from 'react';
import { useScrollEffect } from '@/hooks/useScrollEffect';
import { COLORS } from '@/lib/design-constants';
import {
  TYPOGRAPHY,
  getGlowShadow,
  PREMIUM_SHADOWS,
  getStaggerDelay,
} from '@/lib/design-system-v2';
import { type Segment } from '@/lib/segments';

type SegmentType = Segment | null;

interface BenefitsPremiumProps {
  segment?: SegmentType;
  /** Override desde el content store (landing_content live). */
  content?: Record<string, unknown>;
}

interface Benefit {
  tag: string;
  headline: string;
  body: string;
  stat: { value: string; label: string };
  accent: string;
}

function getBenefitsBySegment(segment: SegmentType | undefined): Benefit[] {
  const families: Benefit[] = [
    {
      tag: 'Privacidad Absoluta',
      headline: 'Tus datos son sagrados.',
      body: 'ByeBut minimiza los datos que se comparten: los hábitos sensibles se procesan con criptografía local y solo se sincronizan métricas agregadas. No lee mensajes ni usa cámaras.',
      stat: { value: 'En el dispositivo', label: 'Procesamiento local' },
      accent: '#10B981',
    },
    {
      tag: 'Consciencia Diaria',
      headline: 'Claridad en tiempo real.',
      body: 'Descubrí patrones de descanso y uso para tomar decisiones informadas que mejoren la energía de toda la familia.',
      stat: { value: 'Silencioso', label: 'Sin intervención' },
      accent: '#10B981',
    },
    {
      tag: 'Impacto Tangible',
      headline: 'Hábitos que perduran.',
      body: 'Acuerdos fluidos que transforman la relación con los dispositivos desde la primera noche sin resistencia.',
      stat: { value: 'Sostenibles', label: 'Hábitos a largo plazo' },
      accent: '#10B981',
    },
  ];

  const enterprise: Benefit[] = [
    {
      tag: 'Foco Profundo',
      headline: 'Rendimiento sin desgaste.',
      body: 'Protegé los bloques de concentración de tu equipo eliminando la sobrecarga de interrupciones digitales.',
      stat: { value: 'Enfoque', label: 'Bloques de concentración protegidos' },
      accent: '#3B82F6',
    },
    {
      tag: 'Sostenibilidad',
      headline: 'Cultura de excelencia.',
      body: 'Metas alcanzadas a tiempo con equipos motivados y con energía mental renovada.',
      stat: { value: 'Bienestar', label: 'Menos interrupciones' },
      accent: '#3B82F6',
    },
    {
      tag: 'Retorno Directo',
      headline: 'Inversión verificable.',
      body: 'Telemetría de productividad transparente que valida el impacto en los resultados del negocio.',
      stat: { value: 'Medible', label: 'Telemetría de productividad' },
      accent: '#3B82F6',
    },
  ];

  const schools: Benefit[] = [
    {
      tag: 'Atención Plena',
      headline: 'Aulas conectadas con el saber.',
      body: 'La curiosidad y la participación vuelven a ser protagonistas en cada hora de clase.',
      stat: { value: 'Participación', label: 'Aulas más conectadas' },
      accent: '#6366F1',
    },
    {
      tag: 'Convivencia',
      headline: 'Clima escolar cuidado.',
      body: 'Espacios formativos seguros donde los estudiantes se relacionan cara a cara.',
      stat: { value: 'Convivencia', label: 'Espacios seguros' },
      accent: '#6366F1',
    },
    {
      tag: 'Simplicidad',
      headline: 'Gestión sin fricción.',
      body: 'Herramientas ágiles que potencian a los educadores sin sumarles tareas administrativas.',
      stat: { value: 'Simple', label: 'Configuración centralizada' },
      accent: '#6366F1',
    },
  ];

  if (segment === 'enterprise') return enterprise;
  if (segment === 'schools') return schools;
  return families;
}

export function BenefitsPremium({ segment, content }: BenefitsPremiumProps) {
  const [hoveredItem, setHoveredItem] = useState<number | null>(null);
  const [sectionVisible, setSectionVisible] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const [visibleItems, setVisibleItems] = useState<Set<number>>(new Set());

  const defaultBenefits = getBenefitsBySegment(segment);

  // Content store override: benefits[] live gana sobre defaults por segmento.
  const str = (v: unknown): string | undefined =>
    typeof v === 'string' && v.trim() ? v : undefined;
  const contentBenefits = Array.isArray(content?.benefits)
    ? (content!.benefits as any[])
        .filter((b) => b && typeof b === 'object')
        .map((b, i) => ({
          tag: str(b.tag) ?? defaultBenefits[i]?.tag ?? '',
          headline: str(b.headline) ?? defaultBenefits[i]?.headline ?? '',
          body: str(b.body) ?? str(b.description) ?? defaultBenefits[i]?.body ?? '',
          stat: {
            value: str(b.stat?.value) ?? defaultBenefits[i]?.stat.value ?? '',
            label: str(b.stat?.label) ?? defaultBenefits[i]?.stat.label ?? '',
          },
          accent: str(b.accent) ?? defaultBenefits[i]?.accent ?? '#10B981',
        }))
        .filter((b) => b.headline)
    : null;
  const benefits: Benefit[] = contentBenefits?.length ? contentBenefits : defaultBenefits;

  const header = {
    eyebrow: str(content?.eyebrow) ?? 'BENEFICIOS DISEÑADOS PARA TU TRANQUILIDAD',
    title: str(content?.title) ?? 'INGENIERÍA PARA TU TRANQUILIDAD',
    subtitle:
      str(content?.subtitle) ??
      'Beneficios concretos, verificables y diseñados para integrarse sin fricción en tu rutina.',
  };

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSectionVisible(true);
        }
      },
      { threshold: 0.1 }
    );

    if (sectionRef.current) {
      observer.observe(sectionRef.current);
    }

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const itemObservers = refs.current.map((ref, idx) => {
      if (!ref) return null;
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            setVisibleItems((prev) => new Set([...prev, idx]));
          }
        },
        { threshold: 0.15 }
      );
      observer.observe(ref);
      return observer;
    });

    return () => {
      itemObservers.forEach((obs) => obs?.disconnect());
    };
  }, [benefits]);

  return (
    <section
      id="beneficios"
      ref={sectionRef}
      className="relative py-24 sm:py-32 bg-transparent text-white overflow-hidden border-t border-b border-white/5"
    >
      {/* Dynamic Ambient Background Glows */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/2 left-1/4 -translate-y-1/2 w-[500px] h-[500px] bg-emerald-500/[0.04] rounded-full blur-[140px]" />
        <div className="absolute top-1/2 right-1/4 -translate-y-1/2 w-[400px] h-[400px] bg-teal-500/[0.03] rounded-full blur-[120px]" />
      </div>

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 md:px-8 z-10">
        {/* Section Header */}
        <div className="mb-16 sm:mb-20 max-w-3xl">
          <span className="inline-block text-xs font-semibold uppercase tracking-widest text-emerald-400 mb-3 px-3.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20">
            {header.eyebrow}
          </span>
          <h2 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight uppercase leading-[1.1]">
            {header.title}
          </h2>
          <p className="mt-4 text-base sm:text-lg text-slate-300 font-light leading-relaxed">
            {header.subtitle}
          </p>
        </div>

        {/* Unified Dark Glass Grid (Sin bloques blancos discordantes) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
          {benefits.map((item, idx) => (
            <div
              key={idx}
              ref={(el) => {
                refs.current[idx] = el;
              }}
              onMouseEnter={() => setHoveredItem(idx)}
              onMouseLeave={() => setHoveredItem(null)}
              className={`group relative rounded-3xl p-8 bg-[#0D1220]/80 border transition-all duration-500 backdrop-blur-xl ${
                visibleItems.has(idx) ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
              } ${hoveredItem === idx ? '-translate-y-1.5 shadow-[0_0_40px_rgba(16,185,129,0.2)]' : 'shadow-xl'}`}
              style={{
                borderColor: hoveredItem === idx ? `${item.accent}60` : 'rgba(255, 255, 255, 0.08)',
              }}
            >
              {/* Subtle top specular accent line */}
              <div
                className="absolute top-0 inset-x-0 h-px transition-opacity duration-300"
                style={{
                  background: `linear-gradient(90deg, transparent, ${item.accent}80, transparent)`,
                  opacity: hoveredItem === idx ? 1 : 0.3,
                }}
              />

              {/* Tag */}
              <span
                className="inline-block text-[11px] font-mono uppercase tracking-wider px-3 py-1 rounded-full mb-6 font-semibold"
                style={{
                  backgroundColor: `${item.accent}15`,
                  color: item.accent,
                  border: `1px solid ${item.accent}30`,
                }}
              >
                {item.tag}
              </span>

              {/* Headline */}
              <h3 className="text-xl font-bold text-white mb-3 tracking-tight group-hover:text-emerald-300 transition-colors">
                {item.headline}
              </h3>

              {/* Body */}
              <p className="text-sm leading-relaxed text-slate-400 group-hover:text-slate-300 transition-colors mb-8">
                {item.body}
              </p>

              {/* Stat footer */}
              <div className="pt-5 border-t border-white/10 flex items-baseline gap-3">
                <span className="text-3xl font-black tracking-tight" style={{ color: item.accent }}>
                  {item.stat.value}
                </span>
                <span className="text-xs uppercase tracking-wider text-slate-400 font-medium">
                  {item.stat.label}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
