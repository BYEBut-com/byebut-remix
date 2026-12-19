'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ShieldCheck, Building2, Code2 } from 'lucide-react';
import {
  ChronosTabs,
  MagneticSurface,
  SpotlightBentoCard,
  ViewTransitionStage,
} from './MotionPrimitives';
import type { VerticalAtmosphereKey } from '@/lib/chronos-engine';

type IntentKey = 'family' | 'enterprise' | 'developer';

const INTENTS: Record<
  IntentKey,
  {
    label: string;
    vertical: VerticalAtmosphereKey;
    title: string;
    answer: string;
    bullets: string[];
    ctaLabel: string;
    ctaHref: string;
    accentBorder: string;
    accentBadge: string;
    accentDot: string;
    accentButton: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  family: {
    label: 'Para mi hogar',
    vertical: 'family',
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
    accentBadge: 'bg-emerald-500/10 text-emerald-300',
    accentDot: 'bg-emerald-400',
    accentButton: 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400',
    Icon: ShieldCheck,
  },
  enterprise: {
    label: 'Para mi empresa',
    vertical: 'enterprise',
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
    accentBadge: 'bg-cyan-500/10 text-cyan-300',
    accentDot: 'bg-cyan-400',
    accentButton: 'bg-cyan-500 text-zinc-950 hover:bg-cyan-400',
    Icon: Building2,
  },
  developer: {
    label: 'Para construir',
    vertical: 'developers',
    title: 'API de verificación determinista y automatización multi-agente',
    answer:
      'Ejecutá tareas con doble verificación (proposer ↔ verifiers) y descargá la traza de auditoría en JSON.',
    bullets: [
      'Endpoint directo: POST /api/v1/autonomous-rust/duo.',
      'Manifiesto multi-IA en GET /api/chronos/manifest y /llms-full.txt.',
      'Documentación y pruebas en /developers y /bench.',
    ],
    ctaLabel: 'Ver API & Developers',
    ctaHref: '/developers',
    accentBorder: 'border-indigo-500/30',
    accentBadge: 'bg-indigo-500/10 text-indigo-300',
    accentDot: 'bg-indigo-400',
    accentButton: 'bg-indigo-500 text-white hover:bg-indigo-400',
    Icon: Code2,
  },
};

const TAB_ITEMS = (Object.keys(INTENTS) as IntentKey[]).map((key) => ({
  id: key,
  label: INTENTS[key].label,
}));

export function IntentNavigator() {
  const [active, setActive] = useState<IntentKey>('family');
  const [direction, setDirection] = useState<'forward' | 'backward'>('forward');
  const current = INTENTS[active];
  const Icon = current.Icon;

  return (
    <section
      aria-label="Selector de intención"
      data-vertical={current.vertical}
      className="mx-auto my-12 max-w-5xl px-4 sm:px-0"
    >
      <SpotlightBentoCard
        vertical={current.vertical}
        className="rounded-2xl border-slate-800/80 bg-[#0B0F19]/90 p-6 shadow-2xl sm:p-8"
      >
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-[var(--chronos-accent)]">
                ¿Qué buscás resolver hoy?
              </p>
              <h2 className="mt-1 font-display text-xl font-semibold text-slate-50">
                Elegí tu objetivo y te mostramos el camino directo
              </h2>
            </div>

            <ChronosTabs
              items={TAB_ITEMS}
              value={active}
              ariaLabel="Seleccionar objetivo"
              useViewTransition
              onChange={(next, dir) => {
                setDirection(dir);
                setActive(next);
              }}
            />
          </div>

          <ViewTransitionStage stageKey={active} direction={direction}>
            <div
              role="tabpanel"
              className={`rounded-xl border ${current.accentBorder} bg-[#111827]/90 p-5 transition-colors duration-300 sm:p-6`}
            >
              <div className="flex items-start gap-4">
                <div className={`rounded-xl p-2.5 ${current.accentBadge}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="flex-1 space-y-3">
                  <h3 className="font-display text-base font-semibold text-slate-100">
                    {current.title}
                  </h3>
                  <p className="text-sm text-slate-300">{current.answer}</p>
                  <ul className="space-y-1.5 text-xs text-slate-400">
                    {current.bullets.map((b) => (
                      <li key={b} className="flex items-center gap-2">
                        <span className={`h-1.5 w-1.5 rounded-full ${current.accentDot}`} />
                        {b}
                      </li>
                    ))}
                  </ul>
                  <div className="pt-2">
                    <MagneticSurface>
                      <Link
                        href={current.ctaHref}
                        className={`chronos-sheen inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${current.accentButton}`}
                      >
                        {current.ctaLabel}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </MagneticSurface>
                  </div>
                </div>
              </div>
            </div>
          </ViewTransitionStage>
        </div>
      </SpotlightBentoCard>
    </section>
  );
}
