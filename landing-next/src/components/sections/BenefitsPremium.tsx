'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useScrollEffect } from '@/hooks/useScrollEffect';
import { Shield, Lightbulb, TrendingUp, Lock, Zap, CheckCircle } from 'lucide-react';
import { COLORS } from '@/lib/design-constants';

// Type definitions
type SegmentType = 'families' | 'enterprise' | 'schools' | null;

interface BenefitsPremiumProps {
  segment?: SegmentType;
}

interface Benefit {
  tag: string;
  headline: string;
  body: string;
  stat: { value: string; label: string };
  accent: string;
  size: 'lg' | 'sm';
  icon: any;
  image?: string;
}

// Constants
const SCROLL_THRESHOLD = 0.1;

// Function to get benefits based on segment
function getBenefitsBySegment(segment: SegmentType | undefined): Benefit[] {
  const families: Benefit[] = [
    {
      tag: 'Privacidad',
      headline: 'Tus datos, tuyos.',
      body: 'ByeBut trabaja con tiempo de uso y hábitos, no con mensajes ni pantallas grabadas. Tu privacidad está garantizada.',
      stat: { value: '100%', label: 'privacidad familiar' },
      accent: COLORS.families.primary,
      size: 'lg',
      icon: Lock,
    },
    {
      tag: 'Monitoreo Real-time',
      headline: 'Sabe qué está pasando en el hogar.',
      body: 'Alertas en tiempo real cuando los patrones cambian. Detecta fatiga digital, patrones de sueño y tendencias de bienestar.',
      stat: { value: '24/7', label: 'vigilancia inteligente' },
      accent: COLORS.families.primary,
      size: 'sm',
      icon: Zap,
    },
    {
      tag: 'Bienestar Familiar',
      headline: 'Armonía digital en el hogar.',
      body: 'Negocia límites con tus hijos basado en datos. Menos conflictos, más confianza. Reportes semanales de bienestar familiar.',
      stat: { value: '+80%', label: 'armonía familiar medida' },
      accent: COLORS.families.primary,
      size: 'sm',
      icon: TrendingUp,
    },
  ];

  const enterprise: Benefit[] = [
    {
      tag: 'Automatización Corporativa',
      headline: 'El sistema trabaja por tu equipo.',
      body: 'Políticas de uso configuradas una vez. ByeBut detecta patrones de burnout, sugiere rebalances y aplica controles automáticamente en toda la flota.',
      stat: { value: '24/7', label: 'monitoreo empresarial' },
      accent: COLORS.luxury,
      size: 'lg',
      icon: Lightbulb,
    },
    {
      tag: 'ESG Reporting',
      headline: 'Reportes ESG automáticos y certificados.',
      body: 'Medición de CO₂ por dispositivo. Reportes mensuales listos para stakeholders. Cumplimiento automático de ESG frameworks internacionales.',
      stat: { value: 'ISO', label: '14064 certificado' },
      accent: COLORS.luxury,
      size: 'sm',
      icon: CheckCircle,
    },
    {
      tag: 'Compliance',
      headline: 'Cumplimiento integrado.',
      body: 'Controles de seguridad integrados. Auditoría de acceso a datos corporativos. Sincronización con políticas de GDPR/COPPA/SOC2.',
      stat: { value: '100%', label: 'compliance automatizado' },
      accent: COLORS.luxury,
      size: 'sm',
      icon: Shield,
    },
  ];

  const schools: Benefit[] = [
    {
      tag: 'Seguridad Digital',
      headline: 'Aulas seguras, estudiantes protegidos.',
      body: 'Control de acceso a contenido inapropiado. Prevención de cyberbullying. Auditoría de actividad de estudiantes con respeto a privacidad.',
      stat: { value: '100%', label: 'protección estudiantil' },
      accent: COLORS.families.primary,
      size: 'lg',
      icon: Shield,
    },
    {
      tag: 'Control Institucional',
      headline: 'Un panel para toda la escuela.',
      body: 'Gestión centralizada de dispositivos por aula, grado o institución. Sincronización automática con sistemas escolares existentes (LMS, SIS).',
      stat: { value: '1', label: 'panel para gestionar todo' },
      accent: COLORS.families.primary,
      size: 'sm',
      icon: Lightbulb,
    },
    {
      tag: 'Herramientas Educativas',
      headline: 'Enseña buenos hábitos digitales.',
      body: 'Reports para docentes sobre patrones de aprendizaje. Módulos educativos sobre ciudadanía digital integrados en el currículum.',
      stat: { value: '+40%', label: 'enfoque estudiantil' },
      accent: COLORS.families.primary,
      size: 'sm',
      icon: TrendingUp,
    },
  ];

  const neutral: Benefit[] = [
    {
      tag: 'Privacidad',
      headline: 'Tus datos, tuyos.',
      body: 'ByeBut trabaja con tiempo de uso y hábitos, no con mensajes ni pantallas grabadas. Cada modo deja claro qué datos se procesa y dónde.',
      stat: { value: '100%', label: 'privacidad garantizada' },
      accent: COLORS.families.primary,
      size: 'lg',
      icon: Shield,
    },
    {
      tag: 'Automatización',
      headline: 'El sistema trabaja por vos.',
      body: 'Configurá una vez y olvidate. ByeBut detecta patrones, sugiere mejoras y aplica ajustes automáticamente. Tú solo disfrutás los beneficios.',
      stat: { value: '24/7', label: 'monitoreo inteligente' },
      accent: COLORS.luxury,
      size: 'sm',
      icon: Lightbulb,
    },
    {
      tag: 'Impacto Ambiental',
      headline: 'Tu uso se transforma en impacto positivo.',
      body: 'Cada pausa de pantalla se convierte en CO₂ evitado medible. ByeBut genera reportes ESG automáticos y certificados de sostenibilidad auditables.',
      stat: { value: 'CO₂', label: 'impacto medible y certificable' },
      accent: COLORS.luxury,
      size: 'sm',
      icon: TrendingUp,
    },
  ];

  switch (segment) {
    case 'families':
      return families;
    case 'enterprise':
      return enterprise;
    case 'schools':
      return schools;
    case null:
    case undefined:
    default:
      return neutral;
  }
}

