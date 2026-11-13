'use client';

/**
 * PartnersSection - Partnerships / ecosistema de partners
 *
 * Enlaza a /partners (portal real) y /contact para propuestas.
 * Sin logos ni partners inventados.
 */

import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Handshake, Building2, GraduationCap, Code2, ArrowRight } from 'lucide-react';
import Link from 'next/link';

const PARTNER_TYPES = [
  {
    icon: Building2,
    title: 'Distribuidores y revendedores',
    body: 'Llevá ByeBut a organizaciones de tu cartera con el portal de partners: API keys, white-label y analytics.',
  },
  {
    icon: GraduationCap,
    title: 'Instituciones educativas',
    body: 'Implementaciones piloto en escuelas y universidades con acompañamiento y formación incluida.',
  },
  {
    icon: Code2,
    title: 'Integradores técnicos',
    body: 'API pública y documentación para integrar ByeBut en plataformas existentes.',
  },
  {
    icon: Handshake,
    title: 'Alianzas estratégicas',
    body: 'Proyectos conjuntos de impacto, investigación y sostenibilidad digital.',
    featured: true,
  },
];

export function PartnersSection() {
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
      id="partners"
      ref={sectionRef}
      className="relative py-24 sm:py-32 bg-[#070A12] text-white overflow-hidden"
    >
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[700px] h-[300px] bg-cyan-500/[0.04] blur-[140px] rounded-full" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          <div>
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-cyan-300 bg-cyan-500/10 border border-cyan-500/20 mb-4">
              Partnerships
            </span>
            <h2 className="text-3xl sm:text-5xl font-black text-white tracking-tight uppercase leading-[1.1]">
              Crecemos mejor{' '}
              <span className="text-slate-500">acompañados.</span>
            </h2>
            <p className="mt-5 text-base sm:text-lg text-slate-300 font-light leading-relaxed">
              ByeBut se construye con partners que comparten el criterio: tecnología que cuida, no
              que controla. Si tu organización quiere implementar, integrar o co-crear, hay un
              lugar para vos.
            </p>

            <div className="mt-10 flex flex-col sm:flex-row gap-4">
              <Link
                href="/partners"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-white font-bold text-sm tracking-wide uppercase transition-all duration-300 shadow-[0_0_25px_rgba(6,182,212,0.3)] hover:scale-[1.02]"
              >
                Portal de partners
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/contact?topic=partners"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl border border-white/15 text-slate-200 hover:bg-white/[0.05] font-semibold text-sm transition-all duration-300"
              >
                Proponer una alianza
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {PARTNER_TYPES.map((type, idx) => {
              const Icon = type.icon;
              return (
                <motion.div
                  key={type.title}
                  initial={{ opacity: 0, y: 24 }}
                  animate={visible ? { opacity: 1, y: 0 } : {}}
                  transition={{ duration: 0.5, delay: 0.2 + idx * 0.1, ease: [0.16, 1, 0.3, 1] }}
                  className={`rounded-3xl p-6 border backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 ${
                    type.featured
                      ? 'bg-cyan-500/[0.07] border-cyan-500/25 hover:border-cyan-400/40 sm:col-span-2'
                      : 'bg-[#0D1220]/70 border-white/10 hover:border-white/20'
                  }`}
                >
                  <div className="w-11 h-11 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center mb-5">
                    <Icon className="w-5 h-5 text-cyan-300" />
                  </div>
                  <h3 className="text-base font-bold text-white mb-2 tracking-tight">{type.title}</h3>
                  <p className="text-sm leading-relaxed text-slate-400">{type.body}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
