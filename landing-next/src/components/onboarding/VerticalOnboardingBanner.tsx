'use client';

import React from 'react';
import { Monitor, Smartphone, Tv, Globe, Download } from 'lucide-react';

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

  return (
    <div className="mb-6 rounded-xl border border-emerald-500/30 bg-slate-900/80 p-5 text-slate-200">
      <div className="flex flex-col gap-3">
        <div>
          <span className="inline-block rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
            Vertical seleccionada: {spec.title}
          </span>
          <p className="mt-2 text-sm text-slate-300">{spec.summary}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400">Plataformas compatibles:</span>
          {spec.platforms.map((p) => {
            const { label, Icon } = PLATFORM_BADGES[p];
            return (
              <span
                key={p}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs text-slate-200"
              >
                <Icon className="h-3.5 w-3.5 text-emerald-400" />
                {label}
              </span>
            );
          })}
        </div>

        <p className="text-xs text-slate-400">
          <strong className="text-slate-200">Al terminar este paso:</strong> {spec.dashboardPreview}
        </p>

        {spec.platforms.includes('desktop') && (
          <div className="mt-2 flex flex-col gap-2 rounded-lg border border-slate-700/80 bg-slate-950/60 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs text-slate-300">
              <p className="font-medium text-slate-100">
                Agente Windows (.exe) — flujo en 3 pasos:
              </p>
              <p className="mt-0.5 text-slate-400">
                1. Descargá el instalador → 2. Ejecutalo e iniciá sesión con tu cuenta → 3. El
                equipo aparece en tu dashboard.
              </p>
            </div>
            <a
              href="/api/download/agent/windows"
              download="ByeButAgent-Setup.exe"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
            >
              <Download className="h-3.5 w-3.5" />
              Descargar .exe
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
