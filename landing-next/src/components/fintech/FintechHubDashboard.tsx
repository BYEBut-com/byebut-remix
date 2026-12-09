'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  Coins,
  Copy,
  CreditCard,
  Download,
  KeyRound,
  Landmark,
  LineChart,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wallet,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';
import { DATA_PRICING } from '@/lib/pricing';
import { ForecastPanel } from '@/components/tasacion/ForecastPanel';
import { TasadorPanel } from '@/components/dashboard/marketplace/TasadorPanel';

// ─── Tipos ───────────────────────────────────────────────────────────────────

interface OrganizationOption {
  id: string;
  name: string;
}

interface FintechItem {
  id: string;
  name: string;
  status: string;
  revenue: number;
  data: Record<string, unknown>;
  created_at: string;
}

interface TokenBalance {
  balance_bye?: number;
  staked_bye?: number;
  available_bye?: number;
}

interface TasacionKey {
  id: string;
  name: string;
  is_active?: boolean;
  isActive?: boolean;
  requests_this_month?: number;
  requestsThisMonth?: number;
  monthly_request_limit?: number | null;
  monthlyRequestLimit?: number | null;
  created_at?: string;
  createdAt?: string;
}

interface TasacionSub {
  id: string;
  status: string;
  api_calls_used?: number;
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
  { id: 'operaciones', label: 'Operaciones', icon: Landmark },
  { id: 'mercado', label: 'Mercado UY y Tasador', icon: Coins },
  { id: 'api', label: 'API y Monetización', icon: KeyRound },
] as const;

type TabId = (typeof TABS)[number]['id'];

const inputCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500';
const labelCls = 'block text-[11px] font-medium uppercase tracking-wider text-slate-400 mb-1.5';
const btnPrimary =
  'inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50';
const btnGhost =
  'inline-flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50';

// ─── Componente Principal ────────────────────────────────────────────────────

