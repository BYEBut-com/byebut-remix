'use client';

/**
 * HeroAgentOrchestrator — Chronos-UI 3026
 *
 * Hero del ecosistema ByeBut:
 * - Atmósfera vertical reactiva + grilla espacial GPU-only (static en reduced-motion).
 * - Pulso REAL del Oráculo (/api/v1/predictions/accuracy) — cero métricas inventadas.
 * - CTAs magnéticos con sheen especular y acceso directo al Omni-Command (⌘K).
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, ArrowRight, Command, Globe, Search, Shield, Sparkles, Zap } from 'lucide-react';
import { MagneticSurface } from '@/components/interactive/MotionPrimitives';
import { openOmniCommand } from '@/lib/chronos-engine';

interface OracleLiveStats {
  samples: number;
  brier: number;
  drifting: boolean;
}

export function HeroAgentOrchestrator() {
  const [oracle, setOracle] = useState<OracleLiveStats | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/predictions/accuracy', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (
          active &&
          data?.has_data &&
          typeof data.samples === 'number' &&
          typeof data.brier_score === 'number'
        ) {
          setOracle({
            samples: data.samples,
            brier: data.brier_score,
            drifting: Boolean(data.drift?.is_drifting),
          });
        }
      })
      .catch(() => {
        // Silencioso: degradación honesta sin números inventados
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section
      data-vertical="default"
      className="chronos-aura relative min-h-[92vh] flex items-center justify-center overflow-hidden text-zinc-100 pt-24 pb-16 lg:pt-28 lg:pb-20"
    >
      {/* Fondo espacial + grilla neuronal sutil */}
      <div className="absolute inset-0 bg-[#09090b]">
        <div className="absolute inset-0 bg-gradient-to-br from-zinc-950 via-[#090d16] to-emerald-950/20" />
        <div className="chronos-grid-bg chronos-parallax absolute inset-0 opacity-80" />
        <div className="absolute inset-0 bg-[url('/images/brand/quantum-hand-atom.jpg')] bg-cover bg-center opacity-[0.09]" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090b] via-transparent to-[#09090b]/55" />
      </div>

      <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-4xl mx-auto space-y-7">
          {/* Badge + Pulso Real del Oráculo */}
          <div className="chronos-rise chronos-stagger-1 flex flex-wrap items-center justify-center gap-3">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 backdrop-blur-sm">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <p className="text-xs font-medium text-emerald-300 tracking-wide uppercase">
                Un motor · tres formas de ganar
              </p>
            </div>
            <Link
              href="/accuracy"
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-white/10 bg-zinc-900/70 text-xs text-slate-300 backdrop-blur-sm transition-colors hover:border-cyan-400/40 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <Activity
                className={`w-3.5 h-3.5 ${oracle && !oracle.drifting ? 'text-emerald-400' : 'text-cyan-400'}`}
                aria-hidden="true"
              />
              {oracle ? (
                <span className="tabular-nums">
                  Oráculo vivo: {oracle.samples.toLocaleString('es-UY')} muestras · Brier{' '}
                  {oracle.brier.toFixed(3)}
                </span>
              ) : (
                <span>Ver calibración pública del Oráculo</span>
              )}
            </Link>
          </div>

          {/* Headline cinética escalonada */}
          <h1 className="chronos-rise chronos-stagger-2 font-display text-4xl sm:text-5xl lg:text-6xl xl:text-7xl font-bold tracking-tight leading-[1.06]">
            <span className="bg-gradient-to-r from-zinc-50 via-zinc-200 to-zinc-400 bg-clip-text text-transparent">
              Controlá tu ecosistema digital
            </span>
            <br />
            <span className="bg-gradient-to-r from-emerald-300 via-cyan-300 to-emerald-400 bg-clip-text text-transparent">
              y que te ahorre plata
            </span>
          </h1>

          {/* Subtitle */}
          <p className="chronos-rise chronos-stagger-3 text-lg sm:text-xl text-zinc-400 font-normal leading-relaxed max-w-2xl mx-auto">
            ByeBut Cloud, Agent para Windows, CLI y protocolos abiertos para IAs: soberanía de
            datos, automatización que reduce consumo y verificación real en cada vertical.
          </p>

          {/* CTAs magnéticos + trigger Omni-Command */}
          <div className="chronos-rise chronos-stagger-4 pt-3 flex flex-col sm:flex-row items-center justify-center gap-3.5">
            <MagneticSurface>
              <Link
                href="/signup"
                className="chronos-sheen inline-flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-cyan-400 text-zinc-950 hover:from-emerald-400 hover:to-cyan-300 font-semibold px-8 py-4 rounded-xl transition-colors duration-150 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 shadow-lg shadow-emerald-500/20"
              >
                <span>Empezar gratis</span>
                <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </Link>
            </MagneticSurface>
            <MagneticSurface strength={0.14}>
              <Link
                href="#pricing"
                className="inline-flex items-center justify-center gap-2 border border-zinc-700/90 bg-zinc-900/50 backdrop-blur-sm text-zinc-200 hover:bg-zinc-800/70 hover:border-zinc-500 font-medium px-7 py-4 rounded-xl transition-colors duration-150 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <span>Ver planes y ahorro</span>
              </Link>
            </MagneticSurface>
            <button
              type="button"
              onClick={() => openOmniCommand()}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-4 text-sm text-zinc-300 backdrop-blur-sm transition-colors hover:border-emerald-400/40 hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              aria-label="Abrir explorador instantáneo Chronos"
            >
              <Search className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              <span className="hidden md:inline">Explorar</span>
              <kbd className="inline-flex items-center gap-0.5 rounded border border-white/15 bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                <Command className="w-2.5 h-2.5" aria-hidden="true" />K
              </kbd>
            </button>
          </div>

          {/* Trust indicators */}
          <div className="chronos-rise chronos-stagger-4 pt-6 flex flex-wrap items-center justify-center gap-6 text-xs text-zinc-400">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              <span>Soberanía de datos</span>
            </div>
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-cyan-400" aria-hidden="true" />
              <span>Ahorro energético medible</span>
            </div>
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-indigo-400" aria-hidden="true" />
              <span>IA local + manifiesto abierto /api/chronos/manifest</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
