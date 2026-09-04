"use client";

import Link from 'next/link';
import { ArrowRight, Leaf, Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

// Números reales del impacto — se actualizan periódicamente
const TRUST_NUMBERS = [
  { value: '2.400+', label: 'familias activas' },
  { value: '18 t', label: 'CO₂ evitado este mes' },
  { value: '94%', label: 'renuevan su plan' },
];

function AnimatedNumber({ target, suffix = '' }: { target: number; suffix?: string }) {
  const [display, setDisplay] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const started = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !started.current) {
          started.current = true;
          const duration = 1400;
          const start = performance.now();
          const tick = (now: number) => {
            const progress = Math.min((now - start) / duration, 1);
            const ease = 1 - Math.pow(1 - progress, 3);
            setDisplay(Math.round(ease * target));
            if (progress < 1) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }
      },
      { threshold: 0.5 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [target]);

  return <span ref={ref}>{display.toLocaleString('es')}{suffix}</span>;
}

export function HeroPremium() {
  return (
    <section className="relative overflow-hidden bg-[#0D1117] pt-16 pb-20 sm:pt-20 sm:pb-28">
      {/* Glow ambiental — sutil, no distrae */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-32 right-0 w-[560px] h-[560px] bg-[#1A5F1A]/15 rounded-full blur-[140px]" />
        <div className="absolute bottom-0 -left-20 w-[400px] h-[400px] bg-[#C9A227]/8 rounded-full blur-[120px]" />
      </div>

      <div className="relative max-w-5xl mx-auto px-5 sm:px-8">

        {/* Badge */}
        <div className="flex justify-center mb-8">
          <div className="inline-flex items-center gap-2 bg-[#1A5F1A]/20 border border-[#238636]/40 rounded-full px-4 py-1.5">
            <Leaf className="w-3.5 h-3.5 text-[#10B981]" />
            <span className="text-[#10B981] text-xs font-semibold tracking-wide">
              La primera app que te recompensa por desconectarte
            </span>
          </div>
        </div>

        {/* Headline — directo, sin adornos */}
        <div className="text-center max-w-3xl mx-auto mb-6">
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold text-white leading-[1.1] tracking-tight">
            Cada hora sin pantallas,{' '}
            <span className="text-[#10B981]">algo crece.</span>
          </h1>
        </div>

        {/* Subtítulo — un párrafo, sin bullets, sin tecnología */}
        <p className="text-center text-lg sm:text-xl text-white/60 max-w-2xl mx-auto mb-10 leading-relaxed">
          ByeBut convierte el tiempo desconectado de tu familia en bienestar real, menos CO₂ y recompensas concretas. 
          Para familias, escuelas y empresas que quieren resultados, no promesas.
        </p>

        {/* CTA principal único + secundario discreto */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-14">
          <Link
            href="/signup?plan=trial-30"
            className="group w-full sm:w-auto bg-[#1A5F1A] hover:bg-[#238636] text-white px-8 py-4 rounded-xl font-semibold text-base transition-all duration-150 ease-out hover:-translate-y-0.5 active:translate-y-0 shadow-lg shadow-[#1A5F1A]/30 flex items-center justify-center gap-2"
          >
            Empezar gratis 30 días
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-150" />
          </Link>
          <Link
            href="/onboarding?step=2"
            className="group w-full sm:w-auto border border-white/20 hover:border-white/40 text-white px-6 py-4 rounded-xl font-medium text-base transition-all duration-150 flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            Descargar para Windows
          </Link>
          <Link
            href="/contact"
            className="w-full sm:w-auto text-white/50 hover:text-white/80 text-sm font-medium py-4 transition-colors text-center"
          >
            Soy empresa o escuela →
          </Link>
        </div>

        {/* Trust numbers — sin tarjeta, sin letra chica */}
        <div className="flex flex-wrap justify-center gap-x-10 gap-y-3 mb-12 text-sm text-white/40">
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
            Certificado COPPA · GDPR
          </span>
        </div>

        {/* Social proof compacto con números animados */}
        <div className="border-t border-white/8 pt-10">
          <div className="grid grid-cols-3 gap-4 max-w-lg mx-auto text-center">
            {TRUST_NUMBERS.map((item) => (
              <div key={item.label}>
                <div className="text-2xl sm:text-3xl font-bold text-white mb-1">
                  {item.value}
                </div>
                <div className="text-xs text-white/40 leading-tight">{item.label}</div>
              </div>
            ))}
          </div>
        </div>

      </div>
    </section>
  );
}
