'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  Coins,
  Factory,
  Globe2,
  KeyRound,
  Leaf,
  LineChart,
  Package,
  RefreshCw,
  ShoppingCart,
  Sprout,
  Store,
  User,
  Zap,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';
import { ForecastPanel } from '@/components/tasacion/ForecastPanel';
import OrgEmissionsPanel from '@/components/dashboard/carbon/OrgEmissionsPanel';
import CarbonProductsPanel from '@/components/carbon/CarbonProductsPanel';
import CarbonMarketplacePanel from '@/components/carbon/CarbonMarketplacePanel';
import CarbonCredentialsPanel from '@/components/carbon/CarbonCredentialsPanel';

// ─── Tipos ───────────────────────────────────────────────────────────────────

interface OrganizationOption {
  id: string;
  name: string;
}

interface OrgReport {
  organization_id: string;
  period: { start: string; end: string };
  members_instrumented: number;
  scopes_gross_tCO2e: {
    scope_1: { covered: boolean; value: number };
    scope_2: {
      covered: boolean;
      location_based_tCO2e: number;
      market_based_tCO2e: number | null;
      grid_region: string;
      eac_covered_kwh: number;
      note?: string;
    };
    scope_3: { covered: boolean; value: number };
  };
  scopes_avoided: { scope_2_device_telemetry_tCO2e: number; note: string };
  mitigation: { credits_retired_tCO2e: number; earned_credits_period: number };
  eacs: { registered_mwh: number; applied_kwh: number };
}

interface OrgMetrics {
  total_energy_saved_kwh?: number;
  total_co2_saved_tonnes?: number;
  total_credits_issued?: number;
  active_credits?: number;
  device_count?: number;
  monetary_value_usd?: number;
  total_value_usd?: number;
  certification_level?: string;
}

interface MarketplaceBalance {
  balance_credits: number;
  orders: Array<{ id: string; status: string; credits_purchased: number; total_usd: number }>;
}

