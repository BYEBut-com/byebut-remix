'use client';

import React, { useRef } from 'react';
import { motion, useScroll, useTransform, AnimatePresence } from 'motion/react';
import type { Segment } from '@/lib/segments';
import { VolumetricCTAButton } from '@/components/ui/VolumetricCTAButton';

interface CinematicGamingPortalProps {
  segment?: Segment | null;
  onExplore?: () => void;
}

interface PortalConfig {
  id: string;
  badge: string;
  headline: string;
  tagline: string;
  themeColor: string;
  glowColor: string;
  accentHex: string;
  videoTemplate: string;
  specs: { label: string; value: string }[];
}

const PORTAL_REGISTRY: Record<string, PortalConfig> = {
  families: {
    id: 'families',
    badge: 'EXPERIENCIA FAMILIAR DE ÉLITE',
    headline: 'MOMENTOS INOLVIDABLES. HOGARES PLENOS.',
    tagline:
      'Disfrutá la tranquilidad de un hogar en armonía. Hábitos saludables que nacen por inspiración propia, con noches de descanso profundo y tiempo libre de calidad.',
    themeColor: 'from-emerald-500/20 via-teal-900/30 to-transparent',
    glowColor: 'rgba(16, 185, 129, 0.4)',
    accentHex: '#10B981',
    videoTemplate: 'nature',
    specs: [
      { label: 'Tiempo de Calidad', value: '+3.5 Horas/Día' },
      { label: 'Descanso Reparador', value: 'Desde la Noche 1' },
      { label: 'Privacidad Total', value: '100% Protegido' },
    ],
  },
  enterprise: {
    id: 'enterprise',
    badge: 'ESTÁNDAR CORPORATIVO PREMIUM',
    headline: 'RENDIMIENTO SUPERIOR. FOCO IMPARABLE.',
    tagline:
      'Impulsá el crecimiento de tu organización con equipos motivados y enfocados. Más metas alcanzadas con máxima energía, claridad mental y excelencia operacional.',
    themeColor: 'from-purple-500/20 via-indigo-950/30 to-transparent',
    glowColor: 'rgba(168, 85, 247, 0.45)',
    accentHex: '#A855F7',
    videoTemplate: 'cinematic',
    specs: [
      { label: 'Productividad Pura', value: '+42% en Proyectos' },
      { label: 'Retención de Talento', value: 'Liderazgo Positivo' },
      { label: 'Retorno de Inversión', value: 'Inmediato y Medible' },
    ],
  },
  schools: {
    id: 'schools',
    badge: 'EXCELENCIA ACADÉMICA DEL FUTURO',
    headline: 'INSPIRACIÓN CONSTANTE. APRENDIZAJE TOTAL.',
    tagline:
      'Despertá la pasión por aprender en cada estudiante. Aulas dinámicas donde la curiosidad natural y la colaboración son protagonistas todos los días.',
    themeColor: 'from-blue-500/20 via-cyan-950/30 to-transparent',
    glowColor: 'rgba(59, 130, 246, 0.45)',
    accentHex: '#3B82F6',
    videoTemplate: 'cyberpunk',
    specs: [
      { label: 'Participación Activa', value: '+55% en Clases' },
      { label: 'Clima Institucional', value: 'Convivencia Ejemplar' },
      { label: 'Puesta en Marcha', value: 'Inmediata y Sencilla' },
    ],
  },
  web3: {
    id: 'web3',
    badge: 'IMPACTO POSITIVO GLOBAL',
    headline: 'TU BIENESTAR DEJA HUELLA REAL.',
    tagline:
      'Cada hora de presencia consciente genera un impacto ecológico positivo comprobado. Crecimiento personal y contribución real al planeta en una sola experiencia.',
    themeColor: 'from-pink-500/20 via-fuchsia-950/30 to-transparent',
    glowColor: 'rgba(236, 72, 153, 0.45)',
    accentHex: '#EC4899',
    videoTemplate: 'cosmic',
    specs: [
      { label: 'Compromiso Verde', value: '100% Sostenible' },
      { label: 'Reconocimiento', value: 'Certificado de Valor' },
      { label: 'Comunidad Global', value: 'Líderes Conscientes' },
    ],
  },
};

