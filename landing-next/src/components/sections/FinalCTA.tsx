'use client';

/**
 * FinalCTA - Cierre de conversión de la landing
 *
 * Último empujón antes del footer: un solo mensaje, una acción principal,
 * una secundaria. Sin distracciones.
 */

import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { ArrowRight, Sparkles } from 'lucide-react';

export function FinalCTA({ content }: { content?: Record<string, unknown> }) {
  const sectionRef = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);

  // Content store override (landing_content live → sección final_cta).
  const str = (v: unknown): string | undefined =>
    typeof v === 'string' && v.trim() ? v : undefined;
  const obj = (v: unknown): Record<string, unknown> =>
    v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const primaryCta = obj(content?.primaryCta);
  const secondaryCta = obj(content?.secondaryCta);
  const cta = {
    badge: str(content?.badge) ?? 'Sin tarjeta de crédito para empezar',
    headline: str(content?.headline) ?? 'Tu tiempo vale',
    headlineAccent: str(content?.headlineAccent) ?? 'oro.',
    headlineSuffix: str(content?.headlineSuffix) ?? 'Disfrutalo al máximo.',
    subheadline:
      str(content?.subheadline) ??
      'Creá tu cuenta en menos de un minuto. Sin instalaciones complicadas, sin contratos, sin letra chica.',
    primaryCta: {
      label: str(primaryCta.label) ?? 'Empezar gratis',
      href: str(primaryCta.href) ?? '/signup',
    },
    secondaryCta: {
      label: str(secondaryCta.label) ?? 'Hablar con nosotros',
      href: str(secondaryCta.href) ?? '/contact',
    },
  };

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setVisible(true);
      },
      { threshold: 0.2 }
    );
    if (sectionRef.current) observer.observe(sectionRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      id="empezar"
      ref={sectionRef}
      className="relative py-28 sm:py-36 bg-[#070A12] text-white overflow-hidden"
    >
      {/* Glow central */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[500px] bg-emerald-500/[0.07] blur-[160px] rounded-full" />
      </div>

      <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={visible ? { opacity: 1, scale: 1 } : {}}
          transition={{ duration: 0.5 }}
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 mb-6"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {cta.badge}
        </motion.div>

        <motion.h2
          initial={{ opacity: 0, y: 24 }}
          animate={visible ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          className="text-4xl sm:text-6xl lg:text-7xl font-black text-white tracking-tight uppercase leading-[1.05]"
        >
          {cta.headline}{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-cyan-400">
            {cta.headlineAccent}
          </span>
          <br />
          {cta.headlineSuffix}
        </motion.h2>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={visible ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6, delay: 0.25 }}
          className="mt-6 text-base sm:text-lg text-slate-300 font-light leading-relaxed max-w-2xl mx-auto"
        >
          {cta.subheadline}
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={visible ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="mt-10 flex flex-col sm:flex-row gap-4 justify-center"
        >
          <Link
            href={cta.primaryCta.href}
            className="inline-flex items-center justify-center gap-2 px-9 py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-base tracking-wide uppercase transition-all duration-300 shadow-[0_0_35px_rgba(16,185,129,0.4)] hover:scale-[1.03]"
          >
            {cta.primaryCta.label}
            <ArrowRight className="w-5 h-5" />
          </Link>
          <Link
            href={cta.secondaryCta.href}
            className="inline-flex items-center justify-center gap-2 px-9 py-4 rounded-2xl border border-white/15 text-slate-200 hover:bg-white/[0.05] font-semibold text-base transition-all duration-300"
          >
            {cta.secondaryCta.label}
          </Link>
        </motion.div>

        <motion.p
          initial={{ opacity: 0 }}
          animate={visible ? { opacity: 1 } : {}}
          transition={{ duration: 0.5, delay: 0.6 }}
          className="mt-8 text-xs text-slate-500"
        >
          ¿Organización? También podés explorar los{' '}
          <Link href="/enterprise" className="text-emerald-400 hover:text-emerald-300">
            planes empresariales
          </Link>{' '}
          o el{' '}
          <Link href="/partners" className="text-emerald-400 hover:text-emerald-300">
            portal de partners
          </Link>
          .
        </motion.p>
      </div>
    </section>
  );
}
