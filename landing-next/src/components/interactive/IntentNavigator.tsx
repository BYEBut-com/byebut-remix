'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ShieldCheck, Building2, Code2 } from 'lucide-react';

type IntentKey = 'family' | 'enterprise' | 'developer';

const INTENTS: Record<
  IntentKey,
  {
    label: string;
    title: string;
    answer: string;
    bullets: string[];
    ctaLabel: string;
    ctaHref: string;
    accentBorder: string;
    accentBadge: string;
    accentButton: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  family: {
    label: 'Para mi hogar',
    title: 'Control de horarios, dispositivos conectados y Puntos Eco',
    answer:
      'Conectás tus equipos Windows, Smart TV y móvil en menos de 3 minutos. Sin configuraciones técnicas.',
    bullets: [
      'Límites horarios y pausas activas desde la web.',
      'Instalador Windows (.exe) guiado en 3 pasos.',
      'Recompensas en Puntos Eco por uso responsable.',
    ],
    ctaLabel: 'Empezar gratis (Hogar)',
    ctaHref: '/signup?vertical=family',
    accentBorder: 'border-emerald-500/30',
    accentBadge: 'bg-emerald-500/10 text-emerald-400',
    accentButton: 'bg-emerald-600 hover:bg-emerald-500',
    Icon: ShieldCheck,
  },
  enterprise: {
    label: 'Para mi empresa',
    title: 'Flota conectada, ahorro energético y certificados ESG auditados',
    answer:
      'Medí el consumo real de tus equipos, aplicá políticas por sede y descargá certificados verificables.',
    bullets: [
      'Dashboard unificado para oficinas, retail, salud o escuelas.',
      'Auditoría determinista con Duo Engine antes de certificar.',
      'Reportes ESG listos para compliance.',
    ],
    ctaLabel: 'Ir al onboarding Enterprise',
    ctaHref: '/onboarding/enterprise',
    accentBorder: 'border-cyan-500/30',
    accentBadge: 'bg-cyan-500/10 text-cyan-400',
    accentButton: 'bg-cyan-600 hover:bg-cyan-500',
    Icon: Building2,
  },
  developer: {
    label: 'Para construir',
    title: 'API de verificación determinista y automatización multi-agente',
    answer:
      'Ejecutá tareas con doble verificación (proposer ↔ verifiers) y descargá la traza de auditoría en JSON.',
    bullets: [
      'Endpoint directo: POST /api/v1/autonomous-rust/duo.',
      'Certificados verificables por ejecución.',
      'Documentación y pruebas en /developers.',
    ],
    ctaLabel: 'Ver API & Developers',
    ctaHref: '/developers',
    accentBorder: 'border-indigo-500/30',
    accentBadge: 'bg-indigo-500/10 text-indigo-400',
    accentButton: 'bg-indigo-600 hover:bg-indigo-500',
    Icon: Code2,
  },
};

export function IntentNavigator() {
  const [active, setActive] = useState<IntentKey>('family');
  const current = INTENTS[active];
  const Icon = current.Icon;

  return (
    <section
      aria-label="Selector de intención"
      className="mx-auto my-12 max-w-5xl rounded-2xl border border-slate-800 bg-[#0B0F19]/90 p-6 shadow-xl sm:p-8"
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-emerald-400">
              ¿Qué buscás resolver hoy?
            </p>
            <h2 className="mt-1 text-xl font-semibold text-slate-50">
              Elegí tu objetivo y te mostramos el camino directo
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            {(Object.keys(INTENTS) as IntentKey[]).map((key) => {
              const isSelected = active === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActive(key)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                    isSelected
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600 hover:text-white'
                  }`}
                >
                  {INTENTS[key].label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          className={`rounded-xl border ${current.accentBorder} bg-[#111827] p-5 transition-colors duration-300 sm:p-6`}
        >
          <div className="flex items-start gap-3">
            <div className={`rounded-lg p-2 ${current.accentBadge}`}>
              <Icon className="h-5 w-5" />
            </div>
            <div className="flex-1 space-y-3">
              <h3 className="text-base font-semibold text-slate-100">{current.title}</h3>
              <p className="text-sm text-slate-300">{current.answer}</p>
              <ul className="space-y-1.5 text-xs text-slate-400">
                {current.bullets.map((b) => (
                  <li key={b} className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    {b}
                  </li>
                ))}
              </ul>
              <div className="pt-2">
                <Link
                  href={current.ctaHref}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium text-white transition-colors ${current.accentButton}`}
                >
                  {current.ctaLabel}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