export function CinematicGamingPortal({
  segment = 'families',
  onExplore,
}: CinematicGamingPortalProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const activeKey = (segment as string) || 'families';
  const config = PORTAL_REGISTRY[activeKey] || PORTAL_REGISTRY.families;

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start end', 'end start'],
  });

  const scale = useTransform(scrollYProgress, [0, 0.5, 1], [0.99, 1, 0.99]);
  const opacity = useTransform(scrollYProgress, [0, 0.25, 0.8, 1], [0.85, 1, 1, 0.9]);
  const rotateX = useTransform(scrollYProgress, [0, 0.5, 1], [0.5, 0, -0.5]);

  return (
    <section
      ref={containerRef}
      className="relative min-h-[85vh] py-20 sm:py-28 flex items-center justify-center overflow-hidden bg-[#070A12] select-none"
    >
      <div
        className="absolute inset-0 pointer-events-none transition-all duration-1000 ease-out"
        style={{
          background: `radial-gradient(ellipse 90% 65% at 50% 50%, ${config.glowColor} 0%, rgba(7, 10, 18, 0.8) 60%, #070A12 100%)`,
        }}
      />

      <div
        className="absolute inset-0 opacity-[0.03] pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      <motion.div
        style={{
          scale,
          opacity,
          rotateX,
        }}
        className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8"
      >
        <div className="relative rounded-3xl p-1 sm:p-2 bg-gradient-to-b from-white/20 via-white/5 to-transparent shadow-[0_0_80px_rgba(0,0,0,0.85)] backdrop-blur-2xl overflow-hidden group">
          <div className="relative aspect-[16/9] sm:aspect-[21/9] w-full rounded-[22px] overflow-hidden bg-black">
            <AnimatePresence mode="wait">
              <motion.div
                key={config.id}
                initial={{ opacity: 0, scale: 1.02, filter: 'blur(2px)' }}
                animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                exit={{ opacity: 0, scale: 0.99, filter: 'blur(2px)' }}
                transition={{ duration: 1.2, ease: 'easeOut' }}
                className="absolute inset-0 w-full h-full"
              >
                <video
                  autoPlay
                  loop
                  muted
                  playsInline
                  onLoadedMetadata={(event) => {
                    event.currentTarget.playbackRate = 0.8;
                  }}
                  className="absolute inset-0 w-full h-full object-cover filter contrast-125 brightness-90 saturate-140"
                >
                  <source
                    src={`http://127.0.0.1:8083/api/v1/media/templates/${config.videoTemplate}.mp4`}
                    type="video/mp4"
                  />
                </video>

                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'radial-gradient(circle at center, transparent 35%, rgba(7, 10, 18, 0.5) 70%, #070A12 100%)',
                  }}
                />

                <div
                  className="absolute inset-0 pointer-events-none opacity-15 mix-blend-overlay"
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(0deg, #000, #000 1px, transparent 1px, transparent 3px)',
                  }}
                />
              </motion.div>
            </AnimatePresence>

            <div className="absolute top-4 sm:top-6 inset-x-4 sm:inset-x-8 flex items-center justify-between text-[11px] sm:text-xs font-mono text-white/70 z-20 pointer-events-none">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/60 border border-white/10 backdrop-blur-md">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: config.accentHex }}
                />
                <span className="font-semibold tracking-widest uppercase text-white">
                  {config.badge}
                </span>
              </div>
              <div className="hidden sm:flex items-center gap-2 text-white/60 font-medium">
                <span>EXPERIENCIA EXCLUSIVA</span>
              </div>
            </div>

            <div className="absolute inset-0 flex flex-col justify-end p-6 sm:p-10 lg:p-12 z-20 bg-gradient-to-t from-[#070A12] via-[#070A12]/60 to-transparent">
              <div className="max-w-2xl space-y-3.5">
                <motion.h2
                  key={`h-${config.id}`}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.1 }}
                  className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white uppercase drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)]"
                >
                  {config.headline}
                </motion.h2>

                <motion.p
                  key={`p-${config.id}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: 0.15 }}
                  className="text-sm sm:text-base text-slate-200 font-normal leading-relaxed max-w-xl drop-shadow-md"
                >
                  {config.tagline}
                </motion.p>

                <div className="grid grid-cols-3 gap-3 pt-3 border-t border-white/10">
                  {config.specs.map((spec, i) => (
                    <div key={i} className="space-y-0.5">
                      <div className="text-[10px] sm:text-xs text-slate-400 uppercase tracking-wider">
                        {spec.label}
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-white tracking-wide">
                        {spec.value}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-3 flex items-center gap-4">
                  <VolumetricCTAButton
                    href="/signup"
                    variant={
                      config.id === 'enterprise'
                        ? 'purple'
                        : config.id === 'web3'
                          ? 'cyan'
                          : 'emerald'
                    }
                    pulse={true}
                    className="!px-6 !py-3 text-sm tracking-wide uppercase font-bold"
                  >
                    <span>Comenzar Ahora</span>
                    <span className="text-lg">→</span>
                  </VolumetricCTAButton>

                  <button
                    onClick={onExplore}
                    className="px-5 py-3 rounded-xl font-semibold text-xs sm:text-sm text-white/80 hover:text-white bg-white/[0.05] hover:bg-white/10 border border-white/10 backdrop-blur-md transition-all duration-200"
                  >
                    Conocer Detalles
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
