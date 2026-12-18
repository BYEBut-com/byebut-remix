'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Building2, RefreshCw, ArrowRight } from 'lucide-react';
import { LoadingSkeleton } from '@/components/dashboard/widgets/LoadingSkeleton';
import EnterpriseDashboardPanel from '@/components/dashboard/dashboard/EnterpriseDashboard';
import ESGDashboardPanel from '@/components/dashboard/dashboard/ESGDashboard';
import DataAnalyticsDashboardPanel from '@/components/dashboard/dashboard/DataAnalyticsDashboard';
import OrganizationSynchronyPanel from '@/components/dashboard/dashboard/OrganizationSynchronyPanel';
import { ForecastPanel } from '@/components/tasacion/ForecastPanel';
import { ComplianceDisclaimer } from '@/components/legal/ComplianceDisclaimer';

interface Organization {
  id: string;
  name?: string;
  [key: string]: unknown;
}

type LoadState = 'loading' | 'ready' | 'no-org' | 'error';

export default function EnterpriseDashboard() {
  const [state, setState] = useState<LoadState>('loading');
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [activeTab, setActiveTab] = useState<'overview' | 'teams' | 'esg' | 'analytics'>(
    'overview'
  );

  const load = useCallback(async () => {
    setState('loading');
    try {
      const res = await fetch('/api/v1/organizations', {
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        setState('error');
        return;
      }
      const json = await res.json();
      const list: Organization[] = Array.isArray(json?.data)
        ? json.data
        : Array.isArray(json?.organizations)
          ? json.organizations
          : [];
      setOrganizations(list);
      setState(list.length > 0 ? 'ready' : 'no-org');
    } catch {
      setState('error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (state === 'loading') {
    return (
      <div className="max-w-7xl mx-auto p-6">
        <LoadingSkeleton cardsCount={4} hasHero={true} hasCharts={false} />
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-16">
      {/* ── Header ────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-white">
              {organizations[0]?.name ?? 'Panel de Empresas'}
            </h1>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400 border border-cyan-800/40">
              Sector: Corporativo
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Bienestar digital de equipos, prevención del desgaste laboral y gestión de puestos de
            trabajo
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => void load()}
            className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-700 transition-colors"
            title="Refrescar métricas"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {state === 'error' && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
          No se pudo verificar el estado de tu organización. Intentá de nuevo en unos segundos.
        </div>
      )}

      {state === 'no-org' && (
        <div className="p-8 rounded-3xl bg-slate-900/60 border border-slate-800 text-center space-y-3">
          <Building2 className="w-10 h-10 text-cyan-400 mx-auto" />
          <h2 className="text-lg font-semibold text-white">
            Vinculá tu organización para ver métricas reales
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            El panel enterprise muestra bienestar laboral, riesgo de burnout, reportes ESG y ahorro
            energético por organización. Primero configurá tu empresa.
          </p>
          <Link
            href="/onboarding/enterprise"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 text-sm font-semibold hover:bg-cyan-400 transition-colors"
          >
            Configurar organización
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      )}

      {state === 'ready' && organizations.length > 0 && (
        <div className="p-6 rounded-3xl bg-slate-900/60 border border-slate-800">
          <h2 className="text-base font-semibold text-white mb-2">Organizaciones</h2>
          <ul className="space-y-2">
            {organizations.map((org) => (
              <li
                key={org.id}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-950/60 border border-slate-800/80"
              >
                <span className="text-sm text-white">{org.name ?? org.id}</span>
                <span className="flex items-center gap-4">
                  <Link
                    href={`/dashboard/enterprise/employees`}
                    className="text-xs font-semibold text-cyan-400 hover:text-cyan-300"
                  >
                    Empleados →
                  </Link>
                  <Link
                    href={`/dashboard/carbon/activities`}
                    className="text-xs font-semibold text-emerald-400 hover:text-emerald-300"
                  >
                    Huella de carbono →
                  </Link>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-slate-500">
            Las métricas de bienestar, burnout y ESG se habilitan por organización.
          </p>
        </div>
      )}

      {state === 'ready' && organizations.length > 0 && (
        <div className="space-y-8">
          <EnterpriseDashboardPanel organizationId={organizations[0]?.id} />
          <DataAnalyticsDashboardPanel organizationId={organizations[0]?.id} />
          <ForecastPanel
            domain="Economics"
            title="Proyección económica del negocio"
            orgId={organizations[0]?.id}
          />
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <ESGDashboardPanel organizationId={organizations[0]?.id} />
            <OrganizationSynchronyPanel />
          </div>
        </div>
      )}
      <ComplianceDisclaimer vertical="Enterprise" />
    </div>
  );
}
