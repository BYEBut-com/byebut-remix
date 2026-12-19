'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { authenticatedFetch } from '@/lib/api';
import { DATA_PRICING } from '@byebut/pricing';
import { ForecastPanel } from '@/components/tasacion/ForecastPanel';
import { TasadorPanel } from '@/components/dashboard/marketplace/TasadorPanel';

interface OrgOption {
  id: string;
  name: string;
}

interface RealEstateItem {
  id: string;
  title: string;
  description?: string | null;
  category?: string | null;
  status: 'active' | 'inactive' | 'archived' | 'pending';
  value?: number | null;
  metadata?: Record<string, unknown>;
  created_at?: string;
}

interface DashboardStats {
  total?: number;
  active?: number;
  totalValue?: number;
}

interface CarbonSummary {
  total_kg_co2e?: number;
  covered?: boolean;
}

interface TasacionKey {
  id: string;
  name?: string;
  prefix?: string;
  status?: string;
  created_at?: string;
}

type TabId = 'overview' | 'properties' | 'tasador' | 'monetization';

const STATUS_LABELS: Record<RealEstateItem['status'], string> = {
  active: 'Activo',
  pending: 'En revisión',
  inactive: 'Inactivo',
  archived: 'Archivado',
};

export function RealEstateHubDashboard() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [orgs, setOrgs] = useState<OrgOption[]>([]);
  const [organizationId, setOrganizationId] = useState<string>('');
  const [stats, setStats] = useState<DashboardStats>({});
  const [items, setItems] = useState<RealEstateItem[]>([]);
  const [indicatorsUy, setIndicatorsUy] = useState<Record<string, unknown> | null>(null);
  const [carbonSummary, setCarbonSummary] = useState<CarbonSummary | null>(null);
  const [apiKeys, setApiKeys] = useState<TasacionKey[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('residencial');
  const [status, setStatus] = useState<RealEstateItem['status']>('active');
  const [value, setValue] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [geoResult, setGeoResult] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Market observation & API key state
  const [obsZone, setObsZone] = useState('Montevideo - Pocitos');
  const [obsPrice, setObsPrice] = useState('');
  const [newKeyName, setNewKeyName] = useState('');

  const loadOrganizations = useCallback(async () => {
    try {
      const res = await authenticatedFetch('/api/v1/organizations');
      if (!res.ok) return;
      const data = await res.json();
      const list: OrgOption[] = Array.isArray(data) ? data : data?.organizations || [];
      setOrgs(list);
      if (list.length > 0) {
        setOrganizationId((prev) => prev || list[0].id);
      }
    } catch {
      // Non-fatal
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashRes, itemsRes, indRes, keysRes] = await Promise.all([
        authenticatedFetch('/api/v1/real-estate/dashboard'),
        authenticatedFetch('/api/v1/real-estate/items'),
        authenticatedFetch('/api/v1/external/indicators/UY'),
        authenticatedFetch('/api/v1/tasacion-keys'),
      ]);

      if (dashRes.ok) {
        const d = await dashRes.json();
        setStats(d?.stats || d || {});
      }
      if (itemsRes.ok) {
        const it = await itemsRes.json();
        setItems(Array.isArray(it) ? it : it?.items || []);
      } else {
        setError(`No se pudieron cargar propiedades (${itemsRes.status}).`);
      }
      if (indRes.ok) {
        const ind = await indRes.json();
        setIndicatorsUy(ind?.data || ind || null);
      }
      if (keysRes.ok) {
        const k = await keysRes.json();
        setApiKeys(Array.isArray(k) ? k : k?.keys || []);
      }

      if (organizationId) {
        const cRes = await authenticatedFetch(`/api/v1/carbon/org/${organizationId}/report`);
        if (cRes.ok) {
          const cData = await cRes.json();
          setCarbonSummary(cData);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de red cargando Real Estate.');
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void loadOrganizations();
  }, [loadOrganizations]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleGeocode = async () => {
    if (!address.trim()) return;
    setGeoResult(null);
    try {
      const res = await authenticatedFetch(
        `/api/v1/external/geocode?q=${encodeURIComponent(address.trim())}`
      );
      if (!res.ok) {
        setGeoResult(`Geocodificación no disponible (${res.status}).`);
        return;
      }
      const data = await res.json();
      const first = Array.isArray(data?.results) ? data.results[0] : data;
      if (first?.lat && first?.lon) {
        setGeoResult(`Coordenadas: ${first.lat}, ${first.lon} (${first.display_name || address})`);
      } else {
        setGeoResult('Sin resultados exactos para esa dirección.');
      }
    } catch {
      setGeoResult('Error consultando servicio de geocodificación.');
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const payload = {
        title: title.trim(),
        category,
        status,
        value: value ? Number(value) : undefined,
        description: description.trim() || undefined,
        metadata: address.trim() ? { address: address.trim() } : undefined,
      };
      const url = editingId
        ? `/api/v1/real-estate/items/${editingId}`
        : '/api/v1/real-estate/items';
      const method = editingId ? 'PUT' : 'POST';
      const res = await authenticatedFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        setError(`Error guardando propiedad (${res.status}).`);
      } else {
        setNotice(editingId ? 'Propiedad actualizada.' : 'Propiedad creada.');
        setEditingId(null);
        setTitle('');
        setValue('');
        setAddress('');
        setDescription('');
        await loadData();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando propiedad.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteItem = async (id: string) => {
    setNotice(null);
    setError(null);
    try {
      const res = await authenticatedFetch(`/api/v1/real-estate/items/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        setError(`No se pudo eliminar (${res.status}).`);
        return;
      }
      setNotice('Propiedad eliminada.');
      await loadData();
    } catch {
      setError('Error eliminando propiedad.');
    }
  };

  const handleExportCsv = () => {
    const headers = ['id', 'title', 'category', 'status', 'value', 'created_at'];
    const rows = items.map((i) =>
      [i.id, i.title, i.category || '', i.status, i.value ?? '', i.created_at || '']
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(',')
    );
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `real-estate-items-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleObserveMarket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!obsPrice) return;
    setNotice(null);
    try {
      const res = await authenticatedFetch('/api/v1/market-data/observe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vertical: 'real-estate',
          zone: obsZone,
          price_usd: Number(obsPrice),
        }),
      });
      if (res.ok) {
        setNotice('Observación de mercado registrada.');
        setObsPrice('');
      } else {
        setError(`Error registrando observación (${res.status}).`);
      }
    } catch {
      setError('Error de red al registrar observación.');
    }
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    try {
      const res = await authenticatedFetch('/api/v1/tasacion-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newKeyName.trim() }),
      });
      if (res.ok) {
        setNotice('API key creada.');
        setNewKeyName('');
        await loadData();
      } else {
        setError(`No se pudo crear la API key (${res.status}).`);
      }
    } catch {
      setError('Error creando API key.');
    }
  };

  const handleDeleteKey = async (id: string) => {
    try {
      const res = await authenticatedFetch(`/api/v1/tasacion-keys/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setNotice('API key revocada.');
        await loadData();
      }
    } catch {
      setError('Error revocando API key.');
    }
  };

  const handleCheckout = async () => {
    try {
      const res = await authenticatedFetch('/api/v1/tasacion-keys/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: 'pro', vertical: 'real-estate' }),
      });
      if (!res.ok) {
        setError(`Checkout no disponible (${res.status}).`);
        return;
      }
      const data = await res.json();
      if (data?.init_point) {
        window.open(data.init_point, '_blank', 'noopener,noreferrer');
      } else {
        setNotice('Preferencia de Mercado Pago generada.');
      }
    } catch {
      setError('Error iniciando Mercado Pago Checkout.');
    }
  };

  const tabs: { id: TabId; label: string }[] = [
    { id: 'overview', label: 'Resumen' },
    { id: 'properties', label: 'Propiedades' },
    { id: 'tasador', label: 'Mercado UY y Tasador' },
    { id: 'monetization', label: 'API y Monetización' },
  ];

  return (
    <div className="space-y-6 p-4 md:p-6">
      <header className="flex flex-col gap-4 border-b border-white/[0.08] pb-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Hub Real Estate & Tasación</h1>
          <p className="text-sm text-slate-400">
            Cartera inmobiliaria, valuación comparable Uruguay, huella de carbono edilicia y API de
            tasación.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {orgs.length > 0 && (
            <div className="flex items-center gap-2">
              <label htmlFor="re-org-select" className="text-xs font-medium text-slate-400">
                Organización
              </label>
              <select
                id="re-org-select"
                value={organizationId}
                onChange={(e) => setOrganizationId(e.target.value)}
                className="rounded-lg border border-white/[0.12] bg-[#151B2E] px-3 py-1.5 text-sm text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
              >
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            className="rounded-lg border border-white/[0.12] bg-[#151B2E] px-3 py-1.5 text-sm font-medium text-slate-200 transition-colors hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
          >
            Exportar CSV
          </button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {notice}
        </div>
      )}

      <div
        role="tablist"
        aria-label="Secciones de Real Estate"
        className="flex flex-wrap gap-2 border-b border-white/[0.08]"
      >
        {tabs.map((t) => {
          const selected = activeTab === t.id;
          return (
            <button
              key={t.id}
              role="tab"
              type="button"
              id={`tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`panel-${t.id}`}
              onClick={() => setActiveTab(t.id)}
              className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 ${
                selected
                  ? 'border-emerald-400 text-emerald-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'overview' && (
        <section
          id="panel-overview"
          role="tabpanel"
          aria-labelledby="tab-overview"
          className="space-y-6"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <p className="text-xs font-medium text-slate-500">Propiedades registradas</p>
              <p className="mt-1 text-2xl font-bold text-white">{stats.total ?? items.length}</p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <p className="text-xs font-medium text-slate-500">Activas</p>
              <p className="mt-1 text-2xl font-bold text-emerald-400">
                {stats.active ?? items.filter((i) => i.status === 'active').length}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <p className="text-xs font-medium text-slate-500">Valor cartera declarado</p>
              <p className="mt-1 text-2xl font-bold text-white">
                USD{' '}
                {(
                  stats.totalValue ?? items.reduce((acc, i) => acc + (i.value || 0), 0)
                ).toLocaleString('es-UY')}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <p className="text-xs font-medium text-slate-500">Huella carbono org</p>
              <p className="mt-1 text-2xl font-bold text-white">
                {carbonSummary?.total_kg_co2e !== undefined
                  ? `${carbonSummary.total_kg_co2e.toLocaleString('es-UY')} kg CO2e`
                  : 'Sin datos org'}
              </p>
            </div>
          </div>

          {indicatorsUy && (
            <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <h2 className="text-sm font-semibold text-slate-300">
                Indicadores Macro Uruguay (BCU / INE)
              </h2>
              <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                {Object.entries(indicatorsUy).map(([key, value]) => (
                  <div
                    key={key}
                    className="flex items-baseline justify-between gap-3 border-b border-white/[0.05] pb-1.5 last:border-b-0"
                  >
                    <dt className="text-xs text-slate-500 capitalize">{key.replace(/_/g, ' ')}</dt>
                    <dd className="text-xs font-medium text-slate-200 text-right">
                      {typeof value === 'number'
                        ? value.toLocaleString('es-UY')
                        : typeof value === 'string' || typeof value === 'boolean'
                          ? String(value)
                          : Array.isArray(value)
                            ? `${value.length} ítems`
                            : value && typeof value === 'object'
                              ? 'Ver detalle'
                              : '—'}
                    </dd>
                  </div>
                ))}
              </dl>
              <details className="mt-3">
                <summary className="cursor-pointer text-xs font-medium text-slate-400 transition-colors hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 rounded">
                  Ver JSON completo
                </summary>
                <pre className="mt-2 max-h-40 overflow-auto rounded bg-white/[0.04] p-3 text-xs text-slate-300">
                  {JSON.stringify(indicatorsUy, null, 2)}
                </pre>
              </details>
            </div>
          )}

          <ForecastPanel
            domain="Housing"
            title="Proyección Inmobiliaria (Housing)"
            features={{ m2: 100, zona: 1, antiguedad: 10, dormitorios: 2 }}
            orgId={organizationId || undefined}
          />
        </section>
      )}

      {activeTab === 'properties' && (
        <section
          id="panel-properties"
          role="tabpanel"
          aria-labelledby="tab-properties"
          className="space-y-6"
        >
          <form
            onSubmit={handleSaveItem}
            className="grid grid-cols-1 gap-4 rounded-xl border border-white/[0.08] bg-[#151B2E] p-4 md:grid-cols-2"
          >
            <div>
              <label htmlFor="re-title" className="block text-xs font-medium text-slate-300">
                Título / Padrón
              </label>
              <input
                id="re-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="Ej. Apartamento 2D Pocitos"
                className="mt-1 w-full rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200"
              />
            </div>
            <div>
              <label htmlFor="re-category" className="block text-xs font-medium text-slate-300">
                Categoría
              </label>
              <select
                id="re-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200"
              >
                <option value="residencial">Residencial</option>
                <option value="comercial">Comercial</option>
                <option value="industrial">Industrial / Logístico</option>
                <option value="terreno">Terreno</option>
              </select>
            </div>
            <div>
              <label htmlFor="re-value" className="block text-xs font-medium text-slate-300">
                Valor estimado (USD)
              </label>
              <input
                id="re-value"
                type="number"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="185000"
                className="mt-1 w-full rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200"
              />
            </div>
            <div>
              <label htmlFor="re-status" className="block text-xs font-medium text-slate-300">
                Estado
              </label>
              <select
                id="re-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as RealEstateItem['status'])}
                className="mt-1 w-full rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200"
              >
                <option value="active">Activo</option>
                <option value="pending">En revisión</option>
                <option value="inactive">Inactivo</option>
                <option value="archived">Archivado</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="re-address" className="block text-xs font-medium text-slate-300">
                Dirección (para geocodificación)
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  id="re-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Bulevar España 2500, Montevideo"
                  className="flex-1 rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200"
                />
                <button
                  type="button"
                  onClick={handleGeocode}
                  className="rounded-lg border border-white/[0.12] bg-[#151B2E] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
                >
                  Geocodificar
                </button>
              </div>
              {geoResult && <p className="mt-1 text-xs text-slate-400">{geoResult}</p>}
            </div>
            <div className="md:col-span-2">
              <label htmlFor="re-desc" className="block text-xs font-medium text-slate-300">
                Notas
              </label>
              <textarea
                id="re-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 w-full rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200"
              />
            </div>
            <div className="flex gap-2 md:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {editingId ? 'Actualizar propiedad' : 'Agregar propiedad'}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setTitle('');
                    setValue('');
                    setDescription('');
                  }}
                  className="rounded-lg border border-white/[0.12] px-4 py-2 text-sm text-slate-300"
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>

          <div
            className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#151B2E]"
            tabIndex={0}
          >
            <table className="min-w-full divide-y divide-white/[0.06] text-sm">
              <caption className="sr-only">Listado de propiedades inmobiliarias</caption>
              <thead className="bg-white/[0.04] text-left text-xs font-semibold text-slate-400">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Título
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Categoría
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Estado
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Valor (USD)
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6" aria-busy="true">
                      <div className="flex items-center justify-center gap-2" aria-label="Cargando">
                        <span className="h-2 w-28 animate-pulse rounded bg-white/[0.08]" />
                        <span className="h-2 w-20 animate-pulse rounded bg-white/[0.08] [animation-delay:120ms]" />
                        <span className="h-2 w-24 animate-pulse rounded bg-white/[0.08] [animation-delay:240ms]" />
                      </div>
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                      Sin propiedades registradas.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr key={item.id} className="transition-colors hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-medium text-white">{item.title}</td>
                      <td className="px-4 py-3 text-slate-400">{item.category || '—'}</td>
                      <td className="px-4 py-3 text-slate-400">
                        {STATUS_LABELS[item.status] || item.status}
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        {item.value !== null && item.value !== undefined
                          ? item.value.toLocaleString('es-UY')
                          : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            aria-label={`Editar ${item.title}`}
                            onClick={() => {
                              setEditingId(item.id);
                              setTitle(item.title);
                              setCategory(item.category || 'residencial');
                              setStatus(item.status);
                              setValue(
                                item.value !== null && item.value !== undefined
                                  ? String(item.value)
                                  : ''
                              );
                              setDescription(item.description || '');
                            }}
                            className="rounded text-xs font-medium text-emerald-400 transition-colors hover:text-emerald-300 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            aria-label={`Eliminar ${item.title}`}
                            onClick={() => handleDeleteItem(item.id)}
                            className="rounded text-xs font-medium text-red-400 transition-colors hover:text-red-300 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/50"
                          >
                            Eliminar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'tasador' && (
        <section
          id="panel-tasador"
          role="tabpanel"
          aria-labelledby="tab-tasador"
          className="space-y-6"
        >
          <TasadorPanel />
          <form
            onSubmit={handleObserveMarket}
            className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4"
          >
            <h2 className="text-sm font-semibold text-slate-300">
              Registrar observación de mercado
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="obs-zone" className="block text-xs font-medium text-slate-300">
                  Zona
                </label>
                <input
                  id="obs-zone"
                  value={obsZone}
                  onChange={(e) => setObsZone(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200"
                />
              </div>
              <div>
                <label htmlFor="obs-price" className="block text-xs font-medium text-slate-300">
                  Precio observado (USD)
                </label>
                <input
                  id="obs-price"
                  type="number"
                  value={obsPrice}
                  onChange={(e) => setObsPrice(e.target.value)}
                  required
                  className="mt-1 w-full rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full rounded-lg bg-white/[0.08] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
                >
                  Enviar observación
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {activeTab === 'monetization' && (
        <section
          id="panel-monetization"
          role="tabpanel"
          aria-labelledby="tab-monetization"
          className="space-y-6"
        >
          <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-white">
                  API de Tasación & Datos Inmobiliarios
                </h2>
                <p className="text-xs text-slate-400">
                  Acceso programático a valuación comparable y datos de mercado (
                  {DATA_PRICING?.api_access
                    ? `$${DATA_PRICING.api_access.monthlyFeeUSD}/mes`
                    : 'Planes Data API'}
                  ).
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCheckout}
                  className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700"
                >
                  Suscribir con Mercado Pago
                </button>
                <Link
                  href="/pricing"
                  className="rounded-lg border border-white/[0.12] bg-[#151B2E] px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
                >
                  Ver planes
                </Link>
              </div>
            </div>

            <form onSubmit={handleCreateKey} className="mt-4 flex gap-2">
              <label htmlFor="new-key-name" className="sr-only">
                Nombre de API key
              </label>
              <input
                id="new-key-name"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="Nombre de nueva API key (ej. Portal Inmobiliario)"
                className="flex-1 rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200"
              />
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500"
              >
                Crear API key
              </button>
            </form>

            <div className="mt-4 space-y-2">
              {apiKeys.length === 0 ? (
                <p className="text-xs text-slate-500">No hay API keys activas.</p>
              ) : (
                apiKeys.map((k) => (
                  <div
                    key={k.id}
                    className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.04] px-3 py-2 text-sm"
                  >
                    <div>
                      <span className="font-medium text-slate-300">{k.name || k.id}</span>
                      {k.prefix && (
                        <span className="ml-2 font-mono text-xs text-slate-500">{k.prefix}***</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteKey(k.id)}
                      className="text-xs font-medium text-red-400 hover:underline"
                    >
                      Revocar
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
