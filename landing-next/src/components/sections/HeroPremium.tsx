'use client';

import Link from 'next/link';
import { ArrowRight, Volume2, VolumeX, Leaf } from 'lucide-react';
import { useEffect, useState, useRef } from 'react';
import Logo from '@/components/brand';
import { COLORS, TYPOGRAPHY, SPACING, MOTION, getButtonClasses } from '@/lib/design-system-v2';
import { useLandingMetrics } from '@/hooks/useLandingMetrics';

// Constants
const SPEECH_TEXT =
  'ByeBut reduce el tiempo de pantalla automáticamente y mide el impacto real en bienestar y energía. Más conexión, menos preocupaciones.';
const PREFERRED_LANGUAGES = ['es-UY', 'es-AR', 'es-ES'] as const;
const SPEECH_RATE = 0.96;
const SPEECH_PITCH = 1;

// Type definitions
type SegmentType = 'families' | 'enterprise' | 'schools' | null;

interface HeroPremiumProps {
  segment?: SegmentType;
}

// Segment-specific copy
const SEGMENT_COPY = {
  families: {
    headline: 'Cuida el bienestar digital de tu familia',
    subtitle:
      'Protege a tus hijos del exceso de pantalla con controles automáticos y reportes de bienestar. Tu privacidad, garantizada.',
    cta: 'Proteger a mi familia',
    badge: 'Privacidad + Bienestar',
    ctaHref: '/signup?plan=trial-7&segment=families',
  },
  enterprise: {
    headline: 'Bienestar corporativo que mejora productividad',
    subtitle:
      'Control de uso + ESG reporting + compliance integrado. Herramienta empresarial para equipos que prospseran sin quemarse.',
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
  null: {
    headline: 'Equilibrio digital donde sea que estés.',
    subtitle:
      'Soluciones adaptadas a tu contexto, beneficios que se multiplican con cada uso. ByeBut facilita el equilibrio digital que el planeta exige.',
    cta: 'Probar ByeBut gratis 7 días',
    badge: 'Bienestar Digital + Impacto ESG',
    ctaHref: '/signup?plan=trial-7',
  },
} as const;

export function HeroPremium({ segment }: HeroPremiumProps) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const heroRef = useRef<HTMLDivElement>(null);

  // Get copy for current segment
  const segmentKey = segment ?? ('null' as const);
  const copy = SEGMENT_COPY[segmentKey];

  // Live metrics from Rust Sidecar
  const { metrics, isRealTime } = useLandingMetrics();

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
        }
      },
      { threshold: 0.1 }
    );

    if (heroRef.current) {
      observer.observe(heroRef.current);
    }

    return () => observer.disconnect();
  }, []);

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
      ref={heroRef}
      className="relative overflow-hidden py-16 sm:py-24 lg:py-32"
      style={{
        background: COLORS.dark,
        padding:
          'var(--spacing-hero-mobile, 4rem) var(--spacing-hero-tablet, 6rem) var(--spacing-hero-desktop, 8rem)',
      }}
    >
      {/* Mesh gradients oscuros para profundidad en dark mode */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {/* Primary glow - esquina superior izquierda */}
        <div
          className="absolute top-0 left-0 w-[600px] h-[600px] rounded-full blur-[120px] opacity-20"
          style={{
            background: `radial-gradient(circle, ${COLORS.primary}40 0%, transparent 70%)`,
            transform: isVisible ? 'scale(1)' : 'scale(0.8)',
            transition: 'transform 1s ease-out',
          }}
        />
        {/* Secondary glow - esquina inferior derecha */}
        <div
          className="absolute bottom-0 right-0 w-[500px] h-[500px] rounded-full blur-[100px] opacity-15"
          style={{
            background: `radial-gradient(circle, ${COLORS.accent}30 0%, transparent 70%)`,
            transform: isVisible ? 'scale(1)' : 'scale(0.8)',
            transition: 'transform 1s ease-out 0.2s',
          }}
        />
        {/* Luxury accent glow - centro derecho */}
        <div
          className="absolute top-1/2 right-[10%] w-[400px] h-[400px] rounded-full blur-[80px] opacity-10"
          style={{
            background: `radial-gradient(circle, ${COLORS.luxury}25 0%, transparent 70%)`,
            transform: isVisible ? 'scale(1)' : 'scale(0.8)',
            transition: 'transform 1s ease-out 0.4s',
          }}
        />
      </div>

      {/* Grid pattern sutil */}
      <div
        className="pointer-events-none absolute inset-0 opacity-5 [background-image:linear-gradient(rgba(16,185,129,.05)_1px,transparent_1px),linear-gradient(90deg,rgba(16,185,129,.05)_1px,transparent_1px)] [background-size:64px_64px]"
        aria-hidden="true"
      />

      {/* Top gradient line - subtle accent */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent"
        style={{
          background: `linear-gradient(to right, transparent, ${COLORS.primary}33, transparent)`,
        }}
        aria-hidden="true"
      />

      {/* INTENTIONAL ASYMMETRY: 60/40 split, not 50/50 */}
      <div
        className={`relative mx-auto max-w-7xl grid items-center gap-12 px-4 sm:px-6 md:px-8 lg:grid-cols-[1.6fr_1fr] transition-all duration-1000 ${isLoaded ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}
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
              className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight text-white"
              style={{
                letterSpacing: '-0.02em',
                lineHeight: 1.2,
                fontSize: TYPOGRAPHY.h1.desktop.fontSize,
              }}
            >
              {copy.headline}
              {!segment && (
                <>
                  {' '}
                  <span className="relative inline-block" style={{ color: COLORS.primary }}>
                    en equilibrio.
                    <span
                      className="absolute -top-3 -right-5 h-2 w-2 rounded-full"
                      style={{ backgroundColor: COLORS.luxury }}
                      aria-hidden="true"
                    />
                  </span>
                </>
              )}
            </h1>
          </div>

          {/* Subtitle — Dynamic based on segment */}
          <p
            className="mb-10 max-w-xl text-base sm:text-lg md:text-xl leading-relaxed animate-fade-in"
            style={{
              animationDelay: '0.6s',
              color: COLORS.textSecondary,
              ...TYPOGRAPHY['body-lg'].desktop,
            }}
          >
            {copy.subtitle}
          </p>

          {/* CTA — Dynamic based on segment */}
          <div
            className="mb-10 flex flex-col items-stretch animate-fade-in"
            style={{ animationDelay: '0.8s' }}
          >
            <Link
              href={copy.ctaHref}
              className={`group w-full sm:w-auto text-white px-8 sm:px-10 py-4 sm:py-5 rounded-xl font-semibold text-base sm:text-lg transition-all duration-300 ease-out hover:-translate-y-1 active:translate-y-0 flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-gray-900`}
              style={{
                backgroundColor: '#EA580C',
                boxShadow: `0 4px 20px rgba(234, 88, 12, 0.4)`,
                outlineColor: '#EA580C',
              }}
              aria-label={copy.cta}
            >
              {copy.cta}
              <ArrowRight
                className="w-5 h-5 group-hover:translate-x-1 transition-transform duration-300"
                aria-hidden="true"
              />
            </Link>
            <p className="mt-4 text-center text-sm" style={{ color: `${COLORS.white}66` }}>
              {segment === 'enterprise'
                ? 'Demora estimada: 2 horas'
                : 'Sin tarjeta de crédito • Cancela cuando quieras'}
            </p>
          </div>

          {/* Trust indicators - minimal, clean */}
          <div className="mb-8 flex justify-start animate-fade-in" style={{ animationDelay: '1s' }}>
            <button
              type="button"
              onClick={toggleSpeech}
              disabled={typeof window !== 'undefined' && !('speechSynthesis' in window)}
              className="inline-flex items-center justify-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-40"
              style={{
                borderColor: `${COLORS.white}1a`,
                color: `${COLORS.white}8c`,
              }}
              aria-label={isSpeaking ? 'Detener explicación' : 'Escuchar explicación'}
            >
              {isSpeaking ? (
                <VolumeX className="w-4 h-4 animate-pulse" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
              {isSpeaking ? 'Detener explicación' : 'Escuchar explicación'}
            </button>
          </div>

          {/* Trust badges - specific, not generic */}
          <div
            className="flex flex-wrap gap-x-8 gap-y-3 text-xs animate-fade-in"
            style={{ animationDelay: '1.2s', color: `${COLORS.white}66` }}
          >
            <span className="flex items-center gap-2 transition-colors cursor-default">
              <span
                className="w-2 h-2 rounded-full inline-block"
                style={{ backgroundColor: COLORS.primary }}
              />
              Resultados desde la primera semana
            </span>
            <span className="flex items-center gap-2 transition-colors cursor-default">
              <span
                className="w-2 h-2 rounded-full inline-block"
                style={{ backgroundColor: COLORS.primary }}
              />
              Funciona donde sea que estés
            </span>
            <span className="flex items-center gap-2 transition-colors cursor-default">
              <span
                className="w-2 h-2 rounded-full inline-block"
                style={{ backgroundColor: COLORS.primary }}
              />
              Tu privacidad, protegida
            </span>
          </div>
        </div>

        {/* Product demo - PRODUCT-CENTRIC: Real UI, not illustrations */}
        <div
          className="relative hidden lg:block min-h-[450px] animate-fade-in"
          style={{ animationDelay: '1.4s', minHeight: '450px' }}
          aria-label="Ejemplo de cómo ByeBut muestra tu progreso y equilibrio digital"
        >
          <div
            className="absolute inset-0 rounded-[32px] border p-6 shadow-2xl shadow-black/40 backdrop-blur-xl transition-shadow duration-500"
            style={{
              borderColor: `${COLORS.white}1a`,
              backgroundColor: `${COLORS.dark}f2`,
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
                    Impacto en vivo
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
                      RUST CONECTADO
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
                      SIN CONEXIÓN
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
                Rust Sidecar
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
                  <Leaf
                    className="w-3.5 h-3.5"
                    style={{ color: COLORS.primary }}
                    aria-hidden="true"
                  />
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
