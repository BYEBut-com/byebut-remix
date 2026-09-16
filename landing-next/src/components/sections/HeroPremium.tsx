"use client";

import Link from 'next/link';
import { ArrowRight, Leaf, Download, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useState } from 'react';

// Números estimados del impacto — basados en proyecciones
export function HeroPremium() {
  const [isSpeaking, setIsSpeaking] = useState(false);

  const toggleSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(
      'Cada hora sin pantallas, algo crece. ByeBut convierte el tiempo desconectado de tu familia en bienestar real, menos dióxido de carbono y recompensas concretas.'
    );
    const spanishVoices = window.speechSynthesis
      .getVoices()
      .filter((voice) => voice.lang.toLowerCase().startsWith('es'));
    const preferredVoice = spanishVoices.find((voice) =>
      ['es-UY', 'es-AR', 'es-ES'].includes(voice.lang)
    ) || spanishVoices[0];

    if (preferredVoice) utterance.voice = preferredVoice;
    utterance.lang = preferredVoice?.lang || 'es-UY';
    utterance.rate = 0.96;
    utterance.pitch = 1;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    setIsSpeaking(true);
  };

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  return (
    <section className="relative overflow-hidden bg-[#0D1117] py-12 sm:py-16">
      <div className="pointer-events-none absolute inset-0 opacity-30 [background-image:linear-gradient(rgba(16,185,129,.08)_1px,transparent_1px),linear-gradient(90deg,rgba(16,185,129,.08)_1px,transparent_1px)] [background-size:48px_48px]" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#10B981]/50 to-transparent" aria-hidden="true" />

      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 sm:px-8 lg:grid-cols-[1.05fr_.95fr] lg:gap-16">
        <div>

        {/* Badge */}
        <div className="mb-6 flex justify-start lg:mb-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#238636]/40 bg-[#1A5F1A]/20 px-4 py-1.5">
            <Leaf className="w-3.5 h-3.5 text-[#10B981]" />
            <span className="text-[#10B981] text-xs font-semibold tracking-wide">
              Bienestar digital que convierte la desconexión en hábito
            </span>
          </div>
        </div>

        {/* Headline — directo, sin adornos */}
        <div className="mb-5 max-w-3xl">
          <h1 className="text-4xl font-bold leading-[1.05] tracking-tight text-white sm:text-5xl md:text-6xl">
            Cada hora sin pantallas,{' '}
            <span className="text-[#10B981]">algo crece.</span>
          </h1>
        </div>

        {/* Subtítulo — un párrafo, sin bullets, sin tecnología */}
        <p className="mb-7 max-w-xl text-base leading-relaxed text-white/60 sm:text-lg">
          ByeBut convierte el tiempo desconectado en bienestar medible, hábitos sostenibles y recompensas concretas. Para personas, hogares, escuelas y equipos.
        </p>

        {/* CTA principal único + secundario discreto */}
        <div className="mb-4 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
          <Link
            href="/signup?plan=trial-7"
            className="group w-full sm:w-auto bg-[#1A5F1A] hover:bg-[#238636] text-white px-8 py-4 rounded-xl font-semibold text-base transition-all duration-150 ease-out hover:-translate-y-0.5 active:translate-y-0 shadow-lg shadow-[#1A5F1A]/30 flex items-center justify-center gap-2"
          >
            Empezar gratis 7 días
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-150" />
          </Link>
          <Link
            href="/api/download/agent/windows"
            prefetch={false}
            className="group w-full rounded-xl border border-white/20 px-6 py-4 text-center text-base font-medium text-white transition-all duration-150 hover:border-white/40 sm:w-auto"
          >
            <Download className="w-4 h-4" />
            Descargar para Windows
          </Link>
          <Link href="/contact" className="w-full py-3 text-center text-sm font-medium text-white/55 transition-colors hover:text-white/85 sm:w-auto">
            Hablar con el equipo <ArrowRight className="ml-1 inline h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="mb-7 flex justify-start">
          <button
            type="button"
            onClick={toggleSpeech}
            disabled={typeof window !== 'undefined' && !('speechSynthesis' in window)}
            className="inline-flex items-center justify-center gap-2 rounded-full border border-white/10 px-4 py-2 text-xs font-medium text-white/55 transition-colors hover:border-white/25 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            aria-label={isSpeaking ? 'Detener explicación' : 'Escuchar explicación'}
          >
            {isSpeaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            {isSpeaking ? 'Detener explicación' : 'Escuchar explicación'}
          </button>
        </div>

        <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-white/40">
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 bg-[#10B981] rounded-full inline-block" />
            Sin tarjeta de crédito
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 bg-[#10B981] rounded-full inline-block" />
            Cancela cuando quieras
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 bg-[#10B981] rounded-full inline-block" />
            Privacidad pensada desde el diseño
          </span>
        </div>
        </div>

        <div className="relative hidden min-h-[330px] lg:block" aria-label="Vista del sistema de bienestar ByeBut">
          <div className="absolute inset-0 rounded-[28px] border border-white/10 bg-[#111820]/80 p-5 shadow-2xl shadow-black/20 backdrop-blur-sm">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div><p className="text-xs font-semibold uppercase tracking-[.18em] text-white/40">Vista de ejemplo</p><p className="mt-1 text-sm text-white">Tu día, en equilibrio</p></div>
              <span className="flex items-center gap-2 text-xs text-[#10B981]"><span className="h-2 w-2 animate-pulse rounded-full bg-[#10B981]" />Activo</span>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-[#10B981]/20 bg-[#10B981]/[.06] p-4"><p className="text-xs text-white/45">Tiempo recuperado</p><p className="mt-2 text-2xl font-bold text-white">2h 18m</p><p className="mt-1 text-xs text-[#10B981]">+18% esta semana</p></div>
              <div className="rounded-2xl border border-[#C9A227]/20 bg-[#C9A227]/[.06] p-4"><p className="text-xs text-white/45">Brotes activos</p><p className="mt-2 text-2xl font-bold text-white">128</p><p className="mt-1 text-xs text-[#C9A227]">3 hábitos en marcha</p></div>
            </div>
            <div className="mt-3 rounded-2xl border border-white/10 bg-white/[.03] p-4">
              <div className="mb-4 flex items-center justify-between"><p className="text-xs text-white/45">Ritmo de desconexión</p><span className="text-xs text-white/40">últimos 7 días</span></div>
              <div className="flex h-24 items-end gap-2">{[34, 48, 42, 66, 57, 78, 92].map((height, index) => <span key={index} className="flex-1 rounded-t-md bg-gradient-to-t from-[#1A5F1A] to-[#10B981] opacity-80 transition-all duration-500 hover:opacity-100" style={{ height: `${height}%` }} />)}</div>
            </div>
            <div className="mt-3 flex items-center gap-2 text-xs text-white/45"><span className="h-1.5 w-1.5 rounded-full bg-[#C9A227]" />Cada pequeño hábito suma impacto.</div>
          </div>
        </div>

      </div>
    </section>
  );
}
