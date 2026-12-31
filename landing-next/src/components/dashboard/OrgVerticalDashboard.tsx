'use client';

import { useEffect, useState } from 'react';
import { Building2 } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';
import EnterpriseDashboardPanel from '@/components/dashboard/dashboard/EnterpriseDashboard';
import DataAnalyticsDashboardPanel from '@/components/dashboard/dashboard/DataAnalyticsDashboard';
import ESGDashboardPanel from '@/components/dashboard/dashboard/ESGDashboard';

/**
 * Hub de control para verticales basados en organizaciones (gobierno,
 * retail, oficina, salud). Reutiliza la infraestructura enterprise real:
 * organización → miembros → métricas → ESG. Cada vertical pasa su propio
 * encabezado; el contenido es el mismo modelo de datos verificable.
 */
export function OrgVerticalDashboard({ verticalLabel }: { verticalLabel: string }) {
  const [orgId, setOrgId] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'no-org' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await authenticatedFetch('/api/v1/organizations');
        if (!res.ok) {
          if (!cancelled) setState('error');
          return;
        }
        const json = await res.json();
        const list = Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json?.organizations)
            ? json.organizations
            : [];
        if (!cancelled) {
          if (list.length > 0) {
            setOrgId(list[0].id);
            setState('ready');
          } else {
            setState('no-org');
          }
        }
      } catch {
        if (!cancelled) setState('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (state === 'loading') {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="animate-spin motion-reduce:animate-none rounded-full h-10 w-10 border-b-2 border-[#059669]" />
      </div>
    );
  }

  if (state === 'error') {
    return (
      <div className="p-6 rounded-2xl bg-[var(--bb-bg-surface,#111827)] border border-[var(--bb-border-subtle,#1F2937)] text-center">
        <p className="text-sm text-slate-400">
          No se pudo verificar el estado de tu organización. Intentá de nuevo en unos segundos.
        </p>
      </div>
    );
  }

  if (state === 'no-org' || !orgId) {
    return (
      <div className="p-8 rounded-3xl bg-[var(--bb-bg-surface,#111827)] border border-[var(--bb-border-subtle,#1F2937)] text-center space-y-3">
        <Building2 className="w-10 h-10 text-[#0d9488] mx-auto" />
        <h2 className="text-lg font-semibold text-white">
          Vinculá tu organización para ver métricas reales
        </h2>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          El panel {verticalLabel} muestra bienestar, productividad, riesgo de burnout y reportes
          ESG por organización. Primero configurá tu institución.
        </p>
        <a
          href="/onboarding/enterprise"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#f97316] text-white text-sm font-semibold hover:bg-orange-600 transition-colors duration-[180ms] motion-reduce:transition-none"
        >
          Configurar organización
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <EnterpriseDashboardPanel organizationId={orgId} />
      <DataAnalyticsDashboardPanel organizationId={orgId} />
      <ESGDashboardPanel organizationId={orgId} />
    </div>
  );
}
