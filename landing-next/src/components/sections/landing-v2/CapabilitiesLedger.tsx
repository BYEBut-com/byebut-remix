'use client';

/**
 * CapabilitiesLedger — Los 5 motores reales del ecosistema presentados como
 * índice editorial interactivo sobre banda obsidiana (#0F0E0D).
 * Cero métricas/porcentajes inventados (AGENTS.md §4.0b).
 */

import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';

interface CapabilityRow {
  index: string;
  name: string;
  surface: string;
  summary: string;
  detail: string;
  href: string;
}

const CAPABILITIES: CapabilityRow[] = [
  {
    index: '01',
    name: 'IA en tu dispositivo',
    surface: 'Procesamiento local',
    summary: 'Consultas resueltas según configuración sin enviar cada dato afuera.',
    detail:
      'El motor local permite ejecutar tareas puntuales en el equipo cuando el módulo está configurado en ese modo, reduciendo dependencia innecesaria de nube.',
    href: '/developers',
  },
  {
    index: '02',
    name: 'Motor de reglas',
    surface: 'Automatización',
    summary: 'Horarios, límites y pausas que ordenan dispositivos sin microgestión.',
    detail:
      'Definís reglas claras visibles para quienes usan el dispositivo: bloques de concentración, horarios de descanso y acciones automáticas.',
    href: '/signup',
  },
  {
    index: '03',
    name: 'Medición energética y CO₂',
    surface: 'Sostenibilidad',
    summary: 'Estimaciones visibles a partir de los datos ingresados en cada módulo.',
    detail:
      'Explorá calculadoras de ROI energético, metodología BEDS y reportes de huella digital sin confundir estimaciones con certificaciones externas.',
    href: '/roi',
  },
  {
    index: '04',
    name: 'Seguridad integrada',
    surface: 'Protección',
    summary: 'Vigilancia y reglas de control incluidas en el propio ecosistema.',
    detail:
      'Postura de seguridad documentada y accesible para revisar el alcance real antes de adoptar módulos en casa o en una organización.',
    href: '/security',
  },
  {
    index: '05',
    name: 'Envelope criptográfico',
    surface: 'Privacidad',
    summary: 'Cifrado orientado a proteger credenciales y datos sensibles por módulo.',
    detail:
      'La forma exacta en que se almacenan y protegen los datos varía según el modo elegido (local, híbrido o nube) y las políticas de cada espacio.',
    href: '/privacy',
  },
];

export function CapabilitiesLedger() {
  const [activeIdx, setActiveIdx] = useState<number>(0);

  return (
    <section className="le-band-obsidian relative py-20 sm:py-28 border-b border-[#2A2622]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end mb-14">
          <div className="lg:col-span-7">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#B8F53C] mb-3">
              Lo que corre por debajo
            </p>
            <h2 className="font-editorial text-4xl sm:text-5xl font-medium tracking-[-0.03em] leading-[1.03] text-[#F6F3EC]">
              Motores pensados para tu{' '}
              <em className="italic font-normal text-[#E8451E]">billetera y tu calma.</em>
            </h2>
          </div>
          <p className="lg:col-span-5 text-sm sm:text-base leading-relaxed text-[#B0A89C]">
            Cada fila corresponde a una capacidad real del ecosistema. Sin siglas oscuras, sin
            promesas porcentuales sin medir.
          </p>
        </div>

        <div className="border-t border-[#2A2622] divide-y divide-[#2A2622]">
          {CAPABILITIES.map((cap, idx) => {
            const isOpen = activeIdx === idx;
            return (
              <div
                key={cap.index}
                className={`transition-colors ${isOpen ? 'bg-[#171513]' : 'hover:bg-[#171513]/60'}`}
              >
                <button
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  aria-expanded={isOpen}
                  className="w-full text-left px-4 sm:px-6 py-6 sm:py-7 grid grid-cols-12 gap-4 items-center"
                >
                  <span
                    className={`col-span-2 sm:col-span-1 font-mono text-xs ${
                      isOpen ? 'text-[#B8F53C]' : 'text-[#8C8478]'
                    }`}
                  >
                    {cap.index}
                  </span>
                  <span className="col-span-10 sm:col-span-4 font-editorial text-2xl sm:text-[1.75rem] font-medium tracking-tight text-[#F6F3EC]">
                    {cap.name}
                  </span>
                  <span className="col-span-12 sm:col-span-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#B0A89C] sm:text-left">
                    {cap.surface}
                  </span>
                  <span className="col-span-12 sm:col-span-5 text-sm text-[#B0A89C] leading-relaxed">
                    {cap.summary}
                  </span>
                </button>

                {isOpen && (
                  <div className="px-4 sm:px-6 pb-7 grid grid-cols-12 gap-4">
                    <div className="hidden sm:block sm:col-span-1" aria-hidden="true" />
                    <div className="col-span-12 sm:col-span-8 text-sm sm:text-[15px] leading-relaxed text-[#E3DDD2]">
                      {cap.detail}
                    </div>
                    <div className="col-span-12 sm:col-span-3 flex sm:justify-end items-end">
                      <Link
                        href={cap.href}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#B8F53C] hover:text-[#F6F3EC] transition-colors"
                      >
                        <span>Explorar</span>
                        <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
