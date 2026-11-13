'use client';

/**
 * AcademySection - Academia / formación ByeBut
 *
 * Honesto: no existe ruta /academy todavía, así que presenta las líneas
 * de formación y deriva a /contact y /resources (rutas reales).
 */

import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { GraduationCap, Baby, School, Building2, ArrowRight, Compass } from 'lucide-react';
import Link from 'next/link';

const TRACKS = [
  {
    icon: Baby,
    title: 'Familias',
    body: 'Cómo negociar reglas de pantalla que los chicos acepten, rutinas familiares y uso consciente del tiempo.',
    audience: 'Padres y cuidadores',
  },
  {
    icon: School,
    title: 'Escuelas',
    body: 'Gestión responsable de dispositivos en el aula, políticas escolares y acompañamiento docente.',
    audience: 'Directivos y docentes',
  },
  {
    icon: Building2,
    title: 'Organizaciones',
    body: 'Bienestar digital laboral, políticas de uso de dispositivos y reportes de impacto.',
    audience: 'RRHH y líderes',
  },
  {
    icon: Compass,
    title: 'Ruta personalizada',
    body: 'Según tu segmento y objetivo, te armamos un itinerario de formación a medida.',
    audience: 'Todos',
    featured: true,
  },
];

export function AcademySection() {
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
      id="academia"
      ref={sectionRef}
      className="relative py-24 sm:py-32 bg-[#0A0F1E] text-white overflow-hidden border-t border-white/5"
    >
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 left-[10%] w-[500px] h-[350px] bg-indigo-500/[0.05] blur-[140px] rounded-full" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mb-14">
          <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 mb-4">
            Academia ByeBut
          </span>
          <h2 className="text-3xl sm:text-5xl font-black text-white tracking-tight uppercase leading-[1.1]">
            La herramienta es una cosa.{' '}
            <span className="text-slate-500">La práctica es otra.</span>
          </h2>
          <p className="mt-5 text-base sm:text-lg text-slate-300 font-light leading-relaxed">
            ByeBut funciona mejor cuando el equipo —o la familia— comparte criterios. Por eso
            trabajamos formación por segmento, con contenidos pensados para cada contexto.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {TRACKS.map((track, idx) => {
            const Icon = track.icon;
            return (
              <motion.div
                key={track.title}
                initial={{ opacity: 0, y: 24 }}
                animate={visible ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.5, delay: idx * 0.1, ease: [0.16, 1, 0.3, 1] }}
                className={`group relative rounded-3xl p-6 border backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 ${
                  track.featured
                    ? 'bg-indigo-500/[0.07] border-indigo-500/25 hover:border-indigo-400/40'
                    : 'bg-[#0D1220]/70 border-white/10 hover:border-white/20'
                }`}
              >
                <div className="w-11 h-11 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center mb-5">
                  <Icon className="w-5 h-5 text-indigo-300" />
                </div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  {track.audience}
                </span>
                <h3 className="text-base font-bold text-white mt-1 mb-2 tracking-tight">
                  {track.title}
                </h3>
                <p className="text-sm leading-relaxed text-slate-400 group-hover:text-slate-300 transition-colors">
                  {track.body}
                </p>
              </motion.div>
            );
          })}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={visible ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6, delay: 0.5 }}
          className="mt-12 rounded-3xl p-8 sm:p-10 bg-gradient-to-r from-indigo-500/[0.08] via-cyan-500/[0.05] to-transparent border border-indigo-500/20 backdrop-blur-xl flex flex-col sm:flex-row sm:items-center gap-6"
        >
          <div className="flex items-start gap-4 flex-1">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center shrink-0">
              <GraduationCap className="w-6 h-6 text-indigo-300" />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                ¿Querés formación para tu equipo o familia?
              </h3>
              <p className="mt-1 text-sm text-slate-300 leading-relaxed">
                Escribinos y armamos el programa según tu contexto. También podés empezar por las
                guías prácticas en Recursos.
              </p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            <Link
              href="/contact"
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-sm tracking-wide uppercase transition-all duration-300 shadow-[0_0_25px_rgba(99,102,241,0.3)] hover:scale-[1.02] whitespace-nowrap"
            >
              Consultar formación
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/resources"
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl border border-white/15 text-slate-200 hover:bg-white/[0.05] font-semibold text-sm transition-all duration-300 whitespace-nowrap"
            >
              Ver recursos
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
