'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Atom,
  Award,
  Coins,
  Download,
  FlaskConical,
  Leaf,
  LineChart,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Tv,
  Zap,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';
import { DATA_PRICING, TV_SCREEN_PRICING } from '@/lib/pricing';
import { ForecastPanel } from '@/components/tasacion/ForecastPanel';

// ─── Tipos ───────────────────────────────────────────────────────────────────

interface OrganizationOption {
  id: string;
  name: string;
}

interface EnergyItem {
  id: string;
  name: string;
  status: string;
  revenue: number;
  data: Record<string, unknown>;
  created_at: string;
}

interface EacRecord {
  id: string;
  instrument_type: string;
  registry: string | null;
  volume_mwh: number;
  vintage_year: number | null;
  status: string;
  created_at: string;
}

interface OrgReport {
  scopes_gross_tCO2e: {
    scope_2: {
      covered: boolean;
      location_based_tCO2e: number;
      market_based_tCO2e: number | null;
      grid_region: string;
      eac_covered_kwh: number;
    };
  };
  eacs: { registered_mwh: number; applied_kwh: number };
}

interface FleetSummary {
  totals: {
    screens: number;
    online: number;
    ecoDimmed: number;
    co2GramsAvoided: number;
    estimatedKwhAvoided: number;
  };
}

interface EnergyDiscovery {
  id: string;
  energy_type: string;
  efficiency: number;
  power_density: number;
  cost_per_kwh: number;
  confidence: number;
  timestamp: string;
}

interface BillingQuote {
  isQuote?: boolean;
  methodology?: string;
  industry?: string;
  billingModel?: string;
  screens?: number;
  estimatedMonthlySavingsUSD?: number;
  estimatedMonthlyBillUSD?: number;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

async function apiError(res: Response): Promise<string> {
  const payload: unknown = await res.json().catch(() => null);
  if (isRecord(payload)) {
    if (typeof payload.message === 'string') return payload.message;
    if (typeof payload.error === 'string') return payload.error;
  }
  return `HTTP ${res.status}`;
}

const TABS = [
  { id: 'resumen', label: 'Resumen', icon: LineChart },
  { id: 'activos', label: 'Activos e Items', icon: Zap },
  { id: 'eacs', label: 'EACs y Flota', icon: Leaf },
  { id: 'laboratorio', label: 'Laboratorio (:8080)', icon: FlaskConical },
  { id: 'monetizacion', label: 'Monetización', icon: Coins },
] as const;

type TabId = (typeof TABS)[number]['id'];

const inputCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500';
const labelCls = 'block text-[11px] font-medium uppercase tracking-wider text-slate-400 mb-1.5';
const btnPrimary =
  'inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-500 disabled:opacity-50';
const btnGhost =
  'inline-flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50';

// ─── Componente Principal ────────────────────────────────────────────────────

export function EnergyHubDashboard() {
  const [organizations, setOrganizations] = useState<OrganizationOption[]>([]);
  const [organizationId, setOrganizationId] = useState('');
  const [orgLoading, setOrgLoading] = useState(true);
  const [tab, setTab] = useState<TabId>('resumen');
  const [reloadKey, setReloadKey] = useState(0);

  // Datos principales
  const [items, setItems] = useState<EnergyItem[]>([]);
  const [report, setReport] = useState<OrgReport | null>(null);
  const [eacs, setEacs] = useState<EacRecord[]>([]);
  const [fleet, setFleet] = useState<FleetSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // CRUD Items
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<EnergyItem | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemStatus, setItemStatus] = useState('active');
  const [itemRevenue, setItemRevenue] = useState('');
  const [itemDataJson, setItemDataJson] = useState('');
  const [saving, setSaving] = useState(false);

  // EACs form
  const [eacType, setEacType] = useState('REC');
  const [eacMwh, setEacMwh] = useState('');
  const [eacRegistry, setEacRegistry] = useState('');
  const [eacVintage, setEacVintage] = useState(String(new Date().getFullYear()));
  const [eacSaving, setEacSaving] = useState(false);

