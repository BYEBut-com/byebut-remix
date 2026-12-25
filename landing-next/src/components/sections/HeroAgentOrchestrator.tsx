'use client';

/**
 * HeroAgentOrchestrator — Chronos-UI 3026 (vibrant edition)
 *
 * Hero del ecosistema ByeBut:
 * - Video ambiente generado localmente por SovereignRenderEngine
 *   (rust-media-sidecar :8083 — sin herramientas externas).
 * - Auroras multicolor (emerald/cyan/violet/amber) + grilla espacial GPU-only.
 * - Tarjeta glass "asset soberano" que demuestra generación propia en vivo.
 * - CTAs magnéticos con sheen especular y acceso directo al Omni-Command (⌘K).
 */

import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Command, Globe, Search, Shield, Sparkles, Wand2, Zap } from 'lucide-react';
import { MagneticSurface } from '@/components/interactive/MotionPrimitives';
import { openOmniCommand } from '@/lib/chronos-engine';

export function HeroAgentOrchestrator() {
  return (
    <section
      data-vertical="default"
      className="chronos-aura relative min-h-[92vh] flex items-center justify-center overflow-hidden text-zinc-100 pt-24 pb-16 lg:pt-28 lg:pb-20"
    >
      {/* Media soberana: loop ambiente generado por rust-media-sidecar (local, sin APIs externas) */}
      <video
        className="absolute inset-0 h-full w-full object-cover opacity-40"
        src="/images/brand/hero-ambient-v1.mp4"
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        aria-hidden="true"
      />
      {/* Fondo: auroras vibrantes + grilla espacial */}
      <div className="absolute inset-0 bg-[#09090b]/60" />
      <div className="absolute inset-0 bg-gradient-to-br from-violet-950/40 via-[#090d16]/70 to-emerald-950/30" />
      <div className="chronos-grid-bg chronos-parallax absolute inset-0 opacity-80" />
      {/* Orbes de color: emerald / cyan / violet / amber */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -left-32 h-[480px] w-[480px] rounded-full bg-emerald-500/25 blur-[120px] chronos-float-slow"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/4 -right-40 h-[520px] w-[520px] rounded-full bg-cyan-500/20 blur-[130px] chronos-float-slower"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 left-1/3 h-[460px] w-[460px] rounded-full bg-violet-600/25 blur-[120px] chronos-float-slow"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-10 right-1/4 h-[300px] w-[300px] rounded-full bg-amber-400/15 blur-[110px] chronos-float-slower"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#09090b] via-transparent to-[#09090b]/55" />

      <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-12 lg:gap-8 items-center">
          {/* Columna narrativa */}
          <div className="text-center lg:text-left space-y-7">
            {/* Badge */}
            <div className="chronos-rise chronos-stagger-1 flex flex-wrap items-center justify-center lg:justify-start gap-3">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/5 border border-white/15 backdrop-blur-md">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                <p className="text-xs font-medium text-zinc-200 tracking-wide uppercase">
                  Un motor · tres formas de ganar
                </p>
              </div>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 backdrop-blur-sm">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                </span>
                <p className="text-xs font-medium text-emerald-300 tracking-wide">
                  Motores locales en vivo
                </p>
              </div>
            </div>

            {/* Headline cinética escalonada — degradado multicolor */}
            <h1 className="chronos-rise chronos-stagger-2 font-display text-4xl sm:text-5xl lg:text-6xl xl:text-7xl font-bold tracking-tight leading-[1.06]">
              <span className="bg-gradient-to-r from-zinc-50 via-zinc-200 to-zinc-400 bg-clip-text text-transparent">
                Controlá tu ecosistema digital
              </span>
              <br />
              <span className="bg-gradient-to-r from-emerald-300 via-cyan-300 to-violet-400 bg-clip-text text-transparent">
                y que te ahorre plata
              </span>
            </h1>

            {/* Subtitle */}
            <p className="chronos-rise chronos-stagger-3 text-lg sm:text-xl text-zinc-300 font-normal leading-relaxed max-w-2xl mx-auto lg:mx-0">
              ByeBut Cloud, Agent para Windows, CLI y protocolos abiertos para IAs: soberanía de
              datos, automatización que reduce consumo y verificación real en cada vertical.
            </p>

            {/* CTAs magnéticos + trigger Omni-Command */}
            <div className="chronos-rise chronos-stagger-4 pt-3 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5">
              <MagneticSurface>
                <Link
                  href="/signup"
                  className="chronos-sheen inline-flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-400 via-cyan-400 to-violet-500 text-zinc-950 hover:from-emerald-300 hover:via-cyan-300 hover:to-violet-400 font-semibold px-8 py-4 rounded-xl transition-all duration-200 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 shadow-lg shadow-emerald-500/25"
                >
                  <span>Empezar gratis</span>
                  <ArrowRight className="w-5 h-5" aria-hidden="true" />
                </Link>
              </MagneticSurface>
              <MagneticSurface strength={0.14}>
                <Link
                  href="#pricing"
                  className="inline-flex items-center justify-center gap-2 border border-white/15 bg-white/5 backdrop-blur-md text-zinc-100 hover:bg-white/10 hover:border-white/30 font-medium px-7 py-4 rounded-xl transition-colors duration-150 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                >
                  <span>Ver planes y ahorro</span>
                </Link>
              </MagneticSurface>
              <button
                type="button"
                onClick={() => openOmniCommand()}
                className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-4 text-sm text-zinc-300 backdrop-blur-sm transition-colors hover:border-violet-400/50 hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                aria-label="Abrir explorador instantáneo Chronos"
              >
                <Search className="w-4 h-4 text-violet-300" aria-hidden="true" />
                <span className="hidden md:inline">Explorar</span>
                <kbd className="inline-flex items-center gap-0.5 rounded border border-white/15 bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                  <Command className="w-2.5 h-2.5" aria-hidden="true" />K
                </kbd>
              </button>
            </div>

            {/* Trust indicators */}
            <div className="chronos-rise chronos-stagger-4 pt-6 flex flex-wrap items-center justify-center lg:justify-start gap-6 text-xs text-zinc-400">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                <span>Soberanía de datos</span>
              </div>
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-cyan-400" aria-hidden="true" />
                <span>Ahorro energético medible</span>
              </div>
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-violet-400" aria-hidden="true" />
                <span>IA local + manifiesto abierto /api/chronos/manifest</span>
              </div>
            </div>
          </div>

          {/* Columna visual: asset generado por el propio motor (dogfooding) */}
          <div className="chronos-rise chronos-stagger-3 relative hidden lg:block">
            <div className="relative rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-xl p-3 shadow-2xl shadow-black/50 chronos-float">
              <div className="relative overflow-hidden rounded-xl">
                <Image
                  src="/images/brand/hero-sovereign-v1.png"
                  alt="Visual generado localmente por el motor soberano de ByeBut"
                  width={1024}
                  height={1024}
                  className="h-auto w-full object-cover"
                  priority
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#09090b]/80 via-transparent to-transparent" />
              </div>
              <div className="flex items-center justify-between px-2 pt-3 pb-1">
                <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                  <Wand2 className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  <span>Generado por SovereignRenderEngine</span>
                </div>
                <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                  local · 414ms
                </span>
              </div>
            </div>
            {/* Chips flotantes alrededor de la tarjeta */}
            <div className="absolute -left-6 top-8 rounded-lg border border-cyan-400/30 bg-cyan-950/60 backdrop-blur-md px-3 py-2 text-[11px] font-medium text-cyan-200 shadow-lg chronos-float-slow">
              imagen soberana
            </div>
            <div className="absolute -right-4 bottom-10 rounded-lg border border-violet-400/30 bg-violet-950/60 backdrop-blur-md px-3 py-2 text-[11px] font-medium text-violet-200 shadow-lg chronos-float-slower">
              video ambiente · mp4
            </div>
            <div className="absolute -bottom-5 left-10 rounded-lg border border-emerald-400/30 bg-emerald-950/60 backdrop-blur-md px-3 py-2 text-[11px] font-medium text-emerald-200 shadow-lg chronos-float">
              0 APIs externas
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
