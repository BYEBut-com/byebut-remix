'use client';

/**
 * HeroInnovation - Hero Cinematográfico de Alta Conversión y Monetización
 *
 * Enfoque: 100% Deseo, Estatus, Bienestar, Cero Fricción y Máxima Retención.
 * Erradicación total de palabras negativas (pelea, discusión, desgaste, castigo).
 * Solo valor aspiracional, recompensa, serenidad y monetización limpia.
 */

import Link from 'next/link';
import { HeroQuantumCanvas } from './HeroQuantumCanvas';
import { SEGMENT_METADATA, type Segment } from '@/lib/segments';
import { ArrowRight, ShieldCheck, Sparkles, Star, Trophy, Clock } from 'lucide-react';
import { VolumetricCTAButton } from '@/components/ui/VolumetricCTAButton';

type SegmentType = Segment | null;
interface HeroInnovationProps {
  segment?: SegmentType;
  predictorSuggestion?: string;
  predictorBasis?: string | null;
  predictorLoading?: boolean;
  predictorFallback?: boolean;
  /** Override desde el content store (landing_content live). Gana sobre el copy hardcodeado. */
  content?: Record<string, unknown>;
}

const ASPIRATIONAL_COPY: Record<
  string,
  {
    badge: string;
    headline: string;
    subtitle: string;
    cta: string;
    ctaHref: string;
    proofPills: { icon: any; text: string }[];
    cardTitle: string;
    cardTagline: string;
    impactBullets: { title: string; desc: string }[];
  }
> = {
  families: {
    badge: 'La Experiencia Premium para tu Hogar',
    headline: 'TIEMPO DE CALIDAD. HOGARES EN CALMA.',
    subtitle:
      'Descubrí la forma más inteligente y natural de disfrutar la tecnología en familia. Hábitos positivos, noches de descanso profundo y momentos reales compartidos cada día.',
    cta: 'Comenzar Experiencia Premium',
    ctaHref: '/signup?plan=trial-7&segment=families',
    proofPills: [
      { icon: Star, text: 'Rutinas digitales más conscientes' },
      { icon: Trophy, text: 'Hábitos saludables para el hogar' },
      { icon: ShieldCheck, text: 'Privacidad como prioridad' },
    ],
    cardTitle: 'Bienestar en Cada Momento',
    cardTagline: 'Herramientas para el bienestar digital cotidiano',
    impactBullets: [
      {
        title: 'Más tiempo para compartir',
        desc: 'Explora opciones para priorizar cenas, proyectos y pasatiempos.',
      },
      {
        title: 'Armonía y Equilibrio Natural',
        desc: 'Acuerdos fluidos que cuidan la energía de toda la familia.',
      },
      {
        title: 'Privacidad desde el diseño',
        desc: 'Conoce cómo ByeBut aborda la seguridad y el control de datos.',
      },
    ],
  },
  enterprise: {
    badge: 'Productividad Inteligente de Alto Nivel',
    headline: 'EQUIPOS CON MÁS FOCO. BIENESTAR SOSTENIBLE.',
    subtitle:
      'Elevá el rendimiento de tu organización con un estándar de trabajo enfocado y sostenible. Máximo impacto en cada proyecto con colaboradores motivados y enfocados.',
    cta: 'Desbloquear Potencial Corporativo',
    ctaHref: '/contact?type=enterprise',
    proofPills: [
      { icon: Trophy, text: 'Herramientas para el foco' },
      { icon: Sparkles, text: 'Bienestar en el trabajo' },
      { icon: ShieldCheck, text: 'Controles de privacidad' },
    ],
    cardTitle: 'Ventaja Competitiva',
    cardTagline: 'Opciones para equipos y organizaciones',
    impactBullets: [
      {
        title: 'Foco Profundo Continuo',
        desc: 'Proyectos completados con mayor velocidad y máxima precisión.',
      },
      {
        title: 'Bienestar que Multiplica',
        desc: 'Equipos energizados que impulsan el crecimiento del negocio.',
      },
      {
        title: 'Indicadores de Éxito',
        desc: 'Claridad total en el retorno de inversión y satisfacción laboral.',
      },
    ],
  },
  schools: {
    badge: 'Educación Inspiradora del Futuro',
    headline: 'APRENDIZAJE APASIONANTE. AULAS CONECTADAS.',
    subtitle:
      'Inspirá la curiosidad y la participación de tus estudiantes. Entornos donde la concentración florece y cada clase se convierte en una oportunidad de descubrimiento.',
    cta: 'Impulsar tu Institución',
    ctaHref: '/contact?type=schools&plan=schools-pilot',
    proofPills: [
      { icon: Sparkles, text: 'Participación en el aula' },
      { icon: Trophy, text: 'Hábitos digitales saludables' },
      { icon: ShieldCheck, text: 'Entornos con controles' },
    ],
    cardTitle: 'Innovación en el Aula',
    cardTagline: 'Recursos para comunidades educativas',
    impactBullets: [
      {
        title: 'Concentración Inspirada',
        desc: 'Estudiantes enfocados en explorar, crear y aprender.',
      },
      {
        title: 'Facilidad Docente',
        desc: 'Clases dinámicas que potencian el talento de cada educador.',
      },
      {
        title: 'Adopción Inmediata',
        desc: 'Implementación simple y elegante en toda la comunidad educativa.',
      },
    ],
  },
  null: {
    badge: 'La Plataforma de Bienestar Soberano',
    headline: 'TU TIEMPO VALE ORO. DISFRUTALO AL MÁXIMO.',
    subtitle:
      'Elegí una relación positiva y consciente con tus dispositivos. Más energía para tus metas, serenidad diaria y el poder de decidir dónde enfocas tu vida.',
    cta: 'Acceder Ahora sin Costo',
    ctaHref: '/signup',
    proofPills: [
      { icon: Star, text: 'Enfoque y Claridad Mental' },
      { icon: Clock, text: 'Tiempo para tus prioridades' },
      { icon: ShieldCheck, text: 'Privacidad como prioridad' },
    ],
    cardTitle: 'Tu Mejor Versión',
    cardTagline: 'Explora opciones para una vida digital equilibrada',
    impactBullets: [
      {
        title: 'Tiempo para lo que Amás',
        desc: 'Dedicate a tus pasiones con total presencia y satisfacción.',
      },
      {
        title: 'Energía y Enfoque Constante',
        desc: 'Lográ tus objetivos diarios con serenidad y entusiasmo.',
      },
      {
        title: 'Acceso Instantáneo',
        desc: 'Comenzá en un minuto y descubrí los beneficios hoy mismo.',
      },
    ],
  },
};

