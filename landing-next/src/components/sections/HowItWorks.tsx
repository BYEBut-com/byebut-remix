'use client';

/**
 * HowItWorks - Sección "Cómo funciona" de la home (dark).
 *
 * 3 pasos honestos: crear cuenta → instalar agente → acordar límites y
 * ver resultados. Sin screenshots inventados: public/screenshots/* son
 * placeholders de 512px, no capturas reales del producto.
 */

import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { UserPlus, Download, Handshake } from 'lucide-react';

const STEPS = [
  {
    n: '01',
    icon: UserPlus,
    title: 'Elegí tu espacio',
    body: 'Día a día, equipo o desarrollo: un espacio para cada forma de usarlo.',
    visual: (
      <div
        className="mb-4 rounded-lg bg-zinc-950/70 border border-zinc-800/80 p-2.5"
        aria-hidden="true"
      >
        <svg viewBox="0 0 320 64" className="w-full h-16" fill="none">
          {/* Chips de espacios: Familia seleccionada */}
          <rect
            x="8"
            y="14"
            width="96"
            height="36"
            rx="8"
            fill="#10b981"
            fillOpacity="0.18"
            stroke="#34d399"
            strokeOpacity="0.5"
          />
          <circle cx="26" cy="32" r="7" fill="#34d399" fillOpacity="0.9" />
          <rect x="38" y="24" width="52" height="6" rx="3" fill="#a1a1aa" />
          <rect x="38" y="36" width="34" height="5" rx="2.5" fill="#52525b" />
          <rect x="112" y="14" width="96" height="36" rx="8" fill="#27272a" stroke="#3f3f46" />
          <circle cx="130" cy="32" r="7" fill="#52525b" />
          <rect x="142" y="24" width="52" height="6" rx="3" fill="#a1a1aa" fillOpacity="0.5" />
          <rect x="142" y="36" width="34" height="5" rx="2.5" fill="#52525b" fillOpacity="0.6" />
          <rect x="216" y="14" width="96" height="36" rx="8" fill="#27272a" stroke="#3f3f46" />
          <circle cx="234" cy="32" r="7" fill="#52525b" />
          <rect x="246" y="24" width="52" height="6" rx="3" fill="#a1a1aa" fillOpacity="0.5" />
          <rect x="246" y="36" width="34" height="5" rx="2.5" fill="#52525b" fillOpacity="0.6" />
        </svg>
      </div>
    ),
  },
  {
    n: '02',
    icon: Download,
    title: 'Conectá dispositivos',
    body: 'Agente liviano para Windows o CLI en minutos.',
    visual: (
      <div
        className="mb-4 rounded-lg bg-zinc-950/70 border border-zinc-800/80 p-2.5"
        aria-hidden="true"
      >
        <svg viewBox="0 0 320 64" className="w-full h-16" fill="none">
          {/* Dispositivo (monitor + phone) */}
          <rect x="10" y="16" width="52" height="36" rx="6" fill="#27272a" stroke="#3f3f46" />
          <rect
            x="16"
            y="22"
            width="40"
            height="20"
            rx="3"
            fill="#18181b"
            stroke="#34d399"
            strokeOpacity="0.4"
          />
          <rect x="30" y="52" width="12" height="4" rx="2" fill="#3f3f46" />
          <rect x="70" y="26" width="26" height="26" rx="5" fill="#27272a" stroke="#3f3f46" />
          <rect x="74" y="30" width="18" height="14" rx="2" fill="#18181b" />
          {/* Flecha de conexión */}
          <path
            d="M104 32 H136"
            stroke="#34d399"
            strokeWidth="2"
            strokeDasharray="4 4"
            strokeLinecap="round"
          />
          <path
            d="M136 32 L128 27 M136 32 L128 37"
            stroke="#34d399"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Panel destino con mini-métricas */}
          <rect
            x="142"
            y="12"
            width="168"
            height="44"
            rx="8"
            fill="#18181b"
            stroke="#34d399"
            strokeOpacity="0.35"
          />
          <rect x="154" y="22" width="60" height="6" rx="3" fill="#52525b" />
          <rect
            x="222"
            y="20"
            width="20"
            height="10"
            rx="3"
            fill="#10b981"
            fillOpacity="0.25"
            stroke="#34d399"
            strokeOpacity="0.6"
          />
          <rect
            x="250"
            y="16"
            width="20"
            height="14"
            rx="3"
            fill="#10b981"
            fillOpacity="0.35"
            stroke="#34d399"
            strokeOpacity="0.7"
          />
          <rect
            x="278"
            y="12"
            width="20"
            height="18"
            rx="3"
            fill="#34d399"
            fillOpacity="0.5"
            stroke="#34d399"
            strokeOpacity="0.8"
          />
          <rect x="154" y="36" width="40" height="5" rx="2.5" fill="#3f3f46" />
          <rect x="200" y="36" width="28" height="5" rx="2.5" fill="#10b981" fillOpacity="0.6" />
          <rect x="234" y="36" width="20" height="5" rx="2.5" fill="#10b981" fillOpacity="0.8" />
          <rect x="260" y="36" width="36" height="5" rx="2.5" fill="#34d399" fillOpacity="0.7" />
        </svg>
      </div>
    ),
  },
  {
    n: '03',
    icon: Handshake,
    title: 'Acordá y medí',
    body: 'Reglas transparentes sin vigilancia oculta.',
    visual: (
      <div
        className="mb-4 rounded-lg bg-zinc-950/70 border border-zinc-800/80 p-2.5"
        aria-hidden="true"
      >
        <svg viewBox="0 0 320 64" className="w-full h-16" fill="none">
          {/* Regla de límites: línea con ticks */}
          <line
            x1="16"
            y1="18"
            x2="304"
            y2="18"
            stroke="#a1a1aa"
            strokeOpacity="0.6"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {[16, 56, 96, 136, 176, 216, 256, 304].map((x) => (
            <line
              key={x}
              x1={x}
              y1="12"
              x2={x}
              y2="24"
              stroke="#a1a1aa"
              strokeOpacity="0.5"
              strokeWidth="2"
              strokeLinecap="round"
            />
          ))}
          {/* Zona permitida / no permitida */}
          <rect x="16" y="18" width="144" height="4" rx="2" fill="#34d399" fillOpacity="0.7" />
          <rect x="160" y="18" width="144" height="4" rx="2" fill="#3f3f46" />
          {/* Barras de impacto/ahorro ascendentes */}
          <rect x="40" y="44" width="36" height="10" rx="3" fill="#10b981" fillOpacity="0.35" />
          <rect x="96" y="38" width="36" height="16" rx="3" fill="#10b981" fillOpacity="0.5" />
          <rect x="152" y="32" width="36" height="22" rx="3" fill="#10b981" fillOpacity="0.65" />
          <rect x="208" y="26" width="36" height="28" rx="3" fill="#34d399" fillOpacity="0.85" />
          {/* Check de acuerdo sellado */}
          <circle
            cx="284"
            cy="40"
            r="12"
            fill="#10b981"
            fillOpacity="0.15"
            stroke="#34d399"
            strokeOpacity="0.7"
          />
          <path
            d="M279 40 L283 44 L290 35"
            stroke="#34d399"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    ),
  },
];

