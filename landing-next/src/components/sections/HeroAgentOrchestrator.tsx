'use client';

/**
 * HeroAgentOrchestrator — Envato-style capability grid
 *
 * Hero del ecosistema ByeBut inspirado en Envato Elements:
 * - Columna izquierda: métricas volumétricas de capacidades (sidecars, modelos, agents, dashboards)
 * - Columna derecha: lista de tools/capacidades (media, LLM routing, swarm, prediction, security, CO2, rules)
 * - Search bar prominent para búsqueda de capacidades
 * - Sin nombrada de verticales marketing-style (familias, escuelas, empresas) — solo capacidades técnicas
 * - Fondo: video ambiente generado localmente + auroras vibrantes (emerald/cyan/violet/amber)
 */

import Link from 'next/link';
import { ArrowRight, Command, Search, Shield, Sparkles, Wand2, Zap } from 'lucide-react';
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
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1fr] gap-10 lg:gap-16 items-start">
          {/* Columna izquierda: métricas de capacidades (estilo Envato) */}
          <div className="space-y-8">
            {/* Headline corto */}
            <h1 className="chronos-rise font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.08]">
              <span className="bg-gradient-to-r from-zinc-50 via-zinc-200 to-zinc-400 bg-clip-text text-transparent">
                Tu toolkit digital
              </span>
              <br />
              <span className="bg-gradient-to-r from-emerald-300 via-cyan-300 to-violet-400 bg-clip-text text-transparent">
                soberano y autónomo
              </span>
            </h1>

            {/* Grid de métricas volumétricas */}
            <div className="chronos-rise chronos-stagger-2 grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div className="rounded-lg border border-white/10 bg-white/[0.03] backdrop-blur-sm p-4 hover:bg-white/[0.06] transition-colors">
                <p className="text-2xl font-bold text-zinc-100">11</p>
                <p className="text-xs text-zinc-400 mt-1">Sidecars activos</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/[0.03] backdrop-blur-sm p-4 hover:bg-white/[0.06] transition-colors">
                <p className="text-2xl font-bold text-zinc-100">24</p>
                <p className="text-xs text-zinc-400 mt-1">Modelos LLM</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/[0.03] backdrop-blur-sm p-4 hover:bg-white/[0.06] transition-colors">
                <p className="text-2xl font-bold text-zinc-100">12+</p>
                <p className="text-xs text-zinc-400 mt-1">Agents del swarm</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/[0.03] backdrop-blur-sm p-4 hover:bg-white/[0.06] transition-colors">
                <p className="text-2xl font-bold text-zinc-100">8</p>
                <p className="text-xs text-zinc-400 mt-1">Dashboards</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/[0.03] backdrop-blur-sm p-4 hover:bg-white/[0.06] transition-colors">
                <p className="text-2xl font-bold text-zinc-100">5</p>
                <p className="text-xs text-zinc-400 mt-1">Superpoderes Rust</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/[0.03] backdrop-blur-sm p-4 hover:bg-white/[0.06] transition-colors">
                <p className="text-2xl font-bold text-zinc-100">∞</p>
                <p className="text-xs text-zinc-400 mt-1">Assets locales</p>
              </div>
            </div>

            {/* Search bar prominent */}
            <div className="chronos-rise chronos-stagger-3 relative">
              <input
                type="search"
                placeholder="¿Qué necesitás automatizar hoy?"
                className="w-full rounded-xl border border-white/15 bg-white/[0.05] backdrop-blur-md px-5 py-4 text-zinc-100 placeholder-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:border-emerald-400/50 transition-all"
                aria-label="Buscar capacidades"
              />
              <button
                type="button"
                onClick={() => openOmniCommand()}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-zinc-400 hover:border-violet-400/50 hover:bg-white/[0.08] hover:text-white transition-colors"
                aria-label="Abrir buscador avanzado"
              >
                <Search className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* CTAs */}
            <div className="chronos-rise chronos-stagger-4 flex flex-col sm:flex-row items-center gap-3">
              <MagneticSurface>
                <Link
                  href="/signup"
                  className="chronos-sheen inline-flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-400 via-cyan-400 to-violet-500 text-zinc-950 hover:from-emerald-300 hover:via-cyan-300 hover:to-violet-400 font-semibold px-8 py-3.5 rounded-xl transition-all duration-200 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 shadow-lg shadow-emerald-500/25"
                >
                  <span>Empezar gratis</span>
                  <ArrowRight className="w-5 h-5" aria-hidden="true" />
                </Link>
              </MagneticSurface>
              <MagneticSurface strength={0.14}>
                <Link
                  href="#pricing"
                  className="inline-flex items-center justify-center gap-2 border border-white/15 bg-white/5 backdrop-blur-md text-zinc-100 hover:bg-white/10 hover:border-white/30 font-medium px-7 py-3.5 rounded-xl transition-colors duration-150 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                >
                  <span>Ver planes</span>
                </Link>
              </MagneticSurface>
            </div>
          </div>

          {/* Columna derecha: lista de tools/capacidades (estilo Envato) */}
          <div className="chronos-rise chronos-stagger-3 space-y-6">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] backdrop-blur-sm p-5">
              <h2 className="text-sm font-semibold text-zinc-200 mb-4 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-300" aria-hidden="true" />
                Capacidades del motor
              </h2>
              <ul className="space-y-2.5">
                <li className="flex items-center gap-3 text-sm text-zinc-300">
                  <div
                    className="flex h-1.5 w-1.5 rounded-full bg-emerald-400"
                    aria-hidden="true"
                  />
                  <span>Media Generation (imagen/video soberanos)</span>
                </li>
                <li className="flex items-center gap-3 text-sm text-zinc-300">
                  <div className="flex h-1.5 w-1.5 rounded-full bg-cyan-400" aria-hidden="true" />
                  <span>LLM Routing (Gemini, Claude, Groq)</span>
                </li>
                <li className="flex items-center gap-3 text-sm text-zinc-300">
                  <div className="flex h-1.5 w-1.5 rounded-full bg-violet-400" aria-hidden="true" />
                  <span>Swarm Orchestrator (multi-agente)</span>
                </li>
                <li className="flex items-center gap-3 text-sm text-zinc-300">
                  <div className="flex h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
                  <span>Prediction Engine (autonomous)</span>
                </li>
                <li className="flex items-center gap-3 text-sm text-zinc-300">
                  <div
                    className="flex h-1.5 w-1.5 rounded-full bg-emerald-400"
                    aria-hidden="true"
                  />
                  <span>Security Sentry (crypto envelope)</span>
                </li>
                <li className="flex items-center gap-3 text-sm text-zinc-300">
                  <div className="flex h-1.5 w-1.5 rounded-full bg-cyan-400" aria-hidden="true" />
                  <span>CO2 Tracker (energía)</span>
                </li>
                <li className="flex items-center gap-3 text-sm text-zinc-300">
                  <div className="flex h-1.5 w-1.5 rounded-full bg-violet-400" aria-hidden="true" />
                  <span>Rule Engine (decisión)</span>
                </li>
              </ul>
            </div>

            {/* Features rápidas */}
            <div className="space-y-3">
              <div className="flex items-start gap-3 rounded-lg border border-white/5 bg-white/[0.02] p-3">
                <Shield className="w-5 h-5 text-emerald-400 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium text-zinc-200">Todo cableado y verificado</p>
                  <p className="text-xs text-zinc-500 mt-0.5">End-to-end medido, no asunciones</p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-lg border border-white/5 bg-white/[0.02] p-3">
                <Wand2 className="w-5 h-5 text-amber-300 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium text-zinc-200">Sin APIs externas para media</p>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Generación soberana en rust-media-sidecar
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-lg border border-white/5 bg-white/[0.02] p-3">
                <Zap className="w-5 h-5 text-cyan-400 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium text-zinc-200">IA local + manifiesto abierto</p>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Protocolos para IAs en /api/chronos/manifest
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
