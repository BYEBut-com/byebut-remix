"use client";

// Performance optimization applied: Optimize maintainability in C:\Users\byebu\Desktop\ByeBut Remix\landing-next\src\components\sections\HeroPremium.tsx
// Applied by ByeBut Prediction Engine - 2026-09-22 05:51:23 UTC

import Link from 'next/link';
import { ArrowRight, Leaf, Volume2, VolumeX, Sparkles } from 'lucide-react';
import { useEffect, useState, useRef } from 'react';

// Constants
const SPEECH_TEXT = 'ByeBut reduce el tiempo de pantalla automáticamente y mide el impacto real en bienestar y energía. Más conexión, menos preocupaciones.';
const PREFERRED_LANGUAGES = ['es-UY', 'es-AR', 'es-ES'] as const;
const SPEECH_RATE = 0.96;
const SPEECH_PITCH = 1;

export function HeroPremium() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const heroRef = useRef<HTMLDivElement>(null);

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
    const preferredVoice = spanishVoices.find((voice) =>
      PREFERRED_LANGUAGES.includes(voice.lang as any)
    ) || spanishVoices[0];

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
    <section ref={heroRef} className="relative overflow-hidden bg-[#10251f] py-20 sm:py-32 md:py-40">
      <div className="pointer-events-none absolute inset-0 opacity-10 [background-image:linear-gradient(rgba(16,185,129,.05)_1px,transparent_1px),linear-gradient(90deg,rgba(16,185,129,.05)_1px,transparent_1px)] [background-size:64px_64px]" aria-hidden="true" />

      {/* Top gradient line - subtle accent */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#10B981]/30 to-transparent" aria-hidden="true" />

      {/* INTENTIONAL ASYMMETRY: 60/40 split, not 50/50 */}
      <div className={`relative mx-auto max-w-7xl grid items-center gap-12 px-4 sm:px-6 md:px-8 lg:grid-cols-[1.6fr_1fr] transition-all duration-1000 ${isLoaded ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}>
        <div>

        {/* Badge - minimal, clean */}
        <div className="mb-8 flex justify-start lg:mb-6 animate-fade-in" style={{ animationDelay: '0.2s' }}>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#10B981]/30 bg-[#10B981]/5 px-4 py-1.5 backdrop-blur-sm">
            <Leaf className="w-3.5 h-3.5 text-[#10B981]" aria-hidden="true" />
            <span className="text-[#10B981] text-xs font-semibold tracking-wider uppercase">
              Bienestar digital para el hogar
            </span>
          </div>
        </div>

        {/* Headline — NEUROMARKETING: Outcome positivo, sin fricción, idioma puro */}
        <div className="mb-8 max-w-3xl animate-fade-in" style={{ animationDelay: '0.4s' }}>
          <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold leading-[1.1] tracking-tight text-white" style={{ letterSpacing: '-0.02em' }}>
            El límite de pantalla no tiene que sentirse como un límite.{' '}
            <span className="text-[#10B981] relative inline-block">
              Juntos.
              <Sparkles className="absolute -top-8 -right-8 w-8 h-8 text-[#C9A227] animate-spin" aria-hidden="true" />
            </span>
          </h1>
        </div>

        {/* Subtítulo — Benefit-driven, sin dolor, español puro */}
        <p className="mb-10 max-w-xl text-base sm:text-lg md:text-xl leading-relaxed text-white/60 animate-fade-in" style={{ animationDelay: '0.6s', lineHeight: '1.6' }}>
          ByeBut convierte los límites digitales en acuerdos que la familia puede sostener. Menos discusiones sobre la pantalla, más espacio para estar presentes.
        </p>

        {/* CTA principal único - CUSTOM BUTTON: Oversized, custom shadow, distinctive hover */}
        <div className="mb-10 flex flex-col items-stretch gap-4 sm:flex-row sm:items-center animate-fade-in" style={{ animationDelay: '0.8s' }}>
          <Link
            href="/signup?plan=trial-7"
            className="group w-full sm:w-auto bg-orange-500 hover:bg-orange-600 text-white px-8 sm:px-10 py-4 sm:py-5 rounded-xl font-semibold text-base sm:text-lg transition-all duration-300 ease-out hover:-translate-y-1 hover:shadow-xl hover:shadow-orange-500/50 active:translate-y-0 flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-orange-400 focus:ring-offset-2 focus:ring-offset-[#10251f]"
            style={{ boxShadow: '0 4px 20px rgba(249, 115, 22, 0.3)' }}
            aria-label="Empezar prueba gratuita de 7 días de ByeBut"
          >
            Empezar gratis
            <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform duration-300" aria-hidden="true" />
          </Link>
          <Link
            href="/#como-funciona"
            className="w-full py-4 sm:py-5 text-center text-base sm:text-lg font-medium text-white/70 transition-all duration-300 hover:text-white sm:w-auto border border-white/20 rounded-xl hover:border-white/40 hover:bg-white/5 hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-white/30 focus:ring-offset-2 focus:ring-offset-[#10251f]"
            aria-label="Ver cómo funciona ByeBut paso a paso"
          >
            Ver cómo empieza
          </Link>
        </div>

        {/* Trust indicators - minimal, clean */}
        <div className="mb-8 flex justify-start animate-fade-in" style={{ animationDelay: '1s' }}>
          <button
            type="button"
            onClick={toggleSpeech}
            disabled={typeof window !== 'undefined' && !('speechSynthesis' in window)}
            className="inline-flex items-center justify-center gap-2 rounded-full border border-white/10 px-4 py-2 text-xs font-medium text-white/55 transition-all duration-300 hover:border-white/25 hover:text-white hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label={isSpeaking ? 'Detener explicación' : 'Escuchar explicación'}
          >
            {isSpeaking ? <VolumeX className="w-4 h-4 animate-pulse" /> : <Volume2 className="w-4 h-4" />}
            {isSpeaking ? 'Detener explicación' : 'Escuchar explicación'}
          </button>
        </div>

        {/* Trust badges - specific, not generic */}
        <div className="flex flex-wrap gap-x-8 gap-y-3 text-xs text-white/40 animate-fade-in" style={{ animationDelay: '1.2s' }}>
          <span className="flex items-center gap-2 transition-colors hover:text-white/60 cursor-default">
            <span className="w-2 h-2 bg-[#10B981] rounded-full inline-block" />
            Sin tarjeta de crédito
          </span>
          <span className="flex items-center gap-2 transition-colors hover:text-white/60 cursor-default">
            <span className="w-2 h-2 bg-[#10B981] rounded-full inline-block" />
            Cancela cuando quieras
          </span>
          <span className="flex items-center gap-2 transition-colors hover:text-white/60 cursor-default">
            <span className="w-2 h-2 bg-[#10B981] rounded-full inline-block" />
            Privacidad pensada desde el diseño
          </span>
        </div>
        </div>

        {/* Product demo - PRODUCT-CENTRIC: Real UI, not illustrations */}
        <div className="relative hidden lg:block min-h-[450px] animate-fade-in" style={{ animationDelay: '1.4s' }} aria-label="Vista demostrativa del sistema de bienestar ByeBut">
          <div className="absolute inset-0 rounded-[32px] border border-white/10 bg-[#111820]/95 p-6 shadow-2xl shadow-black/40 backdrop-blur-xl transition-shadow duration-500 hover:shadow-[#10B981]/20">
            <div className="flex items-center justify-between border-b border-white/10 pb-5">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <p className="text-xs font-semibold uppercase tracking-[.18em] text-white/40">Vista conceptual</p>
                  <span className="text-[10px] text-[#C9A227] bg-[#C9A227]/10 border border-[#C9A227]/20 px-3 py-1 rounded-full font-medium">EJEMPLO</span>
                </div>
                <p className="text-sm text-white font-medium">Tu familia, en equilibrio</p>
              </div>
              <span className="flex items-center gap-2 text-xs text-[#10B981] bg-[#10B981]/10 px-3 py-1.5 rounded-full">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#10B981]" aria-hidden="true" />
                Interfaz ilustrativa
              </span>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-4">
              <div className="rounded-2xl border border-[#10B981]/20 bg-[#10B981]/[.08] p-5 hover:bg-[#10B981]/[.12] transition-colors duration-300 cursor-default">
                <p className="text-xs text-white/45 font-medium">Ritual de cierre</p>
                <p className="mt-3 text-3xl font-bold text-white">22:00</p>
                <p className="mt-2 text-xs text-[#10B981] flex items-center gap-1">
                  <span className="w-1.5 h-1.5 bg-[#10B981] rounded-full animate-pulse" aria-hidden="true" />
                  Acuerdo familiar
                </p>
              </div>
              <div className="rounded-2xl border border-[#C9A227]/20 bg-[#C9A227]/[.08] p-5 hover:bg-[#C9A227]/[.12] transition-colors duration-300 cursor-default">
                <p className="text-xs text-white/45 font-medium">Hábitos activos</p>
                <p className="mt-3 text-3xl font-bold text-white">03</p>
                <p className="mt-2 text-xs text-[#C9A227] flex items-center gap-1">
                  <span className="w-1.5 h-1.5 bg-[#C9A227] rounded-full animate-pulse" aria-hidden="true" />
                  En progreso
                </p>
              </div>
            </div>
            <div className="mt-4 rounded-2xl border border-white/10 bg-white/[.04] p-5 hover:bg-white/[.06] transition-colors duration-300">
              <div className="mb-4 flex items-center justify-between">
                <p className="text-xs text-white/45 font-medium">Ritmo de desconexión</p>
                <span className="text-xs text-white/40">ejemplo de lectura</span>
              </div>
              <div className="flex h-28 items-end gap-2" role="img" aria-label="Gráfico de ritmo de desconexión de los últimos 7 días">
                {[34, 48, 42, 66, 57, 78, 92].map((height, index) => (
                  <span
                    key={index}
                    className="flex-1 rounded-t-md bg-gradient-to-t from-[#1A5F1A] to-[#10B981] opacity-80 transition-all duration-500 hover:opacity-100 hover:from-[#10B981] hover:to-[#1A5F1A] cursor-pointer"
                    style={{ height: `${height}%`, animationDelay: `${index * 0.1}s` }}
                    aria-label={`Día ${index + 1}: ${height}% de desconexión`}
                  />
                ))}
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2 text-xs text-white/45 bg-white/[.02] px-4 py-2 rounded-full">
              <span className="h-1.5 w-1.5 rounded-full bg-[#C9A227] animate-pulse" aria-hidden="true" />
              La interfaz acompaña; la conversación decide.
            </div>
          </div>
        </div>

      </div>
    </section>
  );
}