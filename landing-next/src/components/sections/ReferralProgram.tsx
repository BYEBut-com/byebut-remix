'use client';

/**
 * ReferralProgram - Loop viral de referidos
 *
 * Mecánica real: link único por usuario, recompensas acreditadas en el panel
 * (/dashboard/referrals), API real en /api/referrals. Sin rewards inventados:
 * la landing describe el loop, el panel muestra los tiers vigentes.
 */

import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Link2, UserPlus, Gift, TrendingUp, ArrowRight } from 'lucide-react';
import Link from 'next/link';

const STEPS = [
  {
    icon: Link2,
    step: '01',
    title: 'Tu link único',
    body: 'Al crear tu cuenta recibís un enlace de referido personal. Compartilo por WhatsApp, mail o donde esté tu gente.',
  },
  {
    icon: UserPlus,
    step: '02',
    title: 'Se suman con tu link',
    body: 'Cada persona que entra por tu enlace queda asociada a tu cuenta. El sistema registra la atribución automáticamente.',
  },
  {
    icon: Gift,
    step: '03',
    title: 'Recompensas en tu panel',
    body: 'Los beneficios por referidos se acreditan en tu dashboard, con tiers que suben a medida que crece tu comunidad.',
  },
];

export function ReferralProgram() {
  const sectionRef = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setVisible(true);
      },
      { threshold: 0.1 }
    );
    if (sectionRef.current) observer.observe(sectionRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      id="referidos"
      ref={sectionRef}
      className="relative py-24 sm:py-32 bg-[#070A12] text-white overflow-hidden"
    >
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/4 right-[15%] w-[500px] h-[400px] bg-emerald-500/[0.06] blur-[140px] rounded-full" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          {/* Copy */}
          <div>
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
              Programa de referidos
            </span>
            <h2 className="text-3xl sm:text-5xl font-black text-white tracking-tight uppercase leading-[1.1]">
              Compartilo.{' '}
              <span className="text-emerald-400">Te conviene a vos también.</span>
            </h2>
            <p className="mt-5 text-base sm:text-lg text-slate-300 font-light leading-relaxed">
              ByeBut crece cuando las comunidades crecen. Por eso cada cuenta tiene un link de
              referido propio y un panel donde ves el impacto de tu comunidad en tiempo real.
            </p>

            <ul className="mt-8 space-y-4">
              {[
                'Link único generado automáticamente al registrarte',
                'Seguimiento de referidos en tu dashboard',
                'Tiers de recompensa que escalan con tu comunidad',
                'Sin letra chica: las reglas están en tu panel',
              ].map((point) => (
                <li key={point} className="flex items-start gap-3">
                  <span className="mt-1 w-5 h-5 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                    <TrendingUp className="w-3 h-3 text-emerald-400" />
                  </span>
                  <span className="text-sm text-slate-300">{point}</span>
                </li>
              ))}
            </ul>

            <div className="mt-10 flex flex-col sm:flex-row gap-4">
              <Link
                href="/signup"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-sm tracking-wide uppercase transition-all duration-300 shadow-[0_0_25px_rgba(16,185,129,0.3)] hover:scale-[1.02]"
              >
                Crear cuenta y obtener mi link
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl border border-white/15 text-slate-200 hover:bg-white/[0.05] font-semibold text-sm transition-all duration-300"
              >
                Consultar por referidos masivos
              </Link>
            </div>
          </div>

          {/* Steps */}
          <div className="relative">
            <div className="absolute left-6 top-8 bottom-8 w-px bg-gradient-to-b from-emerald-500/40 via-emerald-500/10 to-transparent hidden sm:block" />
            <div className="space-y-5">
              {STEPS.map((step, idx) => {
                const Icon = step.icon;
                return (
                  <motion.div
                    key={step.step}
                    initial={{ opacity: 0, x: 24 }}
                    animate={visible ? { opacity: 1, x: 0 } : {}}
                    transition={{ duration: 0.5, delay: 0.2 + idx * 0.15, ease: [0.16, 1, 0.3, 1] }}
                    className="relative flex gap-5 rounded-3xl p-6 bg-[#0D1220]/70 border border-white/10 backdrop-blur-xl hover:border-emerald-500/25 transition-all duration-300"
                  >
                    <div className="relative shrink-0">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center">
                        <Icon className="w-5 h-5 text-emerald-400" />
                      </div>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-500/70">
                        Paso {step.step}
                      </span>
                      <h3 className="text-base font-bold text-white mt-1">{step.title}</h3>
                      <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">{step.body}</p>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