export function BenefitsPremium({ segment }: BenefitsPremiumProps) {
  const [visibleItems, setVisibleItems] = useState<Set<number>>(new Set());
  const [hoveredItem, setHoveredItem] = useState<number | null>(null);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const { elementRef: sectionRef, isVisible: sectionVisible } = useScrollEffect({
    threshold: SCROLL_THRESHOLD,
  });

  const benefits = getBenefitsBySegment(segment);

  useEffect(() => {
    const observers = refs.current.map((el, idx) => {
      if (!el) return null;
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            setVisibleItems((prev) => new Set([...prev, idx]));
          }
        },
        { threshold: 0.15 }
      );
      observer.observe(el);
      return observer;
    });
    return () => observers.forEach((o) => o?.disconnect());
  }, []);

  return (
    <section
      ref={sectionRef}
      className="relative overflow-hidden border-t border-[#E5E7EB] bg-gradient-to-b from-[#111820] via-[#18231F] to-[#F7F8F7] py-20 sm:py-24 md:py-32"
    >
      {/* Background effects - más sutiles, menos genérico */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className={`absolute top-0 right-[25%] w-[400px] h-[400px] bg-[#10B981]/4 rounded-full blur-[120px] transition-transform duration-1000 ${sectionVisible ? 'scale-100' : 'scale-75'}`}
        />
        <div
          className={`absolute bottom-0 left-[15%] w-[300px] h-[300px] bg-[#C9A227]/3 rounded-full blur-[100px] transition-transform duration-1000 ${sectionVisible ? 'scale-100' : 'scale-75'}`}
          style={{ transitionDelay: '0.2s' }}
        />
      </div>

      {/* ASIMETRÍA INTENCIONAL: 60/40 split */}
      <div
        className={`relative max-w-7xl mx-auto px-4 sm:px-6 md:px-8 transition-all duration-1000 ${sectionVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
      >
        {/* TYPOGRAPHY-FIRST: Tight tracking, larger headline */}
        <div className="mb-16 max-w-2xl">
          <p className="text-xs font-semibold text-[#10B981] uppercase tracking-widest mb-4">
            Por qué ByeBut
          </p>
          <h2
            className="text-4xl sm:text-5xl md:text-6xl font-bold leading-tight text-white"
            style={{ letterSpacing: '-0.02em' }}
          >
            Una forma más clara de cuidar tu relación con la tecnología.
          </h2>
        </div>

        {/* Grid equilibrado - mejor visual rhythm */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {benefits.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                ref={(el) => {
                  refs.current[idx] = el;
                }}
                className={`
                  group relative rounded-2xl overflow-hidden bg-white border border-[#EAECEB]
                  hover:shadow-xl
                  transition-all duration-500 ease-out
                  ${visibleItems.has(idx) ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}
                  ${hoveredItem === idx ? 'scale-[1.02]' : ''}
                `}
                style={{
                  transitionDelay: `${idx * 150}ms`,
                  borderColor: hoveredItem === idx ? `${item.accent}40` : '#EAECEB',
                  boxShadow: hoveredItem === idx ? `0 20px 25px -5px ${item.accent}19` : 'none',
                }}
                onMouseEnter={() => setHoveredItem(idx)}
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
                  <div
                    className={`mb-4 w-12 h-12 rounded-xl flex items-center justify-center transition-all duration-300 ${hoveredItem === idx ? 'scale-110' : ''}`}
                    style={{ backgroundColor: `${item.accent}15` }}
                  >
                    <Icon
                      className={`w-6 h-6 transition-colors duration-300`}
                      style={{ color: item.accent }}
                    />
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
                  <h3 className="text-lg font-bold text-[#0D1117] mb-3 leading-snug group-hover:text-[${item.accent}] transition-colors duration-300">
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
    </section>
  );
}
