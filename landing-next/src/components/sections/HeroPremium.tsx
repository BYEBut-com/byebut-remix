'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Logo } from '@/components/brand';
import { COLORS, TYPOGRAPHY, SPACING, MOTION, getButtonClasses, getGlowShadow, GLASSMORPHISM, PREMIUM_SHADOWS, getStaggerDelay } from '@/lib/design-system-v2';
import type { LandingMetrics } from '@/hooks/useLandingMetrics';
import { type Segment } from '@/lib/segments';

// Constants
const SPEECH_TEXT =
  'ByeBut reduce el tiempo de pantalla automáticamente y mide el impacto real en bienestar y energía. Más conexión, menos preocupaciones.';
const PREFERRED_LANGUAGES = ['es-UY', 'es-AR', 'es-ES'] as const;
const SPEECH_RATE = 0.96;
const SPEECH_PITCH = 1;

// Type definitions
type SegmentType = Segment | null;
type LandingSegment = Segment;

interface HeroPremiumProps {
  segment?: SegmentType;
  metrics: LandingMetrics | null;
  isRealTime: boolean;
  onSegmentSelect?: (segment: LandingSegment) => void;
}

// Segment-specific copy
const SEGMENT_COPY: Record<LandingSegment | 'null', {
  headline: string;
  subtitle: string;
  cta: string;
  badge: string;
  ctaHref: string;
}> = {
  families: {
    headline: 'Menos peleas por pantallas. Más tiempo juntos.',
    subtitle: 'Define horarios y límites de uso. Revisa cómo cambia la rutina desde un solo lugar.',
    cta: 'Probar gratis 7 días',
    badge: 'Para familias, hecho con cuidado',
    ctaHref: '/signup?plan=trial-7&segment=families',
  },
  enterprise: {
    headline: 'Bienestar corporativo que mejora productividad',
    subtitle:
      'Control de uso + ESG reporting + compliance integrado. Herramienta empresarial para equipos que prosperan sin quemarse.',
    cta: 'Solicitar Demo',
    badge: 'Bienestar + ESG',
    ctaHref: '/contact?type=enterprise',
  },
  schools: {
    headline: 'Aulas seguras, estudiantes enfocados',
    subtitle:
      'Gestiona dispositivos con confianza, mide bienestar estudiantil y reduce consumo energético de la escuela. Control inteligente para educadores.',
    cta: 'Iniciar Piloto Escolar',
    badge: 'Seguridad + Educación',
    ctaHref: '/contact?type=schools&plan=schools-pilot',
  },
  government: {
    headline: 'Gobierno digital con soberanía y seguridad',
    subtitle: 'Cumplimiento, trazabilidad y bienestar digital para instituciones públicas.',
    cta: 'Hablar con ventas',
    badge: 'Compliance + soberanía',
    ctaHref: '/contact?type=government',
  },
  healthcare: {
    headline: 'Salud digital con datos protegidos',
    subtitle: 'Mejora el bienestar del equipo y protege información sensible del sector salud.',
    cta: 'Solicitar demo médica',
    badge: 'Salud + privacidad',
    ctaHref: '/contact?type=healthcare',
  },
  casino: {
    headline: 'Juego responsable con métricas en tiempo real',
    subtitle: 'Monitoreo responsable, cumplimiento y bienestar en experiencias de casino.',
    cta: 'Ver solución casino',
    badge: 'Compliance + bienestar',
    ctaHref: '/contact?type=casino',
  },
  retail: {
    headline: 'Retail más productivo y con mejor experiencia',
    subtitle: 'Optimiza horarios, reduce distracciones y mejora el desempeño del equipo.',
    cta: 'Solicitar demo retail',
    badge: 'Productividad retail',
    ctaHref: '/contact?type=retail',
  },
  office: {
    headline: 'Productividad enfocada para equipos híbridos',
    subtitle: 'Reduce distracciones y sostén el bienestar del equipo en la oficina.',
    cta: 'Ver solución office',
    badge: 'Productividad + foco',
    ctaHref: '/contact?type=office',
  },
  'video-studio': {
    headline: 'Creatividad sin fricción para equipos de producción',
    subtitle: 'Diseñado para equipos creativos que trabajan con foco y bajo presión.',
    cta: 'Hablar con equipo',
    badge: 'Video + productividad',
    ctaHref: '/contact?type=video-studio',
  },
  'tech-startups': {
    headline: 'Startup con mejor enfoque y menos distracciones',
    subtitle: 'Acelera tu equipo con métricas claras, bienestar digital y seguridad.',
    cta: 'Conocer más',
    badge: 'Growth + focus',
    ctaHref: '/contact?type=tech-startups',
  },
  web3: {
    headline: 'Web3 con productividad y control',
    subtitle: 'Gestiona dispositivos, seguridad y engagement para comunidades y equipos.',
    cta: 'Explorar Web3',
    badge: 'Web3 + seguridad',
    ctaHref: '/contact?type=web3',
  },
  esg: {
    headline: 'Impacto ambiental medible y accionable',
    subtitle: 'Calcula, reporta y activa métricas ESG con trazabilidad práctica.',
    cta: 'Ver ESG',
    badge: 'Impacto + trazabilidad',
    ctaHref: '/contact?type=esg',
  },
  null: {
    headline: 'Bienestar digital, en todos los espacios.',
    subtitle:
      'Del hogar y el trabajo a la educación, la salud, el sector público, el comercio y la gestión energética.',
    cta: 'Explorar soluciones',
    badge: 'Una plataforma · ocho soluciones',
    ctaHref: '#ecosistema',
  },
};