interface MarketplaceStats {
  active_listings_count?: number;
  total_claimed_co2_offset_tonnes?: number;
  average_asking_price_per_credit?: number;
  settlement_available?: boolean;
  storage_scope?: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function errorMessage(response: Response): Promise<string> {
  const payload: unknown = await response.json().catch(() => null);
  if (isRecord(payload)) {
    if (typeof payload.message === 'string') return payload.message;
    if (typeof payload.error === 'string') return payload.error;
  }
  return `La solicitud falló (HTTP ${response.status})`;
}

const fmtT = (t: number) =>
  `${t.toLocaleString('es-AR', { maximumFractionDigits: 2 })} t CO₂e`;

const TABS = [
  { id: 'resumen', label: 'Resumen', icon: LineChart },
  { id: 'organizacion', label: 'Organización', icon: Factory },
  { id: 'productos', label: 'Productos', icon: Package },
  { id: 'mercado', label: 'Mercado', icon: Store },
  { id: 'api', label: 'API y credenciales', icon: KeyRound },
] as const;

type TabId = (typeof TABS)[number]['id'];

// ─── Componente principal ────────────────────────────────────────────────────

export function CarbonHubDashboard() {
  const [organizations, setOrganizations] = useState<OrganizationOption[]>([]);
  const [organizationId, setOrganizationId] = useState('');
  const [orgLoading, setOrgLoading] = useState(true);
  const [tab, setTab] = useState<TabId>('resumen');
  const [reloadKey, setReloadKey] = useState(0);

  // ── Carga de organizaciones (mismo patrón que AgroHubDashboard) ──
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await authenticatedFetch('/api/v1/organizations', {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(await errorMessage(response));
        const payload: unknown = await response.json();
        const raw = isRecord(payload)
          ? Array.isArray(payload.data)
            ? payload.data
            : payload.organizations
          : null;
        if (!Array.isArray(raw)) throw new Error('Formato de organizaciones inválido');
        const parsed = raw
          .map((o): OrganizationOption | null =>
            isRecord(o) && typeof o.id === 'string'
              ? { id: o.id, name: typeof o.name === 'string' ? o.name : o.id }
              : null
          )
          .filter((o): o is OrganizationOption => o !== null);
        setOrganizations(parsed);
        setOrganizationId((current) =>
          parsed.some((o) => o.id === current) ? current : parsed.length === 1 ? parsed[0].id : ''
        );
      } catch {
        // sin organizaciones → estado vacío honesto más abajo
      } finally {
        if (!controller.signal.aborted) setOrgLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, []);

  const hasOrg = organizationId.length > 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 lg:flex-row lg:items-center">
        <div>
          <div className="mb-1 flex items-center gap-2 text-emerald-400">
            <Leaf className="h-5 w-5" />
            <span className="text-sm font-medium">Carbon Hub</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Carbono</h1>
          <p className="mt-1 text-sm text-slate-400">
            Inventario de emisiones, huella de producto, créditos y monetización por organización.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="carbon-organization" className="text-sm text-slate-400">
            Organización
          </label>
          <select
            id="carbon-organization"
            value={organizationId}
            onChange={(e) => {
              setOrganizationId(e.target.value);
              setReloadKey((k) => k + 1);
            }}
            disabled={orgLoading || organizations.length === 0}
            className="max-w-xs rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-60"
          >
            <option value="">
              {orgLoading
                ? 'Cargando organizaciones…'
                : organizations.length === 0
                  ? 'Sin organizaciones'
                  : 'Elegí una organización'}
            </option>
            {organizations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            disabled={!hasOrg}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className="h-4 w-4" />
            Actualizar
          </button>
        </div>
      </header>

      {!orgLoading && organizations.length === 0 && (
        <div className="rounded-2xl border border-slate-700 bg-slate-900/60 p-10 text-center space-y-3">
          <Leaf className="mx-auto h-10 w-10 text-emerald-400" />
          <h2 className="text-lg font-semibold text-white">Vinculá tu organización</h2>
          <p className="mx-auto max-w-md text-sm text-slate-400">
            El panel de carbono trabaja sobre una organización (escuela, empresa, ONG). Creá una
            desde el onboarding empresarial o vinculá una institución escolar.
          </p>
          <Link
            href="/onboarding/enterprise"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-500"
          >
            Configurar organización
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      {organizations.length > 1 && !hasOrg && !orgLoading && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300">
          Tenés varias organizaciones — elegí una en el selector de arriba para ver sus datos.
        </div>
      )}

      {hasOrg && (
        <>
          {/* Tabs */}
          <nav className="flex flex-wrap gap-2" aria-label="Secciones de carbono">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                  tab === id
                    ? 'bg-emerald-600 text-white'
                    : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </nav>

          {tab === 'resumen' && (
            <ResumenTab key={reloadKey} orgId={organizationId} />
          )}
          {tab === 'organizacion' && (
            <OrgEmissionsPanel key={`org-${reloadKey}`} orgId={organizationId} />
          )}
          {tab === 'productos' && (
            <CarbonProductsPanel key={`prod-${reloadKey}`} orgId={organizationId} />
          )}
          {tab === 'mercado' && (
            <CarbonMarketplacePanel key={`mkt-${reloadKey}`} orgId={organizationId} />
          )}
          {tab === 'api' && (
            <CarbonCredentialsPanel key={`api-${reloadKey}`} orgId={organizationId} />
          )}
        </>
      )}
    </div>
  );
}

// ─── Tab Resumen ─────────────────────────────────────────────────────────────

function ResumenTab({ orgId }: { orgId: string }) {
  const [report, setReport] = useState<OrgReport | null>(null);
  const [metrics, setMetrics] = useState<OrgMetrics | null>(null);
  const [balance, setBalance] = useState<MarketplaceBalance | null>(null);
  const [marketStats, setMarketStats] = useState<MarketplaceStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const results = await Promise.allSettled([
      authenticatedFetch(`/api/v1/carbon/org/${orgId}/report`),
      authenticatedFetch(`/api/v1/carbon/organization/${orgId}?period=month`),
      authenticatedFetch('/api/v1/carbon-marketplace/balance'),
      authenticatedFetch('/api/v1/carbon-marketplace/stats'),
    ]);

    const [reportRes, metricsRes, balanceRes, statsRes] = results;

    if (reportRes.status === 'fulfilled' && reportRes.value.ok) {
      setReport((await reportRes.value.json()) as OrgReport);
    } else {
      setReport(null);
    }
    if (metricsRes.status === 'fulfilled' && metricsRes.value.ok) {
      setMetrics((await metricsRes.value.json()) as OrgMetrics);
    } else {
      setMetrics(null);
    }
    if (balanceRes.status === 'fulfilled' && balanceRes.value.ok) {
      setBalance((await balanceRes.value.json()) as MarketplaceBalance);
    } else {
      setBalance(null);
    }
    if (statsRes.status === 'fulfilled' && statsRes.value.ok) {
      setMarketStats((await statsRes.value.json()) as MarketplaceStats);
    } else {
      setMarketStats(null);
    }

    const allFailed = results.every((r) => r.status === 'rejected');
    if (allFailed) setError('No se pudo cargar el resumen de la organización.');
    setLoading(false);
  }, [orgId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-800/60" />
        ))}
      </div>
    );
  }

  const scopes = report?.scopes_gross_tCO2e;
  const scopeCards = scopes
    ? [
        {
          label: 'Scope 1 · Directas',
          value: scopes.scope_1.covered ? fmtT(scopes.scope_1.value) : 'Sin cobertura',
          sub: 'Combustión propia, flota, refrigerantes',
        },
        {
          label: 'Scope 2 · Energía',
          value: scopes.scope_2.covered
            ? `${fmtT(scopes.scope_2.location_based_tCO2e)} loc.`
            : 'Sin cobertura',
          sub: scopes.scope_2.covered
            ? `Market-based: ${scopes.scope_2.market_based_tCO2e != null ? fmtT(scopes.scope_2.market_based_tCO2e) : '—'} · ${scopes.scope_2.grid_region}`
            : 'Grid/ nube comprada',
        },
        {
          label: 'Scope 3 · Cadena de valor',
          value: scopes.scope_3.covered ? fmtT(scopes.scope_3.value) : 'Sin cobertura',
          sub: 'Compras, movilidad, nube',
        },
        {
          label: 'CO₂ evitado (telemetría)',
          value: fmtT(report?.scopes_avoided.scope_2_device_telemetry_tCO2e ?? 0),
          sub: report?.scopes_avoided.note ?? 'Dispositivos monitoreados',
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300">
          {error}
        </div>
      )}

      {/* KPIs principales */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          icon={Leaf}
          label="CO₂ evitado del período"
          value={
            metrics?.total_co2_saved_tonnes != null
              ? `${metrics.total_co2_saved_tonnes.toLocaleString('es-AR', { maximumFractionDigits: 2 })} t`
              : report?.scopes_avoided.scope_2_device_telemetry_tCO2e != null
                ? fmtT(report.scopes_avoided.scope_2_device_telemetry_tCO2e)
                : '—'
          }
          sub="Ahorro medido por telemetría de dispositivos"
        />
        <KpiCard
          icon={Zap}
          label="Energía ahorrada"
          value={
            metrics?.total_energy_saved_kwh != null
              ? `${metrics.total_energy_saved_kwh.toLocaleString('es-AR')} kWh`
              : '—'
          }
          sub="Mes en curso"
        />
        <KpiCard
          icon={Award}
          label="Créditos retirados"
          value={
            report?.mitigation.credits_retired_tCO2e != null
              ? fmtT(report.mitigation.credits_retired_tCO2e)
              : '—'
          }
          sub={`${report?.mitigation.earned_credits_period ?? 0} ganados en el período`}
        />
        <KpiCard
          icon={Coins}
          label="Balance en el marketplace"
          value={balance ? `${balance.balance_credits} créditos` : '—'}
          sub={`${balance?.orders?.length ?? 0} órdenes registradas`}
        />
      </div>

      {/* Scopes GHG */}
      {scopeCards.length > 0 && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                Inventario de emisiones (últimos 12 meses)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {report?.members_instrumented ?? 0} miembros instrumentados · metodología GHG
                Protocol declarada, sin estimaciones inventadas
              </p>
            </div>
            <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
              {report?.eacs.registered_mwh ?? 0} MWh en EACs
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {scopeCards.map((s) => (
              <div
                key={s.label}
                className="rounded-xl border border-slate-800 bg-slate-950/60 p-4"
              >
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                  {s.label}
                </p>
                <p className="mt-1 text-xl font-bold text-white">{s.value}</p>
                <p className="mt-1 text-[11px] leading-snug text-slate-500">{s.sub}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Accesos rápidos */}
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <QuickLink
          href="/dashboard/carbon/consumer"
          icon={User}
          title="Mi impacto personal"
          desc="CO₂ ahorrado por tus dispositivos, logros y eco-puntos"
        />
        <QuickLink
          href="/dashboard/esg-certificates"
          icon={Globe2}
          title="Certificados ESG"
          desc="Anclajes verificables de tu huella de carbono"
        />
        <QuickLink
          href="/dashboard/nft"
          icon={Sprout}
          title="Créditos NFT"
          desc="Collectibles de carbono con yield y mercado secundario"
        />
        <QuickLink
          href="/pricing"
          icon={ShoppingCart}
          title="Planes y monetización"
          desc="Carbon API B2B, suscripciones y créditos"
        />
      </section>

      {/* Estado del marketplace */}
      {marketStats && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
            Mercado de créditos
          </h2>
          <div className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-sm text-slate-300">
            <span>
              <strong className="text-white">{marketStats.active_listings_count ?? 0}</strong>{' '}
              listings activos
            </span>
            <span>
              <strong className="text-white">
                {(marketStats.total_claimed_co2_offset_tonnes ?? 0).toLocaleString('es-AR', {
                  maximumFractionDigits: 1,
                })}{' '}
                t
              </strong>{' '}
              CO₂e ofrecido
            </span>
            <span>
              Precio medio:{' '}
              <strong className="text-white">
                USD {marketStats.average_asking_price_per_credit?.toFixed(2) ?? '—'}
              </strong>{' '}
              / crédito
            </span>
            {marketStats.settlement_available === false && (
              <span className="text-amber-400/90">
                Checkout habilitado vía Mercado Pago en la pestaña Mercado
              </span>
            )}
          </div>
        </section>
      )}

      {/* Proyección de generación y costos energéticos (tasación) */}
      <ForecastPanel domain="EnergySystems" title="Proyección de generación y costos energéticos" />
    </div>
  );
}

function KpiCard({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: typeof Leaf;
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex items-center gap-2 text-emerald-400">
        <Icon className="h-4 w-4" />
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
          {label}
        </span>
      </div>
      <p className="mt-2 text-2xl font-bold text-white">{value}</p>
      <p className="mt-1 text-[11px] leading-snug text-slate-500">{sub}</p>
    </div>
  );
}

function QuickLink({
  href,
  icon: Icon,
  title,
  desc,
}: {
  href: string;
  icon: typeof Leaf;
  title: string;
  desc: string;
}) {
  return (
    <Link
      href={href}
      className="group rounded-2xl border border-slate-800 bg-slate-900/60 p-4 transition-colors hover:border-emerald-500/40 hover:bg-slate-800/60"
    >
      <div className="flex items-center justify-between">
        <Icon className="h-5 w-5 text-emerald-400" />
        <ArrowRight className="h-4 w-4 text-slate-600 transition-transform group-hover:translate-x-1 group-hover:text-emerald-400" />
      </div>
      <p className="mt-3 text-sm font-semibold text-white">{title}</p>
      <p className="mt-1 text-[11px] leading-snug text-slate-500">{desc}</p>
    </Link>
  );
}