export function HowItWorks() {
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
      id="como-funciona"
      ref={sectionRef}
      className="relative py-24 sm:py-32 bg-transparent text-zinc-100 overflow-hidden border-t border-zinc-800/60"
    >
      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-14">
          <p className="text-xs font-medium text-emerald-400 tracking-wide mb-2">Cómo funciona</p>
          <h2 className="font-display text-3xl sm:text-5xl font-bold text-zinc-50 tracking-tight leading-[1.1]">
            Tres pasos. <span className="text-zinc-500">Cero fricción.</span>
          </h2>
          <p className="mt-4 text-base sm:text-lg text-zinc-400 max-w-2xl mx-auto font-normal">
            De la cuenta al primer acuerdo en minutos. Sin instalaciones complejas ni
            configuraciones técnicas.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            return (
              <motion.div
                key={step.n}
                initial={{ opacity: 0, y: 24 }}
                animate={visible ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.5, delay: idx * 0.12 }}
                className="relative rounded-xl border border-zinc-800 bg-zinc-900/50 p-7 hover:border-zinc-700 transition-colors"
              >
                <div className="flex items-center justify-between mb-5">
                  <span className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                    <Icon className="w-5 h-5 text-emerald-400" />
                  </span>
                  <span className="font-mono text-2xl font-bold text-zinc-700">{step.n}</span>
                </div>
                {step.visual}
                <h3 className="font-display text-lg font-bold text-zinc-100 mb-1.5">
                  {step.title}
                </h3>
                <p className="text-sm leading-relaxed text-zinc-400">{step.body}</p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
