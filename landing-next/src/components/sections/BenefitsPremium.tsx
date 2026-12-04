'use client';

import { useEffect, useRef, useState } from 'react';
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
}

function getBenefitsBySegment(segment: SegmentType | undefined): Benefit[] {
  const families: Benefit[] = [
    {
      tag: 'Privacidad Absoluta',
      headline: 'Tus datos son sagrados.',
      body: 'ByeBut minimiza los datos que se comparten: los hábitos sensibles se procesan con criptografía local y solo se sincronizan métricas agregadas. No lee mensajes ni usa cámaras.',
      stat: { value: 'En el dispositivo', label: 'Procesamiento local' },
    },
    {
      tag: 'Consciencia Diaria',
      headline: 'Claridad en tiempo real.',
      body: 'Descubrí patrones de descanso y uso para tomar decisiones informadas que mejoren la energía de toda la familia.',
      stat: { value: 'Silencioso', label: 'Sin intervención' },
    },
    {
      tag: 'Impacto Tangible',
      headline: 'Hábitos que perduran.',
      body: 'Acuerdos fluidos que transforman la relación con los dispositivos desde la primera noche sin resistencia.',
      stat: { value: 'Sostenibles', label: 'Hábitos a largo plazo' },
    },
  ];

  const enterprise: Benefit[] = [
    {
      tag: 'Foco Profundo',
      headline: 'Rendimiento sin desgaste.',
      body: 'Protegé los bloques de concentración de tu equipo eliminando la sobrecarga de interrupciones digitales.',
      stat: { value: 'Enfoque', label: 'Bloques de concentración protegidos' },
    },
    {
      tag: 'Sostenibilidad',
      headline: 'Cultura de excelencia.',
      body: 'Metas alcanzadas a tiempo con equipos motivados y con energía mental renovada.',
      stat: { value: 'Bienestar', label: 'Menos interrupciones' },
    },
    {
      tag: 'Retorno Directo',
      headline: 'Inversión verificable.',
      body: 'Telemetría de productividad transparente que valida el impacto en los resultados del negocio.',
      stat: { value: 'Medible', label: 'Telemetría de productividad' },
    },
  ];

  const schools: Benefit[] = [
    {
      tag: 'Atención Plena',
      headline: 'Aulas conectadas con el saber.',
      body: 'La curiosidad y la participación vuelven a ser protagonistas en cada hora de clase.',
      stat: { value: 'Participación', label: 'Aulas más conectadas' },
    },
    {
      tag: 'Convivencia',
      headline: 'Clima escolar cuidado.',
      body: 'Espacios formativos seguros donde los estudiantes se relacionan cara a cara.',
      stat: { value: 'Convivencia', label: 'Espacios seguros' },
    },
    {
      tag: 'Simplicidad',
      headline: 'Gestión sin fricción.',
      body: 'Herramientas ágiles que potencian a los educadores sin sumarles tareas administrativas.',
      stat: { value: 'Simple', label: 'Configuración centralizada' },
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
        }))
        .filter((b) => b.headline)
    : null;
  const benefits: Benefit[] = contentBenefits?.length ? contentBenefits : defaultBenefits;

  const header = {
    eyebrow: str(content?.eyebrow) ?? 'Beneficios diseñados para tu tranquilidad',
    title: str(content?.title) ?? 'Ingeniería para tu tranquilidad',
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
      className="relative py-24 sm:py-32 bg-transparent text-zinc-100 overflow-hidden border-t border-b border-zinc-800/60"
    >
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 md:px-8 z-10">
        {/* Section Header */}
        <div className="mb-16 sm:mb-20 max-w-3xl">
          <span className="inline-block text-xs font-medium tracking-wide text-emerald-400 mb-3">
            {header.eyebrow}
          </span>
          <h2 className="font-display text-3xl sm:text-5xl lg:text-6xl font-bold text-zinc-50 tracking-tight leading-[1.1]">
            {header.title}
          </h2>
          <p className="mt-4 text-base sm:text-lg text-zinc-300 font-light leading-relaxed">
            {header.subtitle}
          </p>
        </div>

        {/* Grid de beneficios */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
          {benefits.map((item, idx) => (
            <div
              key={idx}
              ref={(el) => {
                refs.current[idx] = el;
              }}
              onMouseEnter={() => setHoveredItem(idx)}
              onMouseLeave={() => setHoveredItem(null)}
              className={`group relative rounded-xl p-8 bg-zinc-900/50 border transition-all duration-500 ${
                visibleItems.has(idx) ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
              } ${hoveredItem === idx ? 'border-zinc-700 -translate-y-1.5' : 'border-zinc-800'}`}
            >
              {/* Tag */}
              <span className="inline-block text-xs font-medium tracking-wide text-emerald-400 mb-6">
                {item.tag}
              </span>

              {/* Headline */}
              <h3 className="font-display text-xl font-bold text-zinc-100 mb-3 tracking-tight group-hover:text-emerald-300 transition-colors">
                {item.headline}
              </h3>

              {/* Body */}
              <p className="text-sm leading-relaxed text-zinc-400 group-hover:text-zinc-300 transition-colors mb-8">
                {item.body}
              </p>

              {/* Stat footer */}
              <div className="pt-5 border-t border-zinc-800 flex items-baseline gap-3">
                <span className="text-3xl font-bold tracking-tight text-emerald-400">
                  {item.stat.value}
                </span>
                <span className="text-xs tracking-wide text-zinc-400 font-medium">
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
