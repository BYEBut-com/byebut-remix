'use client';

/**
 * HeroAgentOrchestrator - Hero estilo Devin para gestión de ecosistema digital
 *
 * Inspirado en "Manage any agent in one place" de Devin, pero adaptado al
 * ecosistema ByeBut: gestión unificada de superficies (Cloud, Desktop, CLI,
 * Mobile, @ByeBut) con estilo local-first y soberanía de datos.
 *
 * Estética enterprise: fondo estático, sin efectos que sigan al cursor,
 * sin tilt 3D. La única animación ambiental son los dos glows de pulso
 * atenuados que ya existían.
 */

import Link from 'next/link';
import { ArrowRight, Shield, Zap, Globe, Sparkles } from 'lucide-react';

export function HeroAgentOrchestrator() {
  return (
    <section className="relative min-h-[90vh] flex items-center justify-center overflow-hidden text-zinc-100 pt-20 pb-16 lg:pt-28 lg:pb-20">
      {/* Background with gradient overlay */}
      <div className="absolute inset-0 bg-[#09090b]">
        <div className="absolute inset-0 bg-gradient-to-br from-zinc-950 via-zinc-900 to-emerald-950/20" />
        <div className="absolute inset-0 bg-[url('/images/brand/quantum-hand-atom.jpg')] bg-cover bg-center bg-fixed opacity-10" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090b] via-transparent to-[#09090b]/50" />
      </div>

      {/* Ambient glow (preexistente, atenuado) */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl animate-pulse motion-reduce:animate-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-emerald-400/5 rounded-full blur-3xl animate-pulse delay-1000 motion-reduce:animate-none" />

      <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-4xl mx-auto space-y-8">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/10 border border-emerald-500/30">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <p className="text-xs font-medium text-emerald-400 tracking-wide uppercase">
              Un motor · tres formas de ganar
            </p>
          </div>

          {/* Headline with gradient text */}
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl xl:text-7xl font-bold tracking-tight leading-[1.08]">
            <span className="bg-gradient-to-r from-zinc-50 via-zinc-200 to-zinc-400 bg-clip-text text-transparent">
              Controlá tu ecosistema digital
            </span>
            <br />
            <span className="bg-gradient-to-r from-emerald-400 via-emerald-300 to-emerald-500 bg-clip-text text-transparent">
              y que te ahorre plata
            </span>
          </h1>

          {/* Subtitle */}
          <p className="text-lg sm:text-xl text-zinc-400 font-normal leading-relaxed max-w-2xl mx-auto">
            ByeBut Cloud, Agent para Windows y CLI: soberanía de datos, automatización que reduce
            consumo y herramientas reales. Tus reglas, tus datos, tu factura más baja.
          </p>

          {/* CTA */}
          <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/signup"
              className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-emerald-400 text-zinc-950 hover:from-emerald-400 hover:to-emerald-300 active:scale-[0.98] font-semibold px-8 py-4 rounded-lg transition-all duration-150 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 shadow-lg shadow-emerald-500/25"
            >
              <span>Empezar gratis</span>
              <ArrowRight className="w-5 h-5" />
            </Link>
            <Link
              href="#pricing"
              className="inline-flex items-center justify-center gap-2 border border-zinc-700 text-zinc-200 hover:bg-zinc-800/60 hover:border-zinc-600 font-medium px-8 py-4 rounded-lg transition-all duration-150 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <span>Ver planes y ahorro</span>
            </Link>
          </div>

          {/* Trust indicators */}
          <div className="pt-8 flex flex-wrap items-center justify-center gap-6 text-xs text-zinc-500">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-500" />
              <span>Soberanía de datos</span>
            </div>
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-emerald-500" />
              <span>Ahorro energético medible</span>
            </div>
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-500" />
              <span>IA que corre en tu dispositivo</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
