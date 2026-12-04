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
  ShieldCheck,
  XCircle,
  ArrowRight,
} from 'lucide-react';
import Link from 'next/link';

const PAINS = [
  {
    icon: Smartphone,
    title: 'Pantallas sin reglas claras',
    body: 'Los dispositivos capturan horas de atención todos los días sin que nadie haya decidido conscientemente cuánto es suficiente.',
  },
  {
    icon: EyeOff,
    title: 'Apps que espián en vez de proteger',
    body: 'Las herramientas tradicionales suben historiales, mensajes y capturas a servidores centralizados. Protegen vendiendo tus datos.',
  },
  {
    icon: HeartCrack,
    title: 'La culpa es el precio de educar',
    body: 'Sin datos ni acuerdos claros, cada familia termina negociando a gritos. El conflicto se vuelve el sistema operativo del hogar.',
  },
  {
    icon: Puzzle,
    title: 'Soluciones sueltas que no conversan',
    body: 'Un bloqueo por acá, una app de meditación por allá, un Excel de horarios. Nada se integra y nada aprende de tu contexto.',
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
      className="relative py-24 sm:py-32 bg-transparent text-zinc-100 overflow-hidden border-t border-zinc-800/60"
    >
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="max-w-3xl mb-16">
          <span className="inline-block text-xs font-medium tracking-wide text-emerald-400 mb-4">
            El problema real
          </span>
          <h2 className="font-display text-3xl sm:text-5xl lg:text-6xl font-bold text-zinc-50 tracking-tight leading-[1.1]">
            Las pantallas llegaron. <span className="text-zinc-500">Las reglas, no.</span>
          </h2>
          <p className="mt-5 text-base sm:text-lg text-zinc-300 font-light leading-relaxed">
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
                className="group relative rounded-xl p-6 bg-zinc-900/70 border border-zinc-800 hover:border-zinc-700 transition-all duration-300 hover:-translate-y-1"
              >
                <div className="w-11 h-11 rounded-lg flex items-center justify-center mb-5 border bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-display text-base font-bold text-zinc-100 mb-2 tracking-tight">
                  {pain.title}
                </h3>
                <p className="text-sm leading-relaxed text-zinc-400 group-hover:text-zinc-300 transition-colors">
                  {pain.body}
                </p>
              </motion.div>
            );
          })}
        </div>

        {/* Comparativa visual: Sin ByeBut vs Con ByeBut */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={visible ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6, delay: 0.35 }}
          className="relative mt-14 grid grid-cols-1 md:grid-cols-2 gap-5"
        >
          {/* Sin ByeBut */}
          <div className="relative rounded-xl p-6 sm:p-7 bg-zinc-900/70 border border-zinc-800">
            <div className="flex items-center gap-3 mb-5">
              <span className="w-10 h-10 rounded-lg bg-zinc-800 border border-zinc-700 flex items-center justify-center">
                <XCircle className="w-5 h-5 text-zinc-400" />
              </span>
              <h3 className="font-display text-base font-bold text-zinc-300 tracking-tight">
                Sin ByeBut
              </h3>
            </div>
            <ul className="space-y-3">
              {[
                'Pantallas consumiendo horas sin reglas claras',
                'Apps que suben datos a servidores ajenos',
                'Herramientas sueltas que no se integran',
              ].map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-sm text-zinc-400 leading-relaxed"
                >
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-zinc-600 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Con ByeBut */}
          <div className="relative rounded-xl p-6 sm:p-7 bg-zinc-900 border border-emerald-500/30">
            <div className="flex items-center gap-3 mb-5">
              <span className="w-10 h-10 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
              </span>
              <h3 className="font-display text-base font-bold text-zinc-100 tracking-tight">
                Con ByeBut
              </h3>
            </div>
            <ul className="space-y-3">
              {[
                'Acuerdos transparentes por espacio',
                'Agente local: sin vigilancia oculta',
                'Planes claros y sin letra chica',
              ].map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-sm text-zinc-300 leading-relaxed"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Badge VS centrado (desktop) */}
          <span
            aria-hidden="true"
            className="hidden md:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-zinc-950 border border-zinc-700 items-center justify-center font-mono text-[11px] font-bold text-emerald-400 z-10"
          >
            VS
          </span>
        </motion.div>

        {/* Cierre del problema → puente a solución */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={visible ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6, delay: 0.5 }}
          className="mt-14 rounded-xl p-8 sm:p-10 bg-zinc-900 border border-zinc-800 flex flex-col sm:flex-row sm:items-center gap-6"
        >
          <div className="flex items-start gap-4 flex-1">
            <div className="w-12 h-12 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h3 className="font-display text-lg sm:text-xl font-bold text-zinc-100 tracking-tight">
                Existe otra forma de hacerlo.
              </h3>
              <p className="mt-1 text-sm text-zinc-300 leading-relaxed">
                ByeBut reemplaza la vigilancia por acuerdos y el bloqueo por hábitos. Sin espiar,
                con planes claros y sin letra chica.
              </p>
            </div>
          </div>
          <Link
            href="#beneficios"
            className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg bg-emerald-500 text-zinc-950 hover:bg-emerald-400 font-semibold text-sm tracking-wide transition-all duration-300 whitespace-nowrap shrink-0"
          >
            <span>Ver cómo funciona</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
