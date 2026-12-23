'use client';

import { useCallback, useEffect, useState } from 'react';
import { authenticatedFetch, buildApiUrl } from '@/lib/api';
import Link from 'next/link';
import { ArrowLeft, Building2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui';
import { LoadingSkeleton } from '@/components/dashboard/widgets/LoadingSkeleton';
import OrgEmissionsPanel from '@/components/dashboard/carbon/OrgEmissionsPanel';
import { useSubscription } from '@/hooks/useSubscription';
import ModulePaywall from '@/components/dashboard/ModulePaywall';

interface Organization {
  id: string;
  name?: string;
  [key: string]: unknown;
}

type LoadState = 'loading' | 'ready' | 'no-org' | 'error';

export default function CarbonActivitiesPage() {
  const { subscription, isLoading: subLoading } = useSubscription();
  const [state, setState] = useState<LoadState>('loading');
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);

  const org = organizations.find((o) => o.id === selectedOrgId) ?? organizations[0];

  const load = useCallback(async () => {
    setState('loading');
    try {
      const res = await authenticatedFetch(buildApiUrl('/api/v1/organizations'), {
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
      if (list.length === 0) {
        // Fallback: instituciones escolares se puentean a organizations
        // vía /api/v1/schools/institutions/mine (devuelve carbon_org_id).
        try {
          const schoolRes = await authenticatedFetch(
            buildApiUrl('/api/v1/schools/institutions/mine'),
            {
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(10000),
            }
          );
          if (schoolRes.ok) {
            const schoolJson = await schoolRes.json();
            const insts: Array<{ name?: string; carbon_org_id?: string }> =
              schoolJson?.institutions ?? [];
            const bridged = insts
              .filter((i) => i.carbon_org_id)
              .map((i) => ({ id: i.carbon_org_id as string, name: i.name }));
            setOrganizations(bridged);
            setSelectedOrgId((prev) => prev ?? bridged[0]?.id ?? null);
            setState(bridged.length > 0 ? 'ready' : 'no-org');
            return;
          }
        } catch {
          // cae al no-org honesto
        }
      }
      setOrganizations(list);
      setSelectedOrgId((prev) => prev ?? list[0]?.id ?? null);
      setState(list.length > 0 ? 'ready' : 'no-org');
    } catch {
      setState('error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (subLoading || state === 'loading') {
    return (
      <div className="space-y-6">
        <LoadingSkeleton cardsCount={3} hasHero={false} hasCharts={false} />
      </div>
    );
  }

  if (!subscription.hasActiveSubscription) {
    return <ModulePaywall moduleName="Carbon Enterprise Dashboard" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/dashboard/carbon">
            <Button variant="outline" size="sm">
              <ArrowLeft className="mr-2 h-4 w-4" aria-hidden />
              Carbon
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Emisiones de la organización
            </h1>
            <p className="text-sm text-slate-400">Inventario Scope 1/2/3, EACs y reporte ESRS E1</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden />
          Actualizar
        </Button>
      </div>

      {state === 'error' && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
          No se pudo verificar tu organización. Intentá de nuevo.
        </div>
      )}

      {state === 'no-org' && (
        <div className="rounded-2xl border border-slate-700 bg-slate-900/60 p-10 text-center space-y-3">
          <Building2 className="w-10 h-10 text-emerald-400 mx-auto" />
          <h2 className="text-lg font-semibold text-white">Vinculá tu organización</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            El inventario de emisiones y el reporte ESRS E1 se habilitan por organización.
          </p>
          <Link
            href="/onboarding/enterprise"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500 transition-colors"
          >
            Configurar organización
          </Link>
        </div>
      )}

      {state === 'ready' && org && (
        <div className="space-y-6">
          {organizations.length > 1 && (
            <div className="flex items-center gap-3">
              <label
                htmlFor="org-select"
                className="text-xs font-medium uppercase tracking-wider text-slate-400"
              >
                Organización
              </label>
              <select
                id="org-select"
                value={org.id}
                onChange={(e) => setSelectedOrgId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
              >
                {organizations.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name || o.id}
                  </option>
                ))}
              </select>
            </div>
          )}
          <OrgEmissionsPanel key={org.id} orgId={org.id} />
        </div>
      )}
    </div>
  );
}
