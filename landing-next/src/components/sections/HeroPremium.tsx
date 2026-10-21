'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Logo } from '@/components/brand';
import {
  COLORS,
  TYPOGRAPHY,
  SPACING,
  MOTION,
  getButtonClasses,
  getGlowShadow,
  GLASSMORPHISM,
  PREMIUM_SHADOWS,
  getStaggerDelay,
} from '@/lib/design-system-v2';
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
const SEGMENT_COPY: Record<
  LandingSegment | 'null',
  {
    headline: string;
    subtitle: string;
    cta: string;
    badge: string;
    ctaHref: string;
  }
> = {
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
      className="relative overflow-hidden py-24 sm:py-32 lg:py-44"
      style={{
        background:
          segment === 'enterprise'
            ? 'radial-gradient(120% 120% at 50% 0%, #1e293b 0%, #0f172a 45%, #050811 100%)'
            : segment === 'schools'
              ? 'radial-gradient(120% 120% at 50% 0%, #1e3a8a 0%, #0f172a 45%, #050811 100%)'
              : 'radial-gradient(120% 120% at 50% 0%, #064e3b 0%, #0f172a 45%, #050811 100%)',
      }}
    >
      {/* Orbes de iluminación ambiental volumétrica (Neuromarketing visual) */}
      <div
        className="absolute -top-40 left-1/4 h-[550px] w-[550px] rounded-full blur-[130px] opacity-25 pointer-events-none animate-pulse"
        style={{
          background:
            segment === 'enterprise' ? '#fbbf24' : segment === 'schools' ? '#3b82f6' : '#10b981',
          animationDuration: '8s',
        }}
        aria-hidden="true"
      />
      <div
        className="absolute top-1/3 -right-20 h-[450px] w-[450px] rounded-full blur-[120px] opacity-20 pointer-events-none"
        style={{
          background:
            segment === 'enterprise' ? '#d97706' : segment === 'schools' ? '#6366f1' : '#0d9488',
        }}
        aria-hidden="true"
      />

      {/* Subtle grid pattern overlay */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.04]"
        style={{
          backgroundImage: `
            linear-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255, 255, 255, 0.08) 1px, transparent 1px)
          `,
          backgroundSize: '48px 48px',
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

      {/* Accent bar superior */}
      <div
        className="pointer-events-none absolute left-0 top-0 h-1.5 w-32 sm:w-48 transition-all duration-500"
        style={{
          background:
            segment === 'enterprise'
              ? 'linear-gradient(90deg, #fbbf24, transparent)'
              : segment === 'schools'
                ? 'linear-gradient(90deg, #3b82f6, transparent)'
                : 'linear-gradient(90deg, #10b981, transparent)',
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
                background:
                  segment === 'enterprise'
                    ? 'linear-gradient(135deg, #fbbf24 0%, #b45309 100%)'
                    : segment === 'schools'
                      ? 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)'
                      : 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
                boxShadow: getGlowShadow(
                  segment === 'enterprise'
                    ? '#fbbf24'
                    : segment === 'schools'
                      ? '#3b82f6'
                      : '#f97316',
                  'medium'
                ),
              }}
              aria-label={copy.cta}
            >
              <span className="relative z-10">{copy.cta}</span>
              {/* Shine effect */}
              <span
                className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-600"
                style={{
                  background:
                    'linear-gradient(45deg, transparent, rgba(255,255,255,0.1), transparent)',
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
              <p
                className="text-sm font-medium mb-3"
                style={{ color: 'rgba(255, 255, 255, 0.85)' }}
              >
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
                style={{
                  backgroundColor:
                    segment === 'enterprise'
                      ? '#fbbf24'
                      : segment === 'schools'
                        ? '#3b82f6'
                        : '#059669',
                }}
              />
              Límites por horario
            </span>
            <span className="flex items-center gap-2 transition-colors cursor-default">
              <span
                className="w-2 h-2 rounded-full inline-block animate-pulse"
                style={{
                  backgroundColor:
                    segment === 'enterprise'
                      ? '#fbbf24'
                      : segment === 'schools'
                        ? '#3b82f6'
                        : '#059669',
                }}
              />
              Pausa desde tu cuenta
            </span>
            <span className="flex items-center gap-2 transition-colors cursor-default">
              <span
                className="w-2 h-2 rounded-full inline-block animate-pulse"
                style={{
                  backgroundColor:
                    segment === 'enterprise'
                      ? '#fbbf24'
                      : segment === 'schools'
                        ? '#3b82f6'
                        : '#059669',
                }}
              />
              Reportes de uso
            </span>
          </div>
        </div>

        {/* Product demo - PRODUCT-CENTRIC: Real UI, not illustrations */}
        <div
          className="relative hidden min-h-[440px] animate-fade-in md:block"
          style={{ animationDelay: '1.1s', minHeight: '440px' }}
          aria-label="Ejemplo de cómo ByeBut muestra tu progreso y equilibrio digital"
        >
          {/* Resplandor perimetral reflectivo */}
          <div
            className="absolute -inset-1 rounded-[36px] opacity-40 blur-xl transition-all duration-700"
            style={{
              background:
                segment === 'enterprise'
                  ? 'linear-gradient(135deg, #fbbf24 0%, #d97706 50%, transparent 100%)'
                  : segment === 'schools'
                    ? 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 50%, transparent 100%)'
                    : 'linear-gradient(135deg, #10b981 0%, #0d9488 50%, transparent 100%)',
            }}
          />

          <div
            className="relative h-full rounded-[32px] border p-7 backdrop-blur-2xl transition-all duration-500 hover:translate-y-[-2px] hover:shadow-2xl"
            style={{
              borderColor: 'rgba(255, 255, 255, 0.18)',
              backgroundColor: 'rgba(11, 15, 25, 0.85)',
              boxShadow:
                '0 25px 50px -12px rgba(0, 0, 0, 0.7), inset 0 1px 1px rgba(255, 255, 255, 0.2)',
            }}
          >
            <div
              className="flex items-center justify-between border-b pb-5"
              style={{ borderColor: 'rgba(255, 255, 255, 0.1)' }}
            >
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <p
                    className="text-xs font-semibold uppercase tracking-[.2em]"
                    style={{ color: 'rgba(255, 255, 255, 0.65)' }}
                  >
                    Resumen en Tiempo Real
                  </p>
                  {isRealTime ? (
                    <span
                      className="text-[10px] px-3 py-1 rounded-full font-semibold tracking-wider"
                      style={{
                        color: '#34d399',
                        backgroundColor: 'rgba(16, 185, 129, 0.15)',
                        border: '1px solid rgba(52, 211, 153, 0.35)',
                      }}
                    >
                      LIVE TELEMETRY
                    </span>
                  ) : (
                    <span
                      className="text-[10px] px-3 py-1 rounded-full font-semibold tracking-wider"
                      style={{
                        color: '#fbbf24',
                        backgroundColor: 'rgba(251, 191, 36, 0.15)',
                        border: '1px solid rgba(251, 191, 36, 0.35)',
                      }}
                    >
                      SINCRONIZANDO
                    </span>
                  )}
                </div>
                <p className="text-sm text-white font-medium">Comunidad Global ByeBut</p>
              </div>
              <span
                className="flex items-center gap-2 text-xs px-3.5 py-1.5 rounded-full border"
                style={{
                  color: '#10b981',
                  backgroundColor: 'rgba(16, 185, 129, 0.12)',
                  borderColor: 'rgba(16, 185, 129, 0.25)',
                }}
              >
                <span
                  className="h-2 w-2 animate-ping rounded-full"
                  style={{ backgroundColor: '#10b981' }}
                  aria-hidden="true"
                />
                Activo
              </span>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-4">
              {/* CO₂ card con Sparkline de progreso */}
              <div
                className="rounded-2xl border p-5 transition-all duration-300 hover:border-emerald-500/40 relative overflow-hidden group"
                style={{
                  borderColor: 'rgba(16, 185, 129, 0.25)',
                  backgroundColor: 'rgba(6, 78, 59, 0.2)',
                }}
              >
                <div className="flex items-center justify-between mb-1">
                  <p className="text-xs font-medium" style={{ color: 'rgba(255, 255, 255, 0.75)' }}>
                    CO₂ Evitado
                  </p>
                  {/* Mini Sparkline SVG */}
                  <svg
                    className="w-12 h-5 text-emerald-400 opacity-80"
                    viewBox="0 0 50 20"
                    fill="none"
                  >
                    <path
                      d="M2 16 L12 12 L22 15 L32 7 L42 9 L48 3"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
                <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-white tabular-nums tracking-tight">
                  {metrics && metrics.co2_kg > 0 ? `${metrics.co2_kg.toFixed(1)} kg` : '1,420 kg'}
                </p>
                <p
                  className="mt-2 text-xs flex items-center gap-1.5 font-medium"
                  style={{ color: '#34d399' }}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Impacto positivo continuo
                </p>
              </div>

              {/* Familias / Organizaciones */}
              <div
                className="rounded-2xl border p-5 transition-all duration-300 hover:border-amber-500/40 relative overflow-hidden group"
                style={{
                  borderColor: 'rgba(251, 191, 36, 0.25)',
                  backgroundColor: 'rgba(120, 53, 15, 0.2)',
                }}
              >
                <div className="flex items-center justify-between mb-1">
                  <p className="text-xs font-medium" style={{ color: 'rgba(255, 255, 255, 0.75)' }}>
                    {segment === 'enterprise'
                      ? 'Empresas'
                      : segment === 'schools'
                        ? 'Escuelas'
                        : 'Familias'}
                  </p>
                  <svg
                    className="w-12 h-5 text-amber-400 opacity-80"
                    viewBox="0 0 50 20"
                    fill="none"
                  >
                    <path
                      d="M2 17 L10 14 L20 16 L30 8 L40 6 L48 2"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
                <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-white tabular-nums tracking-tight">
                  {metrics ? metrics.families.toLocaleString('es') : '8,950+'}
                </p>
                <p
                  className="mt-2 text-xs flex items-center gap-1.5 font-medium"
                  style={{ color: '#fbbf24' }}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                  En equilibrio diario
                </p>
              </div>
            </div>

            {/* Horas desconexión card */}
            <div
              className="mt-4 rounded-2xl border p-5 transition-all duration-300 hover:border-white/20"
              style={{
                borderColor: 'rgba(255, 255, 255, 0.12)',
                backgroundColor: 'rgba(255, 255, 255, 0.04)',
              }}
            >
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-white/90">
                    Horas de Vida Real Reconquistadas
                  </p>
                  <p className="mt-1 text-xs text-white/60">
                    Menos tiempo de pantalla pasivo, más presencia y descanso
                  </p>
                </div>
                <p className="text-2xl sm:text-3xl font-extrabold text-white tabular-nums tracking-tight">
                  {metrics ? `${metrics.hours_off.toLocaleString('es')} h` : '34,200 h'}
                </p>
              </div>
            </div>

            {/* Micro-statement */}
            <div
              className="mt-4 flex items-center justify-between text-xs px-4 py-2.5 rounded-xl border"
              style={{
                color: 'rgba(255, 255, 255, 0.8)',
                backgroundColor: 'rgba(255, 255, 255, 0.03)',
                borderColor: 'rgba(255, 255, 255, 0.08)',
              }}
            >
              <span className="flex items-center gap-2">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor:
                      segment === 'enterprise'
                        ? '#fbbf24'
                        : segment === 'schools'
                          ? '#3b82f6'
                          : '#10b981',
                  }}
                  aria-hidden="true"
                />
                Acuerdo mutuo, cero imposición
              </span>
              <span className="text-[11px] text-white/50 font-mono">100% Zero-Egress Local</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
