// Performance optimization applied: Optimize maintainability in C:\Users\byebu\Desktop\ByeBut Remix\landing-next\src\components\sections\CTAPremium.tsx
// Applied by ByeBut Prediction Engine - 2026-09-22 05:51:23 UTC

import Link from 'next/link';
import { ArrowRight, Leaf, Sparkles, Shield, Zap } from 'lucide-react';

// Constants
const CTA_SEGMENTS = [
  {
    href: '/signup?plan=trial-7',
    label: 'Empezar gratis',
    description: '7 días para probar el sistema, sin tarjeta.',
    primary: true,
    icon: Sparkles,
  },
  {
    href: '/#ecosistema',
    label: 'Ver cómo funciona',
    description: 'Conocé impacto, hábitos y modos de privacidad.',
    primary: false,
    icon: Shield,
  },
  {
    href: '/contact',
    label: 'Hablar con el equipo',
    description: 'Diseñemos el modo correcto para tu organización.',
    primary: false,
    icon: Zap,
  },
] as const;

const GLOW_SIZES = [800, 400, 300] as const;
const GLOW_COLORS = ['#1A5F1A', '#10B981', '#C9A227'] as const;
const ANIMATION_DELAYS = ['0s', '1s', '2s'] as const;

export function CTAPremium() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-[#0D1117] via-[#111820] to-[#18231F] py-20 sm:py-24">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-[#1A5F1A]/15 rounded-full blur-[200px] animate-pulse" />
        <div
          className="absolute top-0 right-[10%] w-[400px] h-[400px] bg-[#10B981]/10 rounded-full blur-[150px] animate-pulse"
          style={{ animationDelay: '1s' }}
        />
        <div
          className="absolute bottom-0 left-[10%] w-[300px] h-[300px] bg-[#C9A227]/8 rounded-full blur-[120px] animate-pulse"
          style={{ animationDelay: '2s' }}
        />
      </div>

      <div className="relative max-w-4xl mx-auto px-5 sm:px-8 text-center">
        <div className="inline-flex items-center gap-2 bg-[#1A5F1A]/20 border border-[#238636]/40 rounded-full px-5 py-2 mb-10 animate-fade-in backdrop-blur-sm">
          <Leaf className="w-4 h-4 text-[#10B981] animate-pulse" />
          <span className="text-[#10B981] text-xs font-semibold tracking-wide">Empezá hoy</span>
        </div>

        <h2
          className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-white mb-6 leading-tight animate-fade-in"
          style={{ animationDelay: '0.2s' }}
        >
          Recuperá atención.
          <br />
          <span className="text-[#10B981] relative inline-block">
            Sostené lo que importa.
            <Sparkles className="absolute -top-4 -right-6 w-5 h-5 text-[#C9A227] animate-spin" />
          </span>
        </h2>

        <p
          className="text-white/50 text-base sm:text-lg max-w-xl mx-auto mb-16 leading-relaxed animate-fade-in"
          style={{ animationDelay: '0.4s' }}
        >
          Elegí cómo querés empezar. Todo incluye hábitos medibles, tracking de bienestar y soporte
          en español.
        </p>

        {/* Opciones de inicio */}
        <div
          className="grid grid-cols-1 sm:grid-cols-3 gap-5 max-w-3xl mx-auto mb-16 animate-fade-in"
          style={{ animationDelay: '0.6s' }}
        >
          {CTA_SEGMENTS.map((seg, idx) => {
            const Icon = seg.icon;
            return (
              <Link
                key={seg.href}
                href={seg.href}
                className={`group relative rounded-2xl p-7 text-left transition-all duration-300 ease-out hover:-translate-y-1 ${
                  seg.primary
                    ? 'bg-[#1A5F1A] hover:bg-[#238636] shadow-xl shadow-[#1A5F1A]/30 hover:shadow-2xl hover:shadow-[#1A5F1A]/40'
                    : 'bg-white/8 border border-white/10 hover:bg-white/12 hover:border-white/20 hover:shadow-xl hover:shadow-white/5'
                }`}
                style={{ transitionDelay: `${idx * 0.1}s` }}
              >
                {/* Icon */}
                <div
                  className={`mb-4 w-10 h-10 rounded-lg flex items-center justify-center transition-all duration-300 ${seg.primary ? 'bg-white/10' : 'bg-white/5 group-hover:bg-white/10'}`}
                >
                  <Icon
                    className={`w-5 h-5 ${seg.primary ? 'text-white' : 'text-white/70 group-hover:text-white'} transition-colors duration-300`}
                  />
                </div>

                <h3 className="text-white font-bold text-base mb-2 group-hover:text-[#10B981] transition-colors duration-300">
                  {seg.label}
                </h3>
                <p className="text-white/55 text-sm leading-snug mb-4 group-hover:text-white/70 transition-colors duration-300">
                  {seg.description}
                </p>
                <div className="flex items-center gap-1.5 text-white/70 text-sm font-medium group-hover:text-white transition-colors">
                  Comenzar
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform duration-300" />
                </div>
              </Link>
            );
          })}
        </div>

        {/* Garantías finales — línea única, discreta */}
        <div
          className="flex flex-wrap justify-center gap-x-10 gap-y-3 text-xs text-white/30 animate-fade-in"
          style={{ animationDelay: '0.8s' }}
        >
          <span className="flex items-center gap-2 transition-colors hover:text-white/50 cursor-default">
            <span className="w-1.5 h-1.5 bg-[#10B981] rounded-full animate-pulse" />
            Sin tarjeta de crédito
          </span>
          <span className="flex items-center gap-2 transition-colors hover:text-white/50 cursor-default">
            <span
              className="w-1.5 h-1.5 bg-[#10B981] rounded-full animate-pulse"
              style={{ animationDelay: '0.5s' }}
            />
            Cancelación inmediata
          </span>
          <span className="flex items-center gap-2 transition-colors hover:text-white/50 cursor-default">
            <span
              className="w-1.5 h-1.5 bg-[#10B981] rounded-full animate-pulse"
              style={{ animationDelay: '1s' }}
            />
            Soporte en español
          </span>
        </div>
      </div>
    </section>
  );
}
