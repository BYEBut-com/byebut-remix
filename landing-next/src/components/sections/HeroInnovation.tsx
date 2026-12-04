'use client';

/**
 * HeroInnovation - Hero Cinematográfico de Alta Conversión y Monetización
 *
 * Enfoque: 100% Deseo, Estatus, Bienestar, Cero Fricción y Máxima Retención.
 * Erradicación total de palabras negativas (pelea, discusión, desgaste, castigo).
 * Solo valor aspiracional, recompensa, serenidad y monetización limpia.
 */

import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { SEGMENT_METADATA, type Segment } from '@/lib/segments';
import { ArrowRight, ShieldCheck, Sparkles, Star, Trophy, Clock } from 'lucide-react';

type SegmentType = Segment | null;
interface HeroInnovationProps {
  segment?: SegmentType;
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
    proofPills: { icon: LucideIcon; text: string }[];
    cardTitle: string;
    cardTagline: string;
    impactBullets: { title: string; desc: string }[];
  }
> = {
  families: {
    badge: 'La Experiencia Premium para tu Hogar',
    headline: 'Tiempo de calidad. Hogares en calma.',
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
    headline: 'Equipos con más foco. Bienestar sostenible.',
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
    headline: 'Aprendizaje apasionante. Aulas conectadas.',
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
    headline: 'Tu tiempo vale oro. Disfrutalo al máximo.',
    subtitle:
      'Elegí una relación positiva y consciente con tus dispositivos. Más energía para tus metas, serenidad diaria y el poder de decidir dónde enfocas tu vida.',
    cta: 'Acceder',
    ctaHref: '/auth?mode=login',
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

export function HeroInnovation({ segment, content }: HeroInnovationProps) {
  const baseCopy =
    segment && !['families', 'enterprise', 'schools'].includes(segment)
      ? {
          ...ASPIRATIONAL_COPY.null,
          badge: `Solución para ${SEGMENT_METADATA[segment].label}`,
          headline: `Bienestar digital para ${SEGMENT_METADATA[segment].label}.`,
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

  // Visitante sin segmento: hero limpio y centrado, sin card lateral.
  // La card de "soluciones para explorar" solo aparece cuando el usuario
  // ya eligió un contexto (segment) — contenido personalizado, no genérico.
  const hasSegment = !!segment;

  const openAuthModal = (mode: 'login' | 'register') => {
    window.dispatchEvent(new CustomEvent('byebut:open-auth', { detail: { mode } }));
  };

  return (
    <section className="relative min-h-[90vh] flex items-center justify-center overflow-hidden bg-transparent text-zinc-100 pt-24 pb-16 lg:pt-32 lg:pb-24">
      <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          {/* Left Column: Aspiración y Monetización */}
          <div className="lg:col-span-7 space-y-8 text-center lg:text-left">
            {/* Label estilo exists.global: texto plano emerald, sin pill */}
            <p className="text-xs font-medium text-emerald-400 tracking-wide">{copy.badge}</p>

            {/* Main Headline */}
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.08] text-zinc-50">
              {copy.headline}
            </h1>

            {/* Subtitle */}
            <p className="text-lg sm:text-xl text-zinc-400 font-normal leading-relaxed max-w-2xl mx-auto lg:mx-0">
              {copy.subtitle}
            </p>

            {/* CTA & Trust */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4">
              <Link
                href={copy.ctaHref}
                onClick={
                  !hasSegment
                    ? (e) => {
                        e.preventDefault();
                        openAuthModal('login');
                      }
                    : undefined
                }
                className="inline-flex items-center justify-center gap-2 bg-emerald-500 text-zinc-950 hover:bg-emerald-400 active:scale-[0.98] font-semibold px-8 py-4 rounded-lg transition-[background-color,transform] duration-150 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950"
              >
                <span>{copy.cta}</span>
                <ArrowRight className="w-5 h-5" />
              </Link>

              <span className="text-xs sm:text-sm text-zinc-500 font-medium">
                Elegí la solución adecuada para tu contexto
              </span>
            </div>

            {/* Proof of Value — fila de texto con separadores (estilo exists) */}
            <div className="pt-6 flex flex-wrap items-center justify-center lg:justify-start gap-x-4 gap-y-2 text-xs text-zinc-500">
              {copy.proofPills.map((pill, i) => {
                const IconComponent = pill.icon;
                return (
                  <span key={i} className="inline-flex items-center gap-2">
                    {i > 0 && (
                      <span aria-hidden="true" className="text-zinc-700">
                        ·
                      </span>
                    )}
                    <IconComponent className="w-3.5 h-3.5 text-emerald-500" />
                    <span className="font-medium text-zinc-400">{pill.text}</span>
                  </span>
                );
              })}
            </div>
          </div>

          {/* Right Column: preview visual del panel cuando no hay segmento, o tarjeta personalizada */}
          {hasSegment ? (
            <div className="lg:col-span-5">
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 sm:p-8">
                <div className="border-b border-zinc-800 pb-5 mb-5">
                  <p className="text-xs font-medium text-emerald-400 mb-1 tracking-wide">
                    Soluciones para explorar
                  </p>
                  <h3 className="font-display text-xl font-bold text-zinc-50 tracking-tight">
                    {copy.cardTitle}
                  </h3>
                  <p className="text-xs text-zinc-500 mt-1">{copy.cardTagline}</p>
                </div>

                <div className="divide-y divide-zinc-800/80">
                  {copy.impactBullets.map((bullet, idx) => (
                    <div key={idx} className="py-3.5 first:pt-0 last:pb-0">
                      <div className="text-sm font-semibold text-zinc-200">{bullet.title}</div>
                      <div className="text-xs text-zinc-500 mt-1 leading-relaxed">
                        {bullet.desc}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-4 mt-4 border-t border-zinc-800">
                  <Link
                    href={copy.ctaHref}
                    className="text-xs font-medium text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1.5 transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                  >
                    <span>Descubrir todos los beneficios</span>
                    <span>→</span>
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="lg:col-span-5">
              <div
                aria-label="Vista previa ilustrativa del panel ByeBut"
                className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 sm:p-6"
              >
                <div className="flex items-center justify-between border-b border-zinc-800 pb-3 mb-4">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    <span className="text-xs font-semibold text-zinc-200">Panel ByeBut</span>
                  </div>
                  <span className="text-[11px] font-mono text-zinc-500 bg-zinc-800/80 px-2 py-0.5 rounded">
                    Vista ilustrativa
                  </span>
                </div>

                {/* Mini gráfico de barras SVG */}
                <div className="rounded-lg bg-zinc-950/70 border border-zinc-800/80 p-4 mb-4">
                  <div className="flex items-center justify-between text-xs text-zinc-400 mb-3">
                    <span>Uso semanal por dispositivo</span>
                    <span className="text-emerald-400 font-medium">Equilibrado</span>
                  </div>
                  <svg
                    viewBox="0 0 280 72"
                    className="w-full h-16"
                    role="img"
                    aria-label="Gráfico semanal de uso"
                  >
                    {[
                      { x: 12, h: 48, label: 'L' },
                      { x: 50, h: 40, label: 'M' },
                      { x: 88, h: 54, label: 'X' },
                      { x: 126, h: 32, label: 'J' },
                      { x: 164, h: 28, label: 'V' },
                      { x: 202, h: 36, label: 'S' },
                      { x: 240, h: 24, label: 'D' },
                    ].map((bar) => (
                      <g key={bar.label}>
                        <rect
                          x={bar.x}
                          y={56 - bar.h}
                          width="22"
                          height={bar.h}
                          rx="4"
                          fill="#10b981"
                          fillOpacity="0.8"
                        />
                        <text x={bar.x + 11} y="69" textAnchor="middle" fill="#71717a" fontSize="9">
                          {bar.label}
                        </text>
                      </g>
                    ))}
                  </svg>
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="rounded-lg bg-zinc-950/60 border border-zinc-800/70 p-2.5">
                    <div className="text-xs text-zinc-500">Reglas</div>
                    <div className="text-sm font-bold text-zinc-100 mt-0.5">Acordadas</div>
                  </div>
                  <div className="rounded-lg bg-zinc-950/60 border border-zinc-800/70 p-2.5">
                    <div className="text-xs text-zinc-500">Energía</div>
                    <div className="text-sm font-bold text-emerald-400 mt-0.5">Medible</div>
                  </div>
                  <div className="rounded-lg bg-zinc-950/60 border border-zinc-800/70 p-2.5">
                    <div className="text-xs text-zinc-500">Privacidad</div>
                    <div className="text-sm font-bold text-zinc-100 mt-0.5">Local-first</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
