'use client';

import React from 'react';
import { Monitor, Smartphone, Tv, Globe, Download, Sparkles } from 'lucide-react';
import { MagneticSurface, SpotlightBentoCard } from '@/components/interactive/MotionPrimitives';
import { getAtmosphere, type VerticalAtmosphereKey } from '@/lib/chronos-engine';

export type OnboardingVerticalKey =
  | 'family'
  | 'enterprise'
  | 'school'
  | 'government'
  | 'healthcare'
  | 'retail'
  | 'office'
  | 'eco-timing';

interface VerticalSpec {
  title: string;
  summary: string;
  platforms: Array<'web' | 'desktop' | 'tv' | 'mobile'>;
  dashboardPreview: string;
}

const VERTICAL_SPECS: Record<OnboardingVerticalKey, VerticalSpec> = {
  family: {
    title: 'Cuenta Familiar',
    summary:
      'Control de horarios, protección de menores, chat familiar y Puntos Eco en un solo lugar.',
    platforms: ['web', 'desktop', 'tv', 'mobile'],
    dashboardPreview:
      'Verás dispositivos vinculados, límites horarios, chat familiar y tu saldo de Puntos Eco.',
  },
  enterprise: {
    title: 'Cuenta Enterprise',
    summary:
      'Gestión de flotas corporativas, políticas de uso, eficiencia energética y certificados ESG.',
    platforms: ['web', 'desktop', 'tv'],
    dashboardPreview:
      'Verás métricas de flota, ahorro de CO₂, auditorías Dúo y reportes ESG descargables.',
  },
  school: {
    title: 'Institución Educativa',
    summary: 'Aulas conectadas, control de dispositivos escolares y métricas de uso responsable.',
    platforms: ['web', 'desktop', 'tv'],
    dashboardPreview: 'Verás aulas activas, dispositivos por turno y alertas de uso.',
  },
  government: {
    title: 'Sector Público',
    summary:
      'Trazabilidad energética, cumplimiento normativo y auditoría determinista de procesos.',
    platforms: ['web', 'desktop'],
    dashboardPreview:
      'Verás indicadores de cumplimiento, consumo por dependencia y reportes auditables.',
  },
  healthcare: {
    title: 'Salud & Clínicas',
    summary: 'Continuidad operativa de equipos, control de terminales y trazabilidad de auditoría.',
    platforms: ['web', 'desktop', 'tv'],
    dashboardPreview: 'Verás estado de terminales críticas, alertas y registros de verificación.',
  },
  retail: {
    title: 'Retail & Comercios',
    summary: 'Pantallas comerciales, puntos de venta y optimización energética por sucursal.',
    platforms: ['web', 'desktop', 'tv'],
    dashboardPreview: 'Verás sucursales activas, pantallas conectadas y consumo por horario.',
  },
  office: {
    title: 'Oficinas & Coworking',
    summary: 'Automatización de puestos de trabajo, apagado inteligente y métricas de ahorro.',
    platforms: ['web', 'desktop'],
    dashboardPreview: 'Verás puestos activos, reglas de ahorro y reportes mensuales.',
  },
  'eco-timing': {
    title: 'Eco-Timing & Juego Responsable',
    summary: 'Límites de tiempo/gasto en UYU, pausas activas y control de sesiones.',
    platforms: ['web', 'mobile'],
    dashboardPreview: 'Verás tus límites activos, historial de sesiones y herramientas de pausa.',
  },
};

const PLATFORM_BADGES: Record<
  'web' | 'desktop' | 'tv' | 'mobile',
  { label: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  web: { label: 'Dashboard Web', Icon: Globe },
  desktop: { label: 'Laptop / PC', Icon: Monitor },
  tv: { label: 'Smart TV', Icon: Tv },
  mobile: { label: 'Móvil', Icon: Smartphone },
};

export function VerticalOnboardingBanner({ vertical }: { vertical: OnboardingVerticalKey }) {
  const spec = VERTICAL_SPECS[vertical];
  const atm = getAtmosphere(vertical as VerticalAtmosphereKey);

  return (
    <SpotlightBentoCard
      vertical={vertical}
      className="chronos-rise mb-6 rounded-2xl border-white/10 bg-slate-950/75 p-5 text-slate-200 sm:p-6"
    >
      <div className="flex flex-col gap-3.5">
        <div>
          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium"
            style={{
              borderColor: `rgba(${atm.accentRgb}, 0.35)`,
              backgroundColor: `rgba(${atm.accentRgb}, 0.12)`,
              color: atm.accentHex,
            }}
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Vertical seleccionada: {spec.title}
          </span>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-200">{spec.summary}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400">Plataformas compatibles:</span>
          {spec.platforms.map((p) => {
            const { label, Icon } = PLATFORM_BADGES[p];
            return (
              <span
                key={p}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-900/80 px-2.5 py-1 text-xs text-slate-200 transition-colors hover:border-white/25"
              >
                <Icon className="h-3.5 w-3.5 text-[var(--chronos-accent)]" aria-hidden="true" />
                {label}
              </span>
            );
          })}
        </div>

        <p className="text-xs text-slate-400">
          <strong className="text-slate-100">Al terminar este paso:</strong> {spec.dashboardPreview}
        </p>

        {spec.platforms.includes('desktop') && (
          <div className="mt-1 flex flex-col gap-3 rounded-xl border border-white/10 bg-black/40 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-slate-300">
              <p className="font-medium text-slate-100">
                Agente Windows (.exe) — flujo en 3 pasos:
              </p>
              <p className="mt-0.5 text-slate-400">
                1. Descargá el instalador → 2. Ejecutalo e iniciá sesión con tu cuenta → 3. El
                equipo aparece en tu dashboard.
              </p>
            </div>
            <MagneticSurface>
              <a
                href="/api/download/agent/windows"
                download="ByeButAgent-Setup.exe"
                className="chronos-sheen inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-zinc-950 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                style={{ backgroundColor: atm.accentHex }}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Descargar .exe
              </a>
            </MagneticSurface>
          </div>
        )}
      </div>
    </SpotlightBentoCard>
  );
}