  // Lab experimental (:8080)
  const [discoveries, setDiscoveries] = useState<EnergyDiscovery[]>([]);
  const [labLoading, setLabLoading] = useState(false);
  const [labResult, setLabResult] = useState<unknown>(null);
  const [molName, setMolName] = useState('Perovskita Si');
  const [molFormula, setMolFormula] = useState('CH3NH3PbI3');
  const [molAtoms, setMolAtoms] = useState('12');
  const [molEnergy, setMolEnergy] = useState('240');

  // Cotizador TV Screen
  const [quoteIndustry, setQuoteIndustry] =
    useState<keyof typeof TV_SCREEN_PRICING.industries>('corporate');
  const [quoteModel, setQuoteModel] =
    useState<keyof typeof TV_SCREEN_PRICING.billingModels>('gain_share_30_percent');
  const [quote, setQuote] = useState<BillingQuote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await authenticatedFetch('/api/v1/organizations', {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(await apiError(res));
        const payload: unknown = await res.json();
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
        setOrganizationId((cur) =>
          parsed.some((o) => o.id === cur) ? cur : parsed.length === 1 ? parsed[0].id : ''
        );
      } catch {
        // estado vacío honesto
      } finally {
        if (!controller.signal.aborted) setOrgLoading(false);
      }
    })();
    return () => controller.abort();
  }, []);

  const loadOrgData = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    setError(null);
    const q = new URLSearchParams({ org_id: organizationId });
    const [dashRes, repRes, eacRes, fleetRes] = await Promise.allSettled([
      authenticatedFetch(`/api/v1/energy/dashboard?${q}`),
      authenticatedFetch(`/api/v1/carbon/org/${organizationId}/report`),
      authenticatedFetch(`/api/v1/carbon/org/${organizationId}/eacs`),
      authenticatedFetch(`/api/v1/smart-tv/org/${organizationId}/fleet`),
    ]);

    if (dashRes.status === 'fulfilled' && dashRes.value.ok) {
      const json = await dashRes.value.json();
      setItems(Array.isArray(json?.items) ? json.items : []);
    } else {
      setItems([]);
    }

    if (repRes.status === 'fulfilled' && repRes.value.ok) {
      setReport((await repRes.value.json()) as OrgReport);
    } else {
      setReport(null);
    }

    if (eacRes.status === 'fulfilled' && eacRes.value.ok) {
      const json = await eacRes.value.json();
      setEacs(Array.isArray(json?.eacs) ? json.eacs : []);
    } else {
      setEacs([]);
    }

    if (fleetRes.status === 'fulfilled' && fleetRes.value.ok) {
      const json = await fleetRes.value.json();
      setFleet((json?.data as FleetSummary) ?? null);
    } else {
      setFleet(null);
    }

    setLoading(false);
  }, [organizationId]);

  useEffect(() => {
    if (organizationId) void loadOrgData();
  }, [organizationId, reloadKey, loadOrgData]);

  const loadDiscoveries = useCallback(async () => {
    setLabLoading(true);
    try {
      const res = await authenticatedFetch('/api/v1/energy/discoveries?limit=10');
      if (res.ok) {
        const json = await res.json();
        setDiscoveries(Array.isArray(json?.data?.discoveries) ? json.data.discoveries : []);
      }
    } catch {
      // fail-soft
    } finally {
      setLabLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'laboratorio' && discoveries.length === 0) {
      void loadDiscoveries();
    }
  }, [tab, discoveries.length, loadDiscoveries]);

  const saveItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!organizationId || !itemName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      let parsedData: Record<string, unknown> = editingItem?.data ?? {};
      if (itemDataJson.trim()) {
        const p: unknown = JSON.parse(itemDataJson);
        if (!isRecord(p)) throw new Error('El campo Datos debe ser un objeto JSON.');
        parsedData = p;
      }
      const rev = itemRevenue.trim() === '' ? 0 : Number(itemRevenue);
      if (!Number.isFinite(rev) || rev < 0) throw new Error('Valor inválido.');

      const res = await authenticatedFetch(
        editingItem
          ? `/api/v1/energy/items/${encodeURIComponent(editingItem.id)}`
          : '/api/v1/energy/items',
        {
          method: editingItem ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            org_id: organizationId,
            name: itemName.trim(),
            status: itemStatus,
            revenue: rev,
            data: parsedData,
          }),
        }
      );
      if (!res.ok) throw new Error(await apiError(res));
      setFormOpen(false);
      setEditingItem(null);
      setItemName('');
      setItemRevenue('');
      setItemDataJson('');
      flash(editingItem ? 'Activo actualizado' : 'Activo creado');
      await loadOrgData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  const deleteItem = async (item: EnergyItem) => {
    if (!organizationId || !window.confirm(`¿Eliminar "${item.name}"?`)) return;
    try {
      const res = await authenticatedFetch(
        `/api/v1/energy/items/${encodeURIComponent(item.id)}?org_id=${encodeURIComponent(organizationId)}`,
        { method: 'DELETE' }
      );
      if (!res.ok) throw new Error(await apiError(res));
      flash('Activo eliminado');
      await loadOrgData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar');
    }
  };

  const createEac = async (e: FormEvent) => {
    e.preventDefault();
    if (!organizationId || !eacMwh.trim()) return;
    setEacSaving(true);
    setError(null);
    try {
      const res = await authenticatedFetch(`/api/v1/carbon/org/${organizationId}/eacs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instrument_type: eacType,
          volume_mwh: Number(eacMwh),
          registry: eacRegistry.trim() || undefined,
          vintage_year: Number(eacVintage) || new Date().getFullYear(),
        }),
      });
      if (!res.ok) throw new Error(await apiError(res));
      setEacMwh('');
      setEacRegistry('');
      flash('Certificado EAC registrado');
      await loadOrgData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo registrar el EAC');
    } finally {
      setEacSaving(false);
    }
  };

  const runMolecular = async (e: FormEvent) => {
    e.preventDefault();
    setLabLoading(true);
    setError(null);
    try {
      const res = await authenticatedFetch('/api/v1/energy/analyze-molecular', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: molName.trim(),
          formula: molFormula.trim(),
          atoms: Number(molAtoms) || 10,
          energy_level: Number(molEnergy) || 100,
        }),
      });
      if (!res.ok) throw new Error(await apiError(res));
      setLabResult(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error en análisis molecular');
    } finally {
      setLabLoading(false);
    }
  };

  const fetchQuote = async () => {
    if (!organizationId) return;
    setQuoteLoading(true);
    setError(null);
    try {
      const res = await authenticatedFetch('/api/v1/smart-tv/billing/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orgId: organizationId,
          industry: quoteIndustry,
          billingModel: quoteModel,
        }),
      });
      if (!res.ok) throw new Error(await apiError(res));
      const json = await res.json();
      setQuote((json?.data as BillingQuote) ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo calcular cotización');
    } finally {
      setQuoteLoading(false);
    }
  };

  const exportCsv = () => {
    const rows = [
      ['Nombre', 'Estado', 'Valor', 'Creado', 'Datos'],
      ...items.map((i) => [i.name, i.status, i.revenue, i.created_at, JSON.stringify(i.data)]),
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(','))
      .join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'energy-activos.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeItems = items.filter((i) => i.status === 'active').length;
  const totalRevenue = items.reduce((s, i) => s + Number(i.revenue || 0), 0);

  const forecastFeatures = useMemo<Record<string, number>>(() => {
    return {
      items_total: items.length,
      items_active: activeItems,
      total_revenue: totalRevenue,
      eacs_mwh: report?.eacs?.registered_mwh ?? 0,
      fleet_kwh_avoided: fleet?.totals?.estimatedKwhAvoided ?? 0,
    };
  }, [items.length, activeItems, totalRevenue, report, fleet]);

  const hasOrg = organizationId.length > 0;

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 lg:flex-row lg:items-center">
        <div>
          <div className="mb-1 flex items-center gap-2 text-amber-400">
            <Zap className="h-5 w-5" />
            <span className="text-sm font-medium">Energy Hub</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Energía</h1>
          <p className="mt-1 text-sm text-slate-400">
            Activos energéticos, certificados EAC, flota eléctrica y modelo experimental.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="energy-org" className="text-sm text-slate-400">
            Organización
          </label>
          <select
            id="energy-org"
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
            disabled={!hasOrg || loading}
            className={btnGhost}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>
      </header>

      {!orgLoading && organizations.length === 0 && (
        <div className="rounded-2xl border border-slate-700 bg-slate-900/60 p-10 text-center space-y-3">
          <Zap className="mx-auto h-10 w-10 text-amber-400" />
          <h2 className="text-lg font-semibold text-white">Vinculá tu organización</h2>
          <p className="mx-auto max-w-md text-sm text-slate-400">
            El Energy Hub opera sobre una organización para gestionar activos, certificados EAC y
            telemetría de flota.
          </p>
          <Link
            href="/onboarding/enterprise"
            className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-500"
          >
            Configurar organización
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}

      {organizations.length > 1 && !hasOrg && !orgLoading && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300">
          Tenés varias organizaciones — elegí una arriba para ver sus datos.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300"
        >
          {notice}
        </div>
      )}

      {hasOrg && (
        <>
          <div
            role="tablist"
            aria-label="Secciones de Energía"
            className="flex gap-2 overflow-x-auto border-b border-slate-800 pb-1"
          >
            {TABS.map(({ id, label, icon: Icon }) => {
              const selected = tab === id;
              return (
                <button
                  key={id}
                  id={`energy-tab-${id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setTab(id)}
                  className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                    selected
                      ? 'border-amber-400 text-amber-300'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              );
            })}
          </div>

          {tab === 'resumen' && (
            <div
              role="tabpanel"
              aria-labelledby="energy-tab-resumen"
              tabIndex={0}
              className="space-y-6"
            >
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                  <p className="text-xs text-slate-400">Activos energéticos</p>
                  <p className="mt-2 text-2xl font-bold text-white">
                    {loading ? '—' : `${activeItems}/${items.length}`}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                  <p className="text-xs text-slate-400">Valor registrado</p>
                  <p className="mt-2 text-2xl font-bold text-white">
                    {loading ? '—' : `USD ${totalRevenue.toLocaleString('es-UY')}`}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                  <p className="text-xs text-slate-400">EACs registrados</p>
                  <p className="mt-2 text-2xl font-bold text-emerald-400">
                    {loading
                      ? '—'
                      : `${(report?.eacs?.registered_mwh ?? 0).toLocaleString('es-UY')} MWh`}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                  <p className="text-xs text-slate-400">Ahorro flota (estimado)</p>
                  <p className="mt-2 text-2xl font-bold text-cyan-400">
                    {loading ? '—' : `${(fleet?.totals?.estimatedKwhAvoided ?? 0).toFixed(1)} kWh`}
                  </p>
                </div>
              </div>
              <ForecastPanel
                domain="EnergySystems"
                title="Proyección · EnergySystems"
                features={forecastFeatures}
                orgId={organizationId}
              />
            </div>
          )}

          {tab === 'activos' && (
            <div
              role="tabpanel"
              aria-labelledby="energy-tab-activos"
              tabIndex={0}
              className="space-y-4"
            >
              <div className="flex flex-wrap justify-between gap-2">
                <button
                  type="button"
                  onClick={exportCsv}
                  disabled={items.length === 0}
                  className={btnGhost}
                >
                  <Download className="h-4 w-4" />
                  Exportar CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingItem(null);
                    setItemName('');
                    setItemStatus('active');
                    setItemRevenue('');
                    setItemDataJson('');
                    setFormOpen((v) => !v);
                  }}
                  className={btnPrimary}
                >
                  <Plus className="h-4 w-4" />
                  Nuevo activo
                </button>
              </div>

              {formOpen && (
                <form
                  onSubmit={saveItem}
                  className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 sm:grid-cols-2"
                >
                  <div>
                    <label className={labelCls} htmlFor="en-name">
                      Nombre *
                    </label>
                    <input
                      id="en-name"
                      required
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="en-status">
                      Estado
                    </label>
                    <select
                      id="en-status"
                      value={itemStatus}
                      onChange={(e) => setItemStatus(e.target.value)}
                      className={inputCls}
                    >
                      <option value="active">Activo</option>
                      <option value="paused">Pausado</option>
                      <option value="inactive">Inactivo</option>
                      <option value="completed">Completado</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="en-rev">
                      Valor / Ingreso (USD)
                    </label>
                    <input
                      id="en-rev"
                      type="number"
                      min="0"
                      step="any"
                      value={itemRevenue}
                      onChange={(e) => setItemRevenue(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="en-data">
                      Datos técnicos (JSON)
                    </label>
                    <input
                      id="en-data"
                      value={itemDataJson}
                      onChange={(e) => setItemDataJson(e.target.value)}
                      placeholder='{"kwh": 1200}'
                      className={inputCls}
                    />
                  </div>
                  <div className="flex gap-2 sm:col-span-2">
                    <button type="submit" disabled={saving} className={btnPrimary}>
                      {saving ? 'Guardando…' : 'Guardar'}
                    </button>
                    <button type="button" onClick={() => setFormOpen(false)} className={btnGhost}>
                      Cancelar
                    </button>
                  </div>
                </form>
              )}

              <div
                tabIndex={0}
                role="region"
                aria-label="Tabla de activos energéticos"
                className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60"
              >
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">
                    Activos e ítems energéticos de la organización
                  </caption>
                  <thead className="bg-slate-950/60 text-xs uppercase text-slate-400">
                    <tr>
                      <th scope="col" className="px-4 py-3">
                        Nombre
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Estado
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Valor
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {items.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                          Sin activos registrados en esta organización.
                        </td>
                      </tr>
                    ) : (
                      items.map((item) => (
                        <tr key={item.id} className="text-slate-300">
                          <td className="px-4 py-3 font-medium text-white">{item.name}</td>
                          <td className="px-4 py-3 capitalize">{item.status}</td>
                          <td className="px-4 py-3">
                            USD {Number(item.revenue || 0).toLocaleString('es-UY')}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              aria-label={`Editar ${item.name}`}
                              onClick={() => {
                                setEditingItem(item);
                                setItemName(item.name);
                                setItemStatus(item.status || 'active');
                                setItemRevenue(String(item.revenue ?? 0));
                                setItemDataJson(JSON.stringify(item.data ?? {}));
                                setFormOpen(true);
                              }}
                              className="mr-2 rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Eliminar ${item.name}`}
                              onClick={() => void deleteItem(item)}
                              className="rounded p-1.5 text-slate-400 hover:bg-red-500/10 hover:text-red-300"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'eacs' && (
            <div
              role="tabpanel"
              aria-labelledby="energy-tab-eacs"
              tabIndex={0}
              className="space-y-6"
            >
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-2">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Award className="h-4 w-4 text-emerald-400" />
                    Dual Reporting Scope 2
                  </h2>
                  <p className="text-xs text-slate-400">
                    Región: {report?.scopes_gross_tCO2e?.scope_2?.grid_region ?? '—'}
                  </p>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">Location-based:</span>
                    <span className="font-semibold text-white">
                      {(report?.scopes_gross_tCO2e?.scope_2?.location_based_tCO2e ?? 0).toFixed(3)}{' '}
                      t CO₂e
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">Market-based (EACs):</span>
                    <span className="font-semibold text-emerald-300">
                      {report?.scopes_gross_tCO2e?.scope_2?.market_based_tCO2e != null
                        ? `${report.scopes_gross_tCO2e.scope_2.market_based_tCO2e.toFixed(3)} t CO₂e`
                        : '—'}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-2">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Tv className="h-4 w-4 text-cyan-400" />
                    Flota Smart TV / Pantallas
                  </h2>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">Pantallas en línea:</span>
                    <span className="font-semibold text-white">
                      {fleet?.totals?.online ?? 0} / {fleet?.totals?.screens ?? 0}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400">CO₂ evitado (estimado):</span>
                    <span className="font-semibold text-cyan-300">
                      {((fleet?.totals?.co2GramsAvoided ?? 0) / 1000).toFixed(2)} kg
                    </span>
                  </div>
                </div>
              </div>

              <form
                onSubmit={createEac}
                className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 sm:grid-cols-4"
              >
                <div>
                  <label className={labelCls} htmlFor="eac-type">
                    Tipo
                  </label>
                  <select
                    id="eac-type"
                    value={eacType}
                    onChange={(e) => setEacType(e.target.value)}
                    className={inputCls}
                  >
                    <option value="REC">REC</option>
                    <option value="GO">GO</option>
                    <option value="I-REC">I-REC</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="eac-mwh">
                    Volumen (MWh) *
                  </label>
                  <input
                    id="eac-mwh"
                    type="number"
                    step="any"
                    min="0.001"
                    required
                    value={eacMwh}
                    onChange={(e) => setEacMwh(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="eac-reg">
                    Registro
                  </label>
                  <input
                    id="eac-reg"
                    value={eacRegistry}
                    onChange={(e) => setEacRegistry(e.target.value)}
                    placeholder="I-REC Standard"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="eac-vin">
                    Vintage
                  </label>
                  <input
                    id="eac-vin"
                    type="number"
                    value={eacVintage}
                    onChange={(e) => setEacVintage(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-4">
                  <button type="submit" disabled={eacSaving} className={btnPrimary}>
                    {eacSaving ? 'Registrando…' : 'Registrar EAC'}
                  </button>
                </div>
              </form>

              <div
                tabIndex={0}
                role="region"
                aria-label="Certificados EAC"
                className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60"
              >
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Certificados de atributos energéticos (EAC)</caption>
                  <thead className="bg-slate-950/60 text-xs uppercase text-slate-400">
                    <tr>
                      <th scope="col" className="px-4 py-3">
                        Instrumento
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Volumen
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Registro
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Vintage
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {eacs.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                          Sin EACs registrados.
                        </td>
                      </tr>
                    ) : (
                      eacs.map((e) => (
                        <tr key={e.id} className="text-slate-300">
                          <td className="px-4 py-3 font-medium text-white">{e.instrument_type}</td>
                          <td className="px-4 py-3">
                            {Number(e.volume_mwh).toLocaleString('es-UY')} MWh
                          </td>
                          <td className="px-4 py-3">{e.registry ?? '—'}</td>
                          <td className="px-4 py-3">{e.vintage_year ?? '—'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'laboratorio' && (
            <div
              role="tabpanel"
              aria-labelledby="energy-tab-laboratorio"
              tabIndex={0}
              className="space-y-6"
            >
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
                <strong>Modelo teórico / experimental (rust-sidecar :8080):</strong> los cálculos
                moleculares y descubrimientos de esta pestaña son simulaciones deterministas de
                prototipo — no representan mediciones eléctricas reales de planta.
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <form
                  onSubmit={runMolecular}
                  className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/60 p-5"
                >
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Atom className="h-4 w-4 text-amber-400" />
                    Análisis molecular
                  </h2>
                  <div>
                    <label className={labelCls} htmlFor="mol-name">
                      Material
                    </label>
                    <input
                      id="mol-name"
                      value={molName}
                      onChange={(e) => setMolName(e.target.value)}
                      className={inputCls}
                      required
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className={labelCls} htmlFor="mol-formula">
                        Fórmula
                      </label>
                      <input
                        id="mol-formula"
                        value={molFormula}
                        onChange={(e) => setMolFormula(e.target.value)}
                        className={inputCls}
                        required
                      />
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="mol-atoms">
                        Átomos
                      </label>
                      <input
                        id="mol-atoms"
                        type="number"
                        min="1"
                        value={molAtoms}
                        onChange={(e) => setMolAtoms(e.target.value)}
                        className={inputCls}
                        required
                      />
                    </div>
                    <div>
                      <label className={labelCls} htmlFor="mol-en">
                        Energía (eV)
                      </label>
                      <input
                        id="mol-en"
                        type="number"
                        step="any"
                        value={molEnergy}
                        onChange={(e) => setMolEnergy(e.target.value)}
                        className={inputCls}
                        required
                      />
                    </div>
                  </div>
                  <button type="submit" disabled={labLoading} className={btnPrimary}>
                    {labLoading ? 'Analizando…' : 'Ejecutar análisis'}
                  </button>
                  {labResult !== null && (
                    <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-300">
                      {JSON.stringify(labResult, null, 2)}
                    </pre>
                  )}
                </form>

                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                      <Activity className="h-4 w-4 text-cyan-400" />
                      Descubrimientos del motor (:8080)
                    </h2>
                    <button
                      type="button"
                      onClick={() => void loadDiscoveries()}
                      className={btnGhost}
                    >
                      Refrescar
                    </button>
                  </div>
                  {discoveries.length === 0 ? (
                    <p className="text-xs text-slate-500">Sin resultados cargados.</p>
                  ) : (
                    <ul className="space-y-2">
                      {discoveries.map((d) => (
                        <li
                          key={d.id}
                          className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs"
                        >
                          <div className="flex justify-between font-medium text-white">
                            <span>{d.energy_type}</span>
                            <span>Eficiencia {(d.efficiency * 100).toFixed(0)}%</span>
                          </div>
                          <p className="mt-1 text-slate-400">
                            Costo est.: ${d.cost_per_kwh}/kWh · Confianza{' '}
                            {(d.confidence * 100).toFixed(0)}%
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'monetizacion' && (
            <div
              role="tabpanel"
              aria-labelledby="energy-tab-monetizacion"
              tabIndex={0}
              className="space-y-6"
            >
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
                <h2 className="text-base font-semibold text-white">
                  Cotizador comercial (Smart TV / Gain-Share)
                </h2>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className={labelCls} htmlFor="q-ind">
                      Industria
                    </label>
                    <select
                      id="q-ind"
                      value={quoteIndustry}
                      onChange={(e) =>
                        setQuoteIndustry(
                          e.target.value as keyof typeof TV_SCREEN_PRICING.industries
                        )
                      }
                      className={inputCls}
                    >
                      {Object.keys(TV_SCREEN_PRICING.industries).map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="q-mod">
                      Modelo de cobro
                    </label>
                    <select
                      id="q-mod"
                      value={quoteModel}
                      onChange={(e) =>
                        setQuoteModel(
                          e.target.value as keyof typeof TV_SCREEN_PRICING.billingModels
                        )
                      }
                      className={inputCls}
                    >
                      {Object.keys(TV_SCREEN_PRICING.billingModels).map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() => void fetchQuote()}
                      disabled={quoteLoading}
                      className={btnPrimary}
                    >
                      {quoteLoading ? 'Cotizando…' : 'Calcular cotización'}
                    </button>
                  </div>
                </div>
                {quote && (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
                    <p>
                      Cotización estimada ({quote.methodology ?? 'estimated'}): {quote.screens ?? 0}{' '}
                      pantallas · Factura mensual est. USD {quote.estimatedMonthlyBillUSD ?? 0}
                    </p>
                  </div>
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-2">
                  <h3 className="text-sm font-semibold text-white">API de Datos & Carbono</h3>
                  <p className="text-xs text-slate-400">
                    USD {DATA_PRICING.apiAccess.monthlyFeeUSD}/mes ·{' '}
                    {DATA_PRICING.apiAccess.apiCallsIncluded?.toLocaleString('es-UY')} llamadas
                    incluidas.
                  </p>
                  <Link
                    href="/dashboard/api"
                    className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:underline"
                  >
                    Gestionar API Keys <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-2">
                  <h3 className="text-sm font-semibold text-white">Planes y Facturación</h3>
                  <p className="text-xs text-slate-400">
                    Contratá planes corporativos o gestioná tu suscripción por Mercado Pago y $BYE.
                  </p>
                  <div className="flex gap-3 text-xs">
                    <Link href="/for-business" className="text-amber-400 hover:underline">
                      Planes B2B
                    </Link>
                    <Link href="/dashboard/billing" className="text-slate-300 hover:underline">
                      Facturación
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