export function HeroPremium({ segment, metrics, isRealTime, onSegmentSelect }: HeroPremiumProps) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  // Get copy for current segment
  const segmentKey = segment ?? ('null' as const);
  const copy = SEGMENT_COPY[segmentKey];

  const toggleSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(SPEECH_TEXT);
    const spanishVoices = window.speechSynthesis
      .getVoices()
      .filter((voice) => voice.lang.toLowerCase().startsWith('es'));
    const preferredVoice =
      spanishVoices.find((voice) => PREFERRED_LANGUAGES.includes(voice.lang as any)) ||
      spanishVoices[0];

    if (preferredVoice) utterance.voice = preferredVoice;
    utterance.lang = preferredVoice?.lang || 'es-UY';
    utterance.rate = SPEECH_RATE;
    utterance.pitch = SPEECH_PITCH;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    setIsSpeaking(true);
  };

  useEffect(() => {
    setIsLoaded(true);
    return () => window.speechSynthesis?.cancel();
  }, []);

  return (
    <section
      className="relative overflow-hidden py-20 sm:py-28 lg:py-40"
      style={{
        background: segment === 'enterprise'
          ? 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 25%, #1e293b 50%, #0a0f1f 100%)'
          : segment === 'schools'
            ? 'linear-gradient(135deg, #1e40af 0%, #2563eb 25%, #1e293b 50%, #0f172a 100%)'
            : 'linear-gradient(135deg, #059669 0%, #0d9488 25%, #1e293b 50%, #0f172a 100%)',
      }}
    >
      {/* Subtle grid pattern overlay */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.03]"
        style={{
          backgroundImage: `
            linear-gradient(rgba(255, 255, 255, 0.05) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255, 255, 255, 0.05) 1px, transparent 1px)
          `,
          backgroundSize: '40px 40px',
        }}
        aria-hidden="true"
      />

      {/* Noise texture overlay */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.02]"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)'/%3E%3C/svg%3E")`,
        }}
        aria-hidden="true"
      />

      {/* Accent bar */}
      <div
        className="pointer-events-none absolute left-0 top-0 h-1.5 w-28 sm:w-40"
        style={{
          background: segment === 'enterprise' ? '#fbbf24' : segment === 'schools' ? '#3b82f6' : '#f97316',
        }}
        aria-hidden="true"
      />

      <div
        className={`relative mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 md:grid-cols-[1.05fr_0.95fr] md:gap-8 md:px-8 lg:gap-12 transition-all duration-700 ${isLoaded ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'}`}
      >
        <div>
          {/* Badge — Segment-specific value proposition */}
          <div
            className="mb-8 flex justify-start lg:mb-6 animate-fade-in"
            style={{ animationDelay: '0.2s' }}
          >
            <div
              className="inline-flex items-center gap-2 rounded-full border backdrop-blur-sm px-4 py-1.5"
              style={{ borderColor: `${COLORS.primary}33`, backgroundColor: `${COLORS.primary}0f` }}
            >
              <Logo variant="icon" size={18} theme="default" ariaLabel="" />
              <span
                className="text-xs font-semibold tracking-wider uppercase"
                style={{ color: COLORS.primary }}
              >
                {copy.badge}
              </span>
              {isRealTime && (
                <span
                  className="ml-1 flex h-1.5 w-1.5 rounded-full animate-pulse"
                  style={{ backgroundColor: COLORS.primary }}
                  aria-label="Datos en tiempo real"
                />
              )}
            </div>
          </div>

          {/* Headline — Dynamic based on segment */}
          <div className="mb-8 max-w-3xl animate-fade-in" style={{ animationDelay: '0.4s' }}>
            <h1
              className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white"
              style={{
                letterSpacing: '-0.04em',
                lineHeight: 1.08,
                fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
              }}
            >
              {copy.headline}
            </h1>
          </div>

          {/* Subtitle — Dynamic based on segment */}
          <p
            className="mb-8 max-w-xl text-base sm:text-lg leading-relaxed animate-fade-in"
            style={{
              animationDelay: '0.6s',
              color: 'rgba(255, 255, 255, 0.85)',
              ...TYPOGRAPHY['body-lg'].desktop,
            }}
          >
            {copy.subtitle}
          </p>

          {/* CTA — Dynamic based on segment with premium glow */}
          <div
            className="mb-10 flex flex-col items-stretch animate-fade-in"
            style={{ animationDelay: '0.8s' }}
          >
            <Link
              href={copy.ctaHref}
              className={`group relative w-full sm:w-auto text-white px-8 sm:px-10 py-4 sm:py-5 rounded-xl font-semibold text-base sm:text-lg transition-all duration-300 ease-out hover:-translate-y-1 hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900 overflow-hidden`}
              style={{
                background: segment === 'enterprise'
                  ? 'linear-gradient(135deg, #fbbf24 0%, #b45309 100%)'
                  : segment === 'schools'
                    ? 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)'
                    : 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
                boxShadow: getGlowShadow(segment === 'enterprise' ? '#fbbf24' : segment === 'schools' ? '#3b82f6' : '#f97316', 'medium'),
              }}
              aria-label={copy.cta}
            >
              <span className="relative z-10">{copy.cta}</span>
              {/* Shine effect */}
              <span
                className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-600"
                style={{
                  background: 'linear-gradient(45deg, transparent, rgba(255,255,255,0.1), transparent)',
                }}
              />
            </Link>
            <p className="mt-4 text-center text-sm" style={{ color: 'rgba(255, 255, 255, 0.7)' }}>
              {segment === 'enterprise'
                ? 'Demora estimada: 2 horas'
                : 'Sin tarjeta de crédito • Cancela cuando quieras'}
            </p>
          </div>

          {/* Inline Segment Selector - only when no segment selected */}
          {!segment && onSegmentSelect && (
            <div className="mb-8 animate-fade-in" style={{ animationDelay: '1s' }}>
              <p className="text-sm font-medium mb-3" style={{ color: 'rgba(255, 255, 255, 0.85)' }}>
                ¿Cuál es tu espacio?
              </p>
              <div className="flex flex-wrap gap-3">
                {[
                  { id: 'families' as const, label: 'Familia', color: '#059669' },
                  { id: 'enterprise' as const, label: 'Empresa', color: '#fbbf24' },
                  { id: 'schools' as const, label: 'Escuela', color: '#3b82f6' },
                ].map((seg) => (
                  <button
                    key={seg.id}
                    onClick={() => onSegmentSelect(seg.id)}
                    className="px-4 py-2 rounded-lg border text-sm font-medium transition-all duration-300 hover:scale-105 hover:-translate-y-0.5 backdrop-blur-xl"
                    style={{
                      borderColor: `${seg.color}40`,
                      backgroundColor: `${seg.color}10`,
                      color: seg.color,
                      boxShadow: `0 4px 20px ${seg.color}20`,
                    }}
                  >
                    {seg.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Trust indicators - minimal, clean */}
          <div className="mb-8 flex justify-start animate-fade-in" style={{ animationDelay: '1s' }}>
            <button
              type="button"
              onClick={toggleSpeech}
              disabled={typeof window !== 'undefined' && !('speechSynthesis' in window)}
              className="inline-flex items-center justify-center rounded-full border px-4 py-2 text-xs font-medium transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-40 hover:scale-105 backdrop-blur-xl"
              style={{
                borderColor: 'rgba(255, 255, 255, 0.2)',
                color: 'rgba(255, 255, 255, 0.9)',
                backgroundColor: 'rgba(255, 255, 255, 0.05)',
                boxShadow: isSpeaking ? getGlowShadow(COLORS.primary, 'subtle') : 'none',
              }}
              aria-label={isSpeaking ? 'Detener explicación' : 'Escuchar explicación'}
            >
              {isSpeaking ? 'Detener explicación' : 'Escuchar explicación'}
            </button>
          </div>

          {/* Trust badges - specific, not generic */}
          <div
            className="flex flex-wrap gap-x-5 gap-y-3 text-xs animate-fade-in"
            style={{ animationDelay: '1.2s', color: 'rgba(255, 255, 255, 0.7)' }}
          >
            <span className="flex items-center gap-2 transition-colors cursor-default">
              <span
                className="w-2 h-2 rounded-full inline-block animate-pulse"
                style={{ backgroundColor: segment === 'enterprise' ? '#fbbf24' : segment === 'schools' ? '#3b82f6' : '#059669' }}
              />
              Límites por horario
            </span>
            <span className="flex items-center gap-2 transition-colors cursor-default">
              <span
                className="w-2 h-2 rounded-full inline-block animate-pulse"
                style={{ backgroundColor: segment === 'enterprise' ? '#fbbf24' : segment === 'schools' ? '#3b82f6' : '#059669' }}
              />
              Pausa desde tu cuenta
            </span>
            <span className="flex items-center gap-2 transition-colors cursor-default">
              <span
                className="w-2 h-2 rounded-full inline-block animate-pulse"
                style={{ backgroundColor: segment === 'enterprise' ? '#fbbf24' : segment === 'schools' ? '#3b82f6' : '#059669' }}
              />
              Reportes de uso
            </span>
          </div>
        </div>

        {/* Product demo - PRODUCT-CENTRIC: Real UI, not illustrations */}
        <div
          className="relative hidden min-h-[430px] animate-fade-in md:block"
          style={{ animationDelay: '1.1s', minHeight: '430px' }}
          aria-label="Ejemplo de cómo ByeBut muestra tu progreso y equilibrio digital"
        >
          <div
            className="absolute inset-0 rounded-[32px] border p-6 backdrop-blur-xl transition-all duration-500 hover:scale-[1.01]"
            style={{
              borderColor: 'rgba(255, 255, 255, 0.15)',
              backgroundColor: 'rgba(15, 23, 42, 0.8)',
              boxShadow: segment === 'enterprise'
                ? getGlowShadow('#fbbf24', 'medium')
                : segment === 'schools'
                  ? getGlowShadow('#3b82f6', 'medium')
                  : getGlowShadow('#059669', 'medium'),
            }}
          >
            <div
              className="flex items-center justify-between border-b pb-5"
              style={{ borderColor: `${COLORS.white}1a` }}
            >
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <p
                    className="text-xs font-semibold uppercase tracking-[.18em]"
                    style={{ color: `${COLORS.white}66` }}
                  >
                    Resumen de comunidad
                  </p>
                  {isRealTime ? (
                    <span
                      className="text-[10px] px-3 py-1 rounded-full font-medium"
                      style={{
                        color: COLORS.primary,
                        backgroundColor: `${COLORS.primary}1a`,
                        border: `1px solid ${COLORS.primary}33`,
                      }}
                    >
                      DATOS ACTUALIZADOS
                    </span>
                  ) : (
                    <span
                      className="text-[10px] px-3 py-1 rounded-full font-medium"
                      style={{
                        color: COLORS.luxury,
                        backgroundColor: `${COLORS.luxury}1a`,
                        border: `1px solid ${COLORS.luxury}33`,
                      }}
                    >
                      DATOS NO DISPONIBLES
                    </span>
                  )}
                </div>
                <p className="text-sm text-white font-medium">Comunidad ByeBut — hoy</p>
              </div>
              <span
                className="flex items-center gap-2 text-xs px-3 py-1.5 rounded-full"
                style={{
                  color: COLORS.primary,
                  backgroundColor: `${COLORS.primary}1a`,
                }}
              >
                <span
                  className="h-2 w-2 animate-pulse rounded-full"
                  style={{ backgroundColor: COLORS.primary }}
                  aria-hidden="true"
                />
                ByeBut
              </span>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-4">
              {/* CO₂ card — real data */}
              <div
                className="rounded-2xl border p-5 cursor-default"
                style={{
                  borderColor: `${COLORS.primary}33`,
                  backgroundColor: `${COLORS.primary}14`,
                }}
              >
                <div className="flex items-center gap-1.5 mb-1">
                  <p className="text-xs font-medium" style={{ color: `${COLORS.white}73` }}>
                    CO₂ registrado
                  </p>
                </div>
                <p className="mt-2 text-2xl font-bold text-white tabular-nums">
                  {metrics && metrics.co2_kg > 0 ? `${metrics.co2_kg.toFixed(1)} kg` : '—'}
                </p>
                <p
                  className="mt-1 text-xs flex items-center gap-1"
                  style={{ color: COLORS.primary }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full animate-pulse"
                    style={{ backgroundColor: COLORS.primary }}
                    aria-hidden="true"
                  />
                  Este mes
                </p>
              </div>
              {/* Families card — real data */}
              <div
                className="rounded-2xl border p-5 cursor-default"
                style={{
                  borderColor: `${COLORS.luxury}33`,
                  backgroundColor: `${COLORS.luxury}14`,
                }}
              >
                <p className="text-xs font-medium" style={{ color: `${COLORS.white}73` }}>
                  Familias registradas
                </p>
                <p className="mt-3 text-2xl font-bold text-white tabular-nums">
                  {metrics ? metrics.families.toLocaleString('es') : '—'}
                </p>
                <p
                  className="mt-1 text-xs flex items-center gap-1"
                  style={{ color: COLORS.luxury }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full animate-pulse"
                    style={{ backgroundColor: COLORS.luxury }}
                    aria-hidden="true"
                  />
                  Conectadas
                </p>
              </div>
            </div>
            <div
              className="mt-4 rounded-2xl border p-5"
              style={{
                borderColor: `${COLORS.white}1a`,
                backgroundColor: `${COLORS.white}0a`,
              }}
            >
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium" style={{ color: `${COLORS.white}73` }}>
                    Horas de desconexión estimadas
                  </p>
                  <p className="mt-1 text-xs" style={{ color: `${COLORS.white}55` }}>
                    Estimación basada en dispositivos registrados
                  </p>
                </div>
                <p className="text-2xl font-bold text-white tabular-nums">
                  {metrics ? `${metrics.hours_off.toLocaleString('es')} h` : '—'}
                </p>
              </div>
            </div>
            <div
              className="mt-4 flex items-center gap-2 text-xs px-4 py-2 rounded-full"
              style={{
                color: `${COLORS.white}73`,
                backgroundColor: `${COLORS.white}05`,
              }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full animate-pulse"
                style={{ backgroundColor: COLORS.luxury }}
                aria-hidden="true"
              />
              La interfaz acompaña; la conversación decide.
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