export function HeroInnovation({
  segment,
  predictorSuggestion,
  predictorBasis,
  predictorLoading,
  predictorFallback,
  content,
}: HeroInnovationProps) {
  const baseCopy =
    segment && !['families', 'enterprise', 'schools'].includes(segment)
      ? {
          ...ASPIRATIONAL_COPY.null,
          badge: `Solución para ${SEGMENT_METADATA[segment].label}`,
          headline: `BIENESTAR DIGITAL PARA ${SEGMENT_METADATA[segment].label.toUpperCase()}.`,
          subtitle:
            'Explora las opciones disponibles y consulta al equipo sobre el alcance para este contexto.',
          cta: 'Consultar esta solución',
          ctaHref: `/contact?type=${segment}`,
          cardTitle: SEGMENT_METADATA[segment].label,
          cardTagline: 'Información y alcance según disponibilidad',
          impactBullets: [
            {
              title: 'Explora las opciones',
              desc: 'Conoce qué herramientas están disponibles para este sector.',
            },
            {
              title: 'Consulta el alcance',
              desc: 'El equipo puede aclarar requisitos y disponibilidad.',
            },
            {
              title: 'Evalúa el encaje',
              desc: 'Revisa si la solución se ajusta a tus necesidades.',
            },
          ],
        }
      : ASPIRATIONAL_COPY[segment ?? 'null'];

  // Content store override: campos live de landing_content ganan sobre el
  // copy hardcodeado. Validación mínima de tipos — un field malformado se
  // ignora y queda el fallback.
  const c = content || {};
  const str = (v: unknown): string | undefined =>
    typeof v === 'string' && v.trim() ? v : undefined;
  const copy = {
    ...baseCopy,
    badge: str(c.badge) ?? baseCopy.badge,
    headline: str(c.headline) ?? baseCopy.headline,
    subtitle: str(c.subtitle) ?? baseCopy.subtitle,
    cta: str(c.cta) ?? baseCopy.cta,
    ctaHref: str(c.ctaHref) ?? str(c.cta_href) ?? baseCopy.ctaHref,
    cardTitle: str(c.cardTitle) ?? str(c.card_title) ?? baseCopy.cardTitle,
    cardTagline: str(c.cardTagline) ?? str(c.card_tagline) ?? baseCopy.cardTagline,
    proofPills: Array.isArray(c.proofPills)
      ? baseCopy.proofPills.map((pill, i) => {
          const override = (c.proofPills as any[])[i];
          return typeof override === 'string' && override.trim()
            ? { ...pill, text: override }
            : pill;
        })
      : baseCopy.proofPills,
    impactBullets:
      Array.isArray(c.impactBullets) && (c.impactBullets as any[]).length > 0
        ? (c.impactBullets as any[])
            .filter((b) => b && typeof b === 'object')
            .map((b, i) => ({
              title: str(b.title) ?? baseCopy.impactBullets[i]?.title ?? '',
              desc: str(b.desc) ?? str(b.description) ?? baseCopy.impactBullets[i]?.desc ?? '',
            }))
            .filter((b) => b.title)
        : baseCopy.impactBullets,
  };

  return (
    <section className="relative min-h-[90vh] flex items-center justify-center overflow-hidden bg-[#070A12] text-white pt-24 pb-16 lg:pt-32 lg:pb-24">
      {/* Background Quantum Particle simulation */}
      <HeroQuantumCanvas segment={segment} />

      {/* Atmospheric Radial Aura */}
      <div
        className="absolute inset-0 pointer-events-none opacity-40 transition-all duration-1000"
        style={{
          background:
            segment === 'enterprise'
              ? 'radial-gradient(ellipse 80% 50% at 50% 20%, rgba(168, 85, 247, 0.25) 0%, transparent 80%)'
              : segment === 'schools'
                ? 'radial-gradient(ellipse 80% 50% at 50% 20%, rgba(59, 130, 246, 0.25) 0%, transparent 80%)'
                : 'radial-gradient(ellipse 80% 50% at 50% 20%, rgba(16, 185, 129, 0.25) 0%, transparent 80%)',
        }}
      />

      <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          {/* Left Column: Aspiración y Monetización */}
          <div className="lg:col-span-7 space-y-8 text-center lg:text-left">
            {/* Pill Badge */}
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.05] border border-white/10 backdrop-blur-xl shadow-lg">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs sm:text-sm font-semibold tracking-wide text-slate-200 uppercase">
                {copy.badge}
              </span>
            </div>

            {/* Main Headline */}
            <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight leading-[1.08] text-white uppercase drop-shadow-2xl">
              {copy.headline}
            </h1>

            {/* Subtitle */}
            <p className="text-lg sm:text-xl text-slate-300 font-light leading-relaxed max-w-2xl mx-auto lg:mx-0">
              {copy.subtitle}
            </p>

            {/* CTA & Trust */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4">
              <VolumetricCTAButton
                href={copy.ctaHref}
                variant={
                  segment === 'enterprise' ? 'purple' : segment === 'schools' ? 'cyan' : 'emerald'
                }
                pulse={true}
                className="!px-8 !py-4 text-base uppercase font-bold tracking-wide shadow-[0_0_30px_rgba(16,185,129,0.3)]"
              >
                <span>{copy.cta}</span>
                <ArrowRight className="w-5 h-5 ml-1" />
              </VolumetricCTAButton>

              <span className="text-xs sm:text-sm text-slate-400 font-medium">
                Elegí la solución adecuada para tu contexto
              </span>
            </div>

            {/* Proof of Value Badges */}
            <div className="pt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-white/10">
              {copy.proofPills.map((pill, i) => {
                const IconComponent = pill.icon;
                return (
                  <div
                    key={i}
                    className="flex items-center gap-2.5 p-3 rounded-xl bg-white/[0.03] border border-white/5 backdrop-blur-md"
                  >
                    <IconComponent className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                    <span className="text-xs font-semibold text-slate-200">{pill.text}</span>
                  </div>
                );
              })}
            </div>

            <div className="min-h-12" aria-live="polite">
              {predictorLoading ? (
                <p className="text-xs text-slate-400">
                  Consultando sugerencias para este contexto…
                </p>
              ) : predictorSuggestion ? (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-300">
                    Sugerencia contextual
                  </p>
                  <p className="mt-1 text-sm text-slate-200">{predictorSuggestion}</p>
                  {predictorFallback && (
                    <p className="mt-1 text-xs text-slate-400">
                      Orientación local por segmento; la sugerencia automática no respondió.
                    </p>
                  )}
                  {!predictorFallback && predictorBasis && (
                    <p className="mt-1 text-xs text-slate-400">
                      {predictorBasis === 'segment_rules_unvalidated'
                        ? 'Regla cualitativa por segmento; aún no validada con datos de uso.'
                        : predictorBasis === 'real_engagement_data'
                          ? 'Basado en eventos reales de navegación de visitantes.'
                          : 'Guía general sin analíticas de visitas o conversiones.'}
                    </p>
                  )}
                </div>
              ) : null}
            </div>
          </div>

          {/* Right Column: Visual Transformation Showcase */}
          <div className="lg:col-span-5">
            <div className="relative p-1 rounded-3xl bg-gradient-to-b from-white/15 via-white/5 to-transparent backdrop-blur-2xl shadow-[0_0_60px_rgba(0,0,0,0.8)] border border-white/10">
              <div className="p-8 sm:p-10 rounded-[22px] bg-[#0A0E1A]/90 space-y-6">
                <div className="border-b border-white/10 pb-5">
                  <div className="text-xs font-mono uppercase tracking-widest text-emerald-400 mb-1">
                    SOLUCIONES PARA EXPLORAR
                  </div>
                  <h3 className="text-2xl font-bold text-white tracking-tight">{copy.cardTitle}</h3>
                  <p className="text-xs text-slate-400">{copy.cardTagline}</p>
                </div>

                <div className="space-y-4">
                  {copy.impactBullets.map((bullet, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-xl bg-white/[0.02] border border-white/5 hover:border-white/15 transition-all duration-300 group"
                    >
                      <div className="text-sm font-bold text-white group-hover:text-emerald-300 transition-colors">
                        {bullet.title}
                      </div>
                      <div className="text-xs text-slate-400 mt-1 leading-relaxed">
                        {bullet.desc}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-2 text-center">
                  <Link
                    href={copy.ctaHref}
                    className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 tracking-wide uppercase inline-flex items-center gap-1.5 transition-colors"
                  >
                    <span>Descubrir todos los beneficios</span>
                    <span>→</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
