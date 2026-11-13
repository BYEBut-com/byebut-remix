'use client';

/**
 * ProblemDark - "Qué solucionamos" en dark theme premium
 *
 * Enfoque neuromarketing: agitación del dolor antes de la solución.
 * Problemas reales del usuario final: pantallas sin límites, apps invasivas,
 * culpa parental y soluciones fragmentadas. Sin métricas inventadas.
 */

import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Smartphone,
  EyeOff,
  HeartCrack,
  Puzzle,
  ShieldAlert,
  ArrowRight,
} from 'lucide-react';
import Link from 'next/link';

const PAINS = [
  {
    icon: Smartphone,
    title: 'Pantallas sin reglas claras',
    body: 'Los dispositivos capturan horas de atención todos los días sin que nadie haya decidido conscientemente cuánto es suficiente.',
    accent: '#38BDF8',
  },
  {
    icon: EyeOff,
    title: 'Apps que espián en vez de proteger',
    body: 'Las herramientas tradicionales suben historiales, mensajes y capturas a servidores centralizados. Protegen vendiendo tus datos.',
    accent: '#818CF8',
  },
  {
    icon: HeartCrack,
    title: 'La culpa es el precio de educar',
    body: 'Sin datos ni acuerdos claros, cada familia termina negociando a gritos. El conflicto se vuelve el sistema operativo del hogar.',
    accent: '#2DD4BF',
  },
  {
    icon: Puzzle,
    title: 'Soluciones sueltas que no conversan',
    body: 'Un bloqueo por acá, una app de meditación por allá, un Excel de horarios. Nada se integra y nada aprende de tu contexto.',
    accent: '#64748B',
  },
];

export function ProblemDark() {
  const sectionRef = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setVisible(true);
      },
      { threshold: 0.15 }
    );
    if (sectionRef.current) observer.observe(sectionRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      id="problema"
      ref={sectionRef}
      className="relative py-24 sm:py-32 bg-[#050811] text-white overflow-hidden border-t border-white/5"
    >
      {/* Ambient red-ish glow sutil — tensión, no alarma */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[300px] bg-rose-500/[0.05] blur-[140px] rounded-full" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="max-w-3xl mb-16">
          <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-rose-300 bg-rose-500/10 border border-rose-500/20 mb-4">
            El problema real
          </span>
          <h2 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight uppercase leading-[1.1]">
            Las pantallas llegaron.{' '}
            <span className="text-slate-500">Las reglas, no.</span>
          </h2>
          <p className="mt-5 text-base sm:text-lg text-slate-300 font-light leading-relaxed">
            No se trata de demonizar la tecnología. Se trata de que hoy casi nadie tiene un sistema
            claro para convivir con ella — y las soluciones que existen suelen crear más problemas
            de los que resuelven.
          </p>
        </div>

        {/* Pain grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {PAINS.map((pain, idx) => {
            const Icon = pain.icon;
            return (
              <motion.div
                key={pain.title}
                initial={{ opacity: 0, y: 24 }}
                animate={visible ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.5, delay: idx * 0.1, ease: [0.16, 1, 0.3, 1] }}
                className="group relative rounded-3xl p-6 bg-[#0D1220]/70 border border-white/10 backdrop-blur-xl hover:border-white/20 transition-all duration-300 hover:-translate-y-1"
              >
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center mb-5 border"
                  style={{
                    backgroundColor: `${pain.accent}15`,
                    borderColor: `${pain.accent}30`,
                  }}
                >
                  <Icon className="w-5 h-5" style={{ color: pain.accent }} />
                </div>
                <h3 className="text-base font-bold text-white mb-2 tracking-tight">
                  {pain.title}
                </h3>
                <p className="text-sm leading-relaxed text-slate-400 group-hover:text-slate-300 transition-colors">
                  {pain.body}
                </p>
              </motion.div>
            );
          })}
        </div>

        {/* Cierre del problema → puente a solución */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={visible ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6, delay: 0.5 }}
          className="mt-14 rounded-3xl p-8 sm:p-10 bg-gradient-to-r from-emerald-500/[0.08] via-teal-500/[0.05] to-transparent border border-emerald-500/20 backdrop-blur-xl flex flex-col sm:flex-row sm:items-center gap-6"
        >
          <div className="flex items-start gap-4 flex-1">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                Existe otra forma de hacerlo.
              </h3>
              <p className="mt-1 text-sm text-slate-300 leading-relaxed">
                ByeBut reemplaza la vigilancia por acuerdos, el bloqueo por hábitos y la nube por
                tu propio dispositivo. Sin espiar, sin suscripciones que te encadenan.
              </p>
            </div>
          </div>
          <Link
            href="#como-funciona"
            className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-sm tracking-wide uppercase transition-all duration-300 shadow-[0_0_25px_rgba(16,185,129,0.3)] hover:scale-[1.02] whitespace-nowrap shrink-0"
          >
            <span>Ver cómo funciona</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