export function FintechHubDashboard() {
  const [organizations, setOrganizations] = useState<OrganizationOption[]>([]);
  const [organizationId, setOrganizationId] = useState('');
  const [orgLoading, setOrgLoading] = useState(true);
  const [tab, setTab] = useState<TabId>('resumen');
  const [reloadKey, setReloadKey] = useState(0);

  const [items, setItems] = useState<FintechItem[]>([]);
  const [tokenBalance, setTokenBalance] = useState<TokenBalance | null>(null);
  const [cryptoScore, setCryptoScore] = useState<number | null>(null);
  const [dlocalConfigured, setDlocalConfigured] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // CRUD Items
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FintechItem | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemStatus, setItemStatus] = useState('active');
  const [itemRevenue, setItemRevenue] = useState('');
  const [itemDataJson, setItemDataJson] = useState('');
  const [saving, setSaving] = useState(false);

  // Observe Market Data
  const [obsKey, setObsKey] = useState('client_push:fintech_ref');
  const [obsValue, setObsValue] = useState('');
  const [obsCurrency, setObsCurrency] = useState('UYU');
  const [obsSaving, setObsSaving] = useState(false);

  // Tasación Keys & Subscription
  const [keys, setKeys] = useState<TasacionKey[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [rawCreatedKey, setRawCreatedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [sub, setSub] = useState<TasacionSub | null>(null);
  const [checkoutBusy, setCheckoutBusy] = useState(false);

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

  const loadData = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    setError(null);
    const q = new URLSearchParams({ org_id: organizationId });
    const [dashRes, tokRes, cryRes, dlRes] = await Promise.allSettled([
      authenticatedFetch(`/api/v1/fintech/dashboard?${q}`),
      authenticatedFetch('/api/v1/tokens/balance'),
      authenticatedFetch('/api/v1/predictions/crypto/health-score'),
      authenticatedFetch('/api/v1/dlocal/config'),
    ]);

    if (dashRes.status === 'fulfilled' && dashRes.value.ok) {
      const j = await dashRes.value.json();
      setItems(Array.isArray(j?.items) ? j.items : []);
    } else {
      setItems([]);
    }

    if (tokRes.status === 'fulfilled' && tokRes.value.ok) {
      setTokenBalance((await tokRes.value.json()) as TokenBalance);
    } else {
      setTokenBalance(null);
    }

    if (cryRes.status === 'fulfilled' && cryRes.value.ok) {
      const cj = await cryRes.value.json();
      const s = cj?.overall_score ?? cj?.health_score ?? cj?.score ?? null;
      setCryptoScore(typeof s === 'number' ? s : null);
    } else {
      setCryptoScore(null);
    }

    if (dlRes.status === 'fulfilled' && dlRes.value.ok) {
      const dj = await dlRes.value.json();
      setDlocalConfigured(Boolean(dj?.configured));
    } else {
      setDlocalConfigured(null);
    }

    setLoading(false);
  }, [organizationId]);

  const loadApiTab = useCallback(async () => {
    if (!organizationId) return;
    const [keysRes, subRes] = await Promise.allSettled([
      authenticatedFetch(`/api/v1/tasacion-keys?org_id=${encodeURIComponent(organizationId)}`),
      authenticatedFetch(
        `/api/v1/tasacion-keys/subscription?org_id=${encodeURIComponent(organizationId)}`
      ),
    ]);

    if (keysRes.status === 'fulfilled' && keysRes.value.ok) {
      const kj = await keysRes.value.json();
      const group = Array.isArray(kj?.organizations) ? kj.organizations[0] : null;
      setKeys(Array.isArray(group?.api_keys) ? group.api_keys : []);
    } else {
      setKeys([]);
    }

    if (subRes.status === 'fulfilled' && subRes.value.ok) {
      const sj = await subRes.value.json();
      setSub((sj?.subscription as TasacionSub) ?? null);
    } else {
      setSub(null);
    }
  }, [organizationId]);

  useEffect(() => {
    if (organizationId) void loadData();
  }, [organizationId, reloadKey, loadData]);

  useEffect(() => {
    if (organizationId && tab === 'api') void loadApiTab();
  }, [organizationId, tab, loadApiTab]);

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
          ? `/api/v1/fintech/items/${encodeURIComponent(editingItem.id)}`
          : '/api/v1/fintech/items',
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
      flash(editingItem ? 'Operación actualizada' : 'Operación registrada');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  const deleteItem = async (item: FintechItem) => {
    if (!organizationId || !window.confirm(`¿Eliminar "${item.name}"?`)) return;
    try {
      const res = await authenticatedFetch(
        `/api/v1/fintech/items/${encodeURIComponent(item.id)}?org_id=${encodeURIComponent(organizationId)}`,
        { method: 'DELETE' }
      );
      if (!res.ok) throw new Error(await apiError(res));
      flash('Operación eliminada');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar');
    }
  };

  const pushObservation = async (e: FormEvent) => {
    e.preventDefault();
    const num = Number(obsValue);
    if (!obsKey.trim() || !Number.isFinite(num)) return;
    setObsSaving(true);
    setError(null);
    try {
      const res = await authenticatedFetch('/api/v1/market-data/observe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'client_push',
          dataset_key: obsKey.trim(),
          country: 'UY',
          currency: obsCurrency,
          fields: { value: num },
        }),
      });
      if (!res.ok) throw new Error(await apiError(res));
      setObsValue('');
      flash('Observación publicada en Market Data');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo publicar la observación');
    } finally {
      setObsSaving(false);
    }
  };

  const createKey = async (e: FormEvent) => {
    e.preventDefault();
    if (!organizationId || !newKeyName.trim()) return;
    setError(null);
    try {
      const res = await authenticatedFetch('/api/v1/tasacion-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ org_id: organizationId, name: newKeyName.trim() }),
      });
      if (!res.ok) throw new Error(await apiError(res));
      const json = await res.json();
      setRawCreatedKey(json?.api_key?.key ?? json?.api_key?.raw_key ?? null);
      setNewKeyName('');
      flash('Clave API emitida');
      await loadApiTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la clave');
    }
  };

  const revokeKey = async (id: string) => {
    if (!organizationId || !window.confirm('¿Revocar esta clave API?')) return;
    try {
      const res = await authenticatedFetch(
        `/api/v1/tasacion-keys/${encodeURIComponent(id)}?org_id=${encodeURIComponent(organizationId)}`,
        { method: 'DELETE' }
      );
      if (!res.ok) throw new Error(await apiError(res));
      flash('Clave revocada');
      await loadApiTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo revocar');
    }
  };

  const startCheckout = async () => {
    if (!organizationId) return;
    setCheckoutBusy(true);
    setError(null);
    try {
      const res = await authenticatedFetch('/api/v1/tasacion-keys/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ org_id: organizationId }),
      });
      if (!res.ok) throw new Error(await apiError(res));
      const json = await res.json();
      if (typeof json?.checkout_url === 'string') {
        window.location.href = json.checkout_url;
        return;
      }
      flash('Checkout iniciado');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar checkout');
    } finally {
      setCheckoutBusy(false);
    }
  };

  const exportCsv = () => {
    const rows = [
      ['Nombre', 'Estado', 'Monto', 'Creado', 'Datos'],
      ...items.map((i) => [i.name, i.status, i.revenue, i.created_at, JSON.stringify(i.data)]),
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(','))
      .join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fintech-operaciones.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeItems = items.filter((i) => i.status === 'active').length;
  const totalRevenue = items.reduce((s, i) => s + Number(i.revenue || 0), 0);

  const forecastFeatures = useMemo<Record<string, number>>(
    () => ({
      items_total: items.length,
      items_active: activeItems,
      total_revenue: totalRevenue,
      bye_balance: tokenBalance?.balance_bye ?? 0,
    }),
    [items.length, activeItems, totalRevenue, tokenBalance]
  );

  const hasOrg = organizationId.length > 0;

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 lg:flex-row lg:items-center">
        <div>
          <div className="mb-1 flex items-center gap-2 text-emerald-400">
            <Landmark className="h-5 w-5" />
            <span className="text-sm font-medium">Fintech Hub</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Fintech y Tasación</h1>
          <p className="mt-1 text-sm text-slate-400">
            Operaciones financieras, índices Uruguay, salud cripto y API de tasación.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="fintech-org" className="text-sm text-slate-400">
            Organización
          </label>
          <select
            id="fintech-org"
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
          <Landmark className="mx-auto h-10 w-10 text-emerald-400" />
          <h2 className="text-lg font-semibold text-white">Vinculá tu organización</h2>
          <p className="mx-auto max-w-md text-sm text-slate-400">
            Creá o vinculá una organización para operar registros financieros y emitir claves API.
          </p>
          <Link
            href="/onboarding/enterprise"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"
          >
            Configurar organización <ArrowRight className="h-4 w-4" />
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
            aria-label="Secciones de Fintech"
            className="flex gap-2 overflow-x-auto border-b border-slate-800 pb-1"
          >
            {TABS.map(({ id, label, icon: Icon }) => {
              const selected = tab === id;
              return (
                <button
                  key={id}
                  id={`fintech-tab-${id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setTab(id)}
                  className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                    selected
                      ? 'border-emerald-400 text-emerald-300'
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
              aria-labelledby="fintech-tab-resumen"
              tabIndex={0}
              className="space-y-6"
            >
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                  <p className="text-xs text-slate-400">Operaciones</p>
                  <p className="mt-2 text-2xl font-bold text-white">
                    {activeItems}/{items.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                  <p className="text-xs text-slate-400">Volumen registrado</p>
                  <p className="mt-2 text-2xl font-bold text-white">
                    USD {totalRevenue.toLocaleString('es-UY')}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                  <p className="flex items-center gap-1 text-xs text-slate-400">
                    <Wallet className="h-3.5 w-3.5" /> Balance $BYE
                  </p>
                  <p className="mt-2 text-2xl font-bold text-emerald-400">
                    {tokenBalance?.balance_bye != null
                      ? tokenBalance.balance_bye.toLocaleString('es-UY')
                      : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                  <p className="flex items-center gap-1 text-xs text-slate-400">
                    <ShieldCheck className="h-3.5 w-3.5" /> Salud Cripto / dLocal
                  </p>
                  <p className="mt-2 text-sm font-semibold text-slate-200">
                    {cryptoScore != null ? `Score ${cryptoScore}` : '—'} ·{' '}
                    {dlocalConfigured ? 'dLocal activo' : 'dLocal sin config'}
                  </p>
                </div>
              </div>
              <ForecastPanel
                domain="Finance"
                title="Proyección · Finance"
                features={forecastFeatures}
                orgId={organizationId}
              />
            </div>
          )}

          {tab === 'operaciones' && (
            <div
              role="tabpanel"
              aria-labelledby="fintech-tab-operaciones"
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
                  <Download className="h-4 w-4" /> Exportar CSV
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
                  <Plus className="h-4 w-4" /> Nueva operación
                </button>
              </div>

              {formOpen && (
                <form
                  onSubmit={saveItem}
                  className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 sm:grid-cols-2"
                >
                  <div>
                    <label className={labelCls} htmlFor="fin-name">
                      Nombre *
                    </label>
                    <input
                      id="fin-name"
                      required
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="fin-status">
                      Estado
                    </label>
                    <select
                      id="fin-status"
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
                    <label className={labelCls} htmlFor="fin-rev">
                      Monto (USD)
                    </label>
                    <input
                      id="fin-rev"
                      type="number"
                      min="0"
                      step="any"
                      value={itemRevenue}
                      onChange={(e) => setItemRevenue(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="fin-data">
                      Metadatos (JSON)
                    </label>
                    <input
                      id="fin-data"
                      value={itemDataJson}
                      onChange={(e) => setItemDataJson(e.target.value)}
                      placeholder='{"moneda": "UYU"}'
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
                aria-label="Tabla de operaciones fintech"
                className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60"
              >
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Operaciones financieras de la organización</caption>
                  <thead className="bg-slate-950/60 text-xs uppercase text-slate-400">
                    <tr>
                      <th scope="col" className="px-4 py-3">
                        Nombre
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Estado
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Monto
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
                          Sin operaciones registradas.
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

          {tab === 'mercado' && (
            <div
              role="tabpanel"
              aria-labelledby="fintech-tab-mercado"
              tabIndex={0}
              className="space-y-6"
            >
              <TasadorPanel />
              <form
                onSubmit={pushObservation}
                className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-5 sm:grid-cols-4"
              >
                <div className="sm:col-span-4">
                  <h2 className="text-sm font-semibold text-white">
                    Ingestar observación de mercado (client_push)
                  </h2>
                </div>
                <div>
                  <label className={labelCls} htmlFor="obs-key">
                    Dataset key
                  </label>
                  <input
                    id="obs-key"
                    required
                    value={obsKey}
                    onChange={(e) => setObsKey(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="obs-val">
                    Valor *
                  </label>
                  <input
                    id="obs-val"
                    type="number"
                    step="any"
                    required
                    value={obsValue}
                    onChange={(e) => setObsValue(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="obs-cur">
                    Moneda
                  </label>
                  <select
                    id="obs-cur"
                    value={obsCurrency}
                    onChange={(e) => setObsCurrency(e.target.value)}
                    className={inputCls}
                  >
                    <option value="UYU">UYU</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <button type="submit" disabled={obsSaving} className={btnPrimary}>
                    {obsSaving ? 'Publicando…' : 'Publicar'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {tab === 'api' && (
            <div
              role="tabpanel"
              aria-labelledby="fintech-tab-api"
              tabIndex={0}
              className="space-y-6"
            >
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                      <CreditCard className="h-4 w-4 text-emerald-400" />
                      Plan API de Tasación y Datos
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      USD {DATA_PRICING.apiAccess.monthlyFeeUSD}/mes ·{' '}
                      {DATA_PRICING.apiAccess.apiCallsIncluded?.toLocaleString('es-UY')} llamadas
                      incluidas · Overage USD {DATA_PRICING.apiAccess.overagePerCallUSD}/llamada.
                    </p>
                  </div>
                  {sub?.status === 'active' ? (
                    <span className="rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300">
                      Suscripción activa ({sub.api_calls_used ?? 0} llamadas)
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void startCheckout()}
                      disabled={checkoutBusy}
                      className={btnPrimary}
                    >
                      {checkoutBusy ? 'Redirigiendo…' : 'Suscribir con Mercado Pago'}
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
                <h2 className="text-base font-semibold text-white">Claves API (`bb_*`)</h2>
                <form onSubmit={createKey} className="flex flex-wrap gap-2">
                  <label htmlFor="tas-key-name" className="sr-only">
                    Nombre de clave API
                  </label>
                  <input
                    id="tas-key-name"
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    placeholder="Nombre de la clave (ej: scoring-uy)"
                    required
                    className={`${inputCls} max-w-sm`}
                  />
                  <button type="submit" className={btnPrimary}>
                    <Plus className="h-4 w-4" /> Emitir clave
                  </button>
                </form>

                {rawCreatedKey && (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200 flex items-center justify-between gap-2">
                    <code className="break-all">{rawCreatedKey}</code>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(rawCreatedKey);
                        setCopiedKey(true);
                        setTimeout(() => setCopiedKey(false), 2000);
                      }}
                      className={btnGhost}
                    >
                      {copiedKey ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedKey ? 'Copiada' : 'Copiar'}
                    </button>
                  </div>
                )}

                {keys.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Sin claves API emitidas para esta organización.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-800 text-sm">
                    {keys.map((k) => {
                      const active = k.isActive ?? k.is_active ?? true;
                      return (
                        <li key={k.id} className="flex items-center justify-between py-2.5">
                          <div>
                            <p className="font-medium text-white">{k.name}</p>
                            <p className="text-xs text-slate-500">
                              {k.requestsThisMonth ?? k.requests_this_month ?? 0} req/mes
                            </p>
                          </div>
                          {active && (
                            <button
                              type="button"
                              onClick={() => void revokeKey(k.id)}
                              className="text-xs text-red-300 hover:underline"
                            >
                              Revocar
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
