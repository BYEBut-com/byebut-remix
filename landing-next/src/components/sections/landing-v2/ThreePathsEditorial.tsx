'use client';

/**
 * ThreePathsEditorial — Reemplaza los dos selectores duplicados
 * (IntentNavigator + #experiencias) con una sola banda editorial estilo Substack.
 */

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

interface PathItem {
  number: string;
  eyebrow: string;
  title: string;
  summary: string;
  points: string[];
  cta: string;
  href: string;
  id: string;
}

const PATHS: PathItem[] = [
  {
    id: 'daily',
    number: '01',
    eyebrow: 'Personal',
    title: 'Herramientas para tu día a día',
    summary:
      'Explorá las herramientas personales publicadas y elegí los módulos que se ajusten a tu uso.',
    points: [
      'Cuenta y herramientas web',
      'Agente de escritorio para Windows',
      'Alcance y datos explicados por módulo',
    ],
    cta: 'Explorar demos',
    href: '/demo',
  },
  {
    id: 'team',
    number: '02',
    eyebrow: 'Organizaciones',
    title: 'Alcance acordado con claridad',
    summary:
      'Revisá las funciones publicadas y consultá con el equipo qué módulos y condiciones aplican a tu organización.',
    points: [
      'Propuesta según módulo y configuración',
      'Condiciones y límites confirmados antes de contratar',
      'Contacto para evaluar una demo empresarial',
    ],
    cta: 'Solicitar una demo',
    href: '/contact?type=enterprise',
  },
  {
    id: 'builders',
    number: '03',
    eyebrow: 'Builders y developers',
    title: 'Integrá desde APIs y CLI',
    summary:
      'Consultá la documentación pública para conocer las APIs y herramientas de terminal disponibles.',
    points: [
      'Referencia de APIs publicada',
      'Guías para usar la CLI',
      'Alcances y condiciones por servicio',
    ],
    cta: 'Ir a developers',
    href: '/developers',
  },
];

export function ThreePathsEditorial({ onSelect }: { onSelect?: (id: string) => void }) {
  return (
    <section
      id="experiencias"
      className="le-band-paper le-paper-grain relative py-20 sm:py-28 border-b border-[#DDD6C8]"
    >
      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end mb-14 pb-10 border-b border-[#DDD6C8]">
          <div className="lg:col-span-7">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#E8451E] mb-3">
              Tres puertas, una misma base
            </p>
            <h2 className="font-editorial text-4xl sm:text-5xl font-medium tracking-[-0.03em] leading-[1.03] text-[#141210]">
              Elegí dónde empieza <em className="italic font-normal">tu uso.</em>
            </h2>
          </div>
          <p className="lg:col-span-5 text-base leading-relaxed text-[#5C564D]">
            Sin jerga técnica innecesaria ni rutas cruzadas. Entrás por tu objetivo y sumás módulos
            solo cuando te hacen falta.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 lg:gap-0 lg:divide-x lg:divide-[#DDD6C8]">
          {PATHS.map((path, idx) => (
            <article
              key={path.id}
              className={`flex flex-col justify-between ${
                idx === 0 ? 'lg:pr-10' : idx === 1 ? 'lg:px-10' : 'lg:pl-10'
              }`}
            >
              <div>
                <div className="flex items-baseline justify-between mb-6">
                  <span className="font-editorial italic text-5xl sm:text-6xl font-normal text-[#E8451E] leading-none">
                    {path.number}
                  </span>
                  <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#5C564D]">
                    {path.eyebrow}
                  </span>
                </div>

                <h3 className="font-editorial text-2xl sm:text-[1.85rem] font-medium tracking-tight leading-[1.12] text-[#141210] mb-3">
                  {path.title}
                </h3>
                <p className="text-sm sm:text-[15px] leading-relaxed text-[#5C564D] mb-6">
                  {path.summary}
                </p>

                <ul className="space-y-2.5 border-t border-[#DDD6C8] pt-5 mb-8">
                  {path.points.map((point) => (
                    <li key={point} className="flex items-start gap-2.5 text-sm text-[#2B2723]">
                      <span
                        className="mt-2 h-1.5 w-1.5 rounded-full bg-[#141210] shrink-0"
                        aria-hidden="true"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <Link
                  href={path.href}
                  onClick={() => onSelect?.(path.id)}
                  className="le-link-underline text-sm font-semibold text-[#141210] hover:text-[#E8451E] transition-colors"
                >
                  <span>{path.cta}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
