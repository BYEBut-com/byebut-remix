'use client';

/**
 * ComparisonSection - Por qué elegir ByeBut vs alternativas
 *
 * Tabla comparativa honesta: no inventa features del competidor,
 * compara enfoques (vigilancia vs acuerdos, nube vs local, costo oculto vs transparente).
 */

import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, X, Minus, ArrowRight } from 'lucide-react';
import Link from 'next/link';

const ROWS: Array<{
  label: string;
  byeBut: 'yes' | 'no' | 'partial';
  controlApps: 'yes' | 'no' | 'partial';
  manual: 'yes' | 'no' | 'partial';
}> = [
  { label: 'Funciona en tu propio dispositivo', byeBut: 'yes', controlApps: 'no', manual: 'partial' },
  { label: 'Sin subir datos a servidores ajenos', byeBut: 'yes', controlApps: 'no', manual: 'yes' },
  { label: 'Reglas negociadas, no impuestas', byeBut: 'yes', controlApps: 'no', manual: 'partial' },
  { label: 'Hábitos y rutinas integradas', byeBut: 'yes', controlApps: 'partial', manual: 'no' },
  { label: 'Visibilidad de consumo energético', byeBut: 'yes', controlApps: 'no', manual: 'partial' },
  { label: 'Sirve para familias, escuelas y empresas', byeBut: 'yes', controlApps: 'partial', manual: 'no' },
  { label: 'Precio transparente, sin costo oculto', byeBut: 'yes', controlApps: 'no', manual: 'yes' },
  { label: 'Cero configuración técnica', byeBut: 'yes', controlApps: 'partial', manual: 'no' },
];

function Cell({ value, highlight }: { value: 'yes' | 'no' | 'partial'; highlight?: boolean }) {
  if (value === 'yes')
    return highlight ? (
      <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-emerald-500/15 border border-emerald-500/30">
        <Check className="w-4 h-4 text-emerald-400" />
      </span>
    ) : (
      <Check className="w-5 h-5 text-slate-500 mx-auto" />
    );
  if (value === 'no')
    return <X className="w-5 h-5 text-slate-600 mx-auto" />;
  return <Minus className="w-5 h-5 text-slate-500 mx-auto" />;
}

export function ComparisonSection() {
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
      id="comparativa"
      ref={sectionRef}
      className="relative py-24 sm:py-32 bg-[#0A0F1E] text-white overflow-hidden border-t border-white/5"
    >
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute bottom-0 right-0 w-[600px] h-[300px] bg-cyan-500/[0.04] blur-[140px] rounded-full" />
      </div>

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mb-14">
          <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-cyan-300 bg-cyan-500/10 border border-cyan-500/20 mb-4">
            Por qué ByeBut
          </span>
          <h2 className="text-3xl sm:text-5xl font-black text-white tracking-tight uppercase leading-[1.1]">
            La diferencia no es una feature.{' '}
            <span className="text-slate-500">Es el enfoque.</span>
          </h2>
          <p className="mt-5 text-base sm:text-lg text-slate-300 font-light leading-relaxed">
            Comparado con apps de control parental tradicionales y con resolverlo a mano, esto es lo
            que cambia.
          </p>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={visible ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-3xl border border-white/10 bg-[#0D1220]/80 backdrop-blur-xl overflow-hidden"
        >
          {/* Header */}
          <div className="grid grid-cols-[1.4fr_1fr_1fr_1fr] gap-2 sm:gap-4 px-5 sm:px-8 py-5 border-b border-white/10 text-xs sm:text-sm font-semibold uppercase tracking-wider">
            <span className="text-slate-400">Característica</span>
            <span className="text-center">
              <span className="inline-block px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                ByeBut
              </span>
            </span>
            <span className="text-center text-slate-500">Apps de control</span>
            <span className="text-center text-slate-500">A mano</span>
          </div>

          {ROWS.map((row, idx) => (
            <motion.div
              key={row.label}
              initial={{ opacity: 0 }}
              animate={visible ? { opacity: 1 } : {}}
              transition={{ duration: 0.4, delay: 0.15 + idx * 0.05 }}
              className={`grid grid-cols-[1.4fr_1fr_1fr_1fr] gap-2 sm:gap-4 px-5 sm:px-8 py-4 items-center ${
                idx !== ROWS.length - 1 ? 'border-b border-white/5' : ''
              }`}
            >
              <span className="text-sm text-slate-200">{row.label}</span>
              <span className="flex justify-center">
                <Cell value={row.byeBut} highlight />
              </span>
              <span className="flex justify-center">
                <Cell value={row.controlApps} />
              </span>
              <span className="flex justify-center">
                <Cell value={row.manual} />
              </span>
            </motion.div>
          ))}
        </motion.div>

        <motion.p
          initial={{ opacity: 0 }}
          animate={visible ? { opacity: 1 } : {}}
          transition={{ duration: 0.5, delay: 0.7 }}
          className="mt-6 text-xs text-slate-500 text-center max-w-2xl mx-auto"
        >
          * Las apps de control parental tradicionales suelen requerir cuenta en la nube y subir
          datos del menor. &quot;A mano&quot; implica reglas sin registro, sin seguimiento ni
          consistencia entre dispositivos.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={visible ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6, delay: 0.8 }}
          className="mt-10 text-center"
        >
          <Link
            href="/signup"
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-sm tracking-wide uppercase transition-all duration-300 shadow-[0_0_25px_rgba(16,185,129,0.3)] hover:scale-[1.02]"
          >
            Probar ByeBut gratis
            <ArrowRight className="w-4 h-4" />
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
