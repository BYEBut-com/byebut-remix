'use client';

/**
 * WhatYouGet - "Lo que obtenés" con ByeBut
 *
 * Enfoque neuromarketing: traducir features a outcomes concretos.
 * Cada tarjeta responde "¿y eso qué me da?" — tiempo, paz, datos propios, impacto.
 */

import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Clock, ShieldCheck, Leaf, LineChart, Users, Lock, ArrowRight } from 'lucide-react';
import Link from 'next/link';

const OUTCOMES = [
  {
    icon: Clock,
    title: 'Horas de vuelta, todas las semanas',
    body: 'Las reglas y los hábitos se negocian una vez y ByeBut las sostiene. Se acabó el rol de "policía de pantallas".',
    tag: 'Tiempo',
  },
  {
    icon: ShieldCheck,
    title: 'Protección sin espiar',
    body: 'ByeBut corre en tu propio dispositivo. No sube historiales, mensajes ni capturas a servidores ajenos.',
    tag: 'Privacidad',
  },
  {
    icon: Users,
    title: 'Acuerdos que se cumplen',
    body: 'Cada persona del hogar ve las mismas reglas y el mismo progreso. La conversación reemplaza a la imposición.',
    tag: 'Familia',
  },
  {
    icon: LineChart,
    title: 'Visibilidad real del consumo',
    body: 'Sabés qué dispositivos consumen, cuándo y cuánto — con estimaciones claras, no con magia.',
    tag: 'Energía',
  },
  {
    icon: Leaf,
    title: 'Impacto que podés mostrar',
    body: 'El ahorro y la reducción de consumo se convierten en datos exportables para tus propios reportes.',
    tag: 'Sostenibilidad',
    featured: true,
  },
  {
    icon: Lock,
    title: 'Tus datos, tu dispositivo',
    body: 'Sin cuenta obligatoria para lo básico, sin tracking publicitario, sin vender tu información.',
    tag: 'Control',
  },
];

export function WhatYouGet() {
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
      id="beneficios-reales"
      ref={sectionRef}
      className="relative py-24 sm:py-32 bg-[#070A12] text-white overflow-hidden"
    >
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-emerald-500/[0.05] blur-[140px] rounded-full" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mb-16">
          <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
            Lo que obtenés
          </span>
          <h2 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight uppercase leading-[1.1]">
            No comprás software.{' '}
            <span className="text-slate-500">Comprás tu tiempo de vuelta.</span>
          </h2>
          <p className="mt-5 text-base sm:text-lg text-slate-300 font-light leading-relaxed">
            Cada función existe para responder una pregunta concreta: cuánto tiempo recuperás, qué
            tan segura está tu información y qué tan clara es tu situación.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {OUTCOMES.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 24 }}
                animate={visible ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.5, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
                className={`group relative rounded-3xl p-6 border backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 ${
                  item.featured
                    ? 'bg-emerald-500/[0.07] border-emerald-500/25 hover:border-emerald-400/40'
                    : 'bg-[#0D1220]/70 border-white/10 hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between mb-5">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                    <Icon className="w-5 h-5 text-emerald-400" />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                    {item.tag}
                  </span>
                </div>
                <h3 className="text-base font-bold text-white mb-2 tracking-tight">
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed text-slate-400 group-hover:text-slate-300 transition-colors">
                  {item.body}
                </p>
              </motion.div>
            );
          })}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={visible ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6, delay: 0.5 }}
          className="mt-12 text-center"
        >
          <Link
            href="#pricing"
            className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-400 hover:text-emerald-300 transition-colors"
          >
            Ver planes y qué incluye cada uno
            <ArrowRight className="w-4 h-4" />
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
