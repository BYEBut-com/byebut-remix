'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { authenticatedFetch } from '@/lib/api';
import { ForecastPanel } from '@/components/tasacion/ForecastPanel';
import CarbonProductsPanel from '@/components/carbon/CarbonProductsPanel';

interface OrgOption {
  id: string;
  name: string;
}

interface ManufacturingItem {
  id: string;
  title: string;
  category?: string | null;
  status: 'active' | 'inactive' | 'archived' | 'pending';
  value?: number | null;
  created_at?: string;
}

interface CarbonKey {
  id: string;
  name?: string;
  prefix?: string;
}

type TabId = 'overview' | 'production' | 'esrs-products' | 'api-monetization';

export function ManufacturingHubDashboard() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [orgs, setOrgs] = useState<OrgOption[]>([]);
  const [organizationId, setOrganizationId] = useState('');
  const [stats, setStats] = useState<{ total?: number; active?: number }>({});
  const [items, setItems] = useState<ManufacturingItem[]>([]);
  const [esrsE1, setEsrsE1] = useState<Record<string, unknown> | null>(null);
  const [apiKeys, setApiKeys] = useState<CarbonKey[]>([]);
  const [newKeyName, setNewKeyName] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('linea-produccion');
  const [value, setValue] = useState('');

  const loadOrganizations = useCallback(async () => {
    try {
      const res = await authenticatedFetch('/api/v1/organizations');
      if (!res.ok) return;
      const data = await res.json();
      const list: OrgOption[] = Array.isArray(data) ? data : data?.organizations || [];
      setOrgs(list);
      if (list.length > 0) setOrganizationId((prev) => prev || list[0].id);
    } catch {
      // Non-fatal
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashRes, itemsRes] = await Promise.all([
        authenticatedFetch('/api/v1/manufacturing/dashboard'),
        authenticatedFetch('/api/v1/manufacturing/items'),
      ]);

      if (dashRes.ok) {
        const d = await dashRes.json();
        setStats(d?.stats || d || {});
      }
      if (itemsRes.ok) {
        const it = await itemsRes.json();
        setItems(Array.isArray(it) ? it : it?.items || []);
      } else {
        setError(`Error cargando manufactura (${itemsRes.status}).`);
      }

      if (organizationId) {
        const [esrsRes, keysRes] = await Promise.all([
          authenticatedFetch(`/api/v1/carbon/org/${organizationId}/esrs/e1`),
          authenticatedFetch(`/api/v1/carbon/org/${organizationId}/api-keys`),
        ]);
        if (esrsRes.ok) setEsrsE1(await esrsRes.json());
        if (keysRes.ok) {
          const k = await keysRes.json();
          setApiKeys(Array.isArray(k) ? k : k?.keys || []);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando manufactura.');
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setNotice(null);
    try {
      const url = editingId
        ? `/api/v1/manufacturing/items/${editingId}`
        : '/api/v1/manufacturing/items';
      const res = await authenticatedFetch(url, {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          category,
          status: 'active',
          value: value ? Number(value) : undefined,
        }),
      });
      if (res.ok) {
        setNotice(editingId ? 'Línea actualizada.' : 'Línea registrada.');
        setEditingId(null);
        setTitle('');
        setValue('');
        await loadData();
      } else {
        setError(`Error guardando (${res.status}).`);
      }
    } catch {
      setError('Error guardando ítem.');
    }
  };

  const handleDelete = async (id: string) => {
    const res = await authenticatedFetch(`/api/v1/manufacturing/items/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setNotice('Ítem eliminado.');
      await loadData();
    }
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organizationId || !newKeyName.trim()) return;
    const res = await authenticatedFetch(`/api/v1/carbon/org/${organizationId}/api-keys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newKeyName.trim() }),
    });
    if (res.ok) {
      setNotice('API key creada.');
      setNewKeyName('');
      await loadData();
    }
  };

  const handleDeleteKey = async (keyId: string) => {
    if (!organizationId) return;
    const res = await authenticatedFetch(`/api/v1/carbon/org/${organizationId}/api-keys/${keyId}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      setNotice('API key revocada.');
      await loadData();
    }
  };

  const tabs: { id: TabId; label: string }[] = [
    { id: 'overview', label: 'Resumen' },
    { id: 'production', label: 'Producción' },
    { id: 'esrs-products', label: 'Productos & ESRS E1' },
    { id: 'api-monetization', label: 'API Keys & Planes' },
  ];

  return (
    <div className="space-y-6 p-4 md:p-6">
      <header className="flex flex-col gap-4 border-b border-white/[0.08] pb-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Hub Manufactura & Huella Industrial</h1>
          <p className="text-sm text-slate-400">
            Líneas de producción, huella de producto (PCF), reporte ESRS E1 y proyección industrial.
          </p>
        </div>
        {orgs.length > 0 && (
          <div className="flex items-center gap-2">
            <label htmlFor="mfg-org" className="text-xs font-medium text-slate-400">
              Organización
            </label>
            <select
              id="mfg-org"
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
        aria-label="Secciones de Manufactura"
        className="flex flex-wrap gap-2 border-b border-white/[0.08]"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            id={`tab-${t.id}`}
            aria-selected={activeTab === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setActiveTab(t.id)}
            className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 ${
              activeTab === t.id
                ? 'border-emerald-400 text-emerald-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <section
          id="panel-overview"
          role="tabpanel"
          aria-labelledby="tab-overview"
          className="space-y-6"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <p className="text-xs font-medium text-slate-500">Líneas / Activos</p>
              <p className="mt-1 text-2xl font-bold text-white">{stats.total ?? items.length}</p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <p className="text-xs font-medium text-slate-500">Activas</p>
              <p className="mt-1 text-2xl font-bold text-emerald-400">
                {stats.active ?? items.filter((i) => i.status === 'active').length}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <p className="text-xs font-medium text-slate-500">API Keys Org</p>
              <p className="mt-1 text-2xl font-bold text-white">{apiKeys.length}</p>
            </div>
          </div>

          <ForecastPanel
            domain="IndustrialEngineering"
            title="Proyección Industrial (IndustrialEngineering)"
            features={{ unidades: 1000, energia_kwh: 450, turno: 2, desperdicio: 5 }}
            orgId={organizationId || undefined}
          />
        </section>
      )}

      {activeTab === 'production' && (
        <section
          id="panel-production"
          role="tabpanel"
          aria-labelledby="tab-production"
          className="space-y-6"
        >
          <form
            onSubmit={handleSave}
            className="grid grid-cols-1 gap-4 rounded-xl border border-white/[0.08] bg-[#151B2E] p-4 md:grid-cols-4"
          >
            <div>
              <label htmlFor="mfg-title" className="block text-xs font-medium text-slate-300">
                Línea / Proceso
              </label>
              <input
                id="mfg-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200"
              />
            </div>
            <div>
              <label htmlFor="mfg-cat" className="block text-xs font-medium text-slate-300">
                Categoría
              </label>
              <select
                id="mfg-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200"
              >
                <option value="linea-produccion">Línea de producción</option>
                <option value="empaque">Empaque</option>
                <option value="calidad">Control de calidad</option>
              </select>
            </div>
            <div>
              <label htmlFor="mfg-val" className="block text-xs font-medium text-slate-300">
                Capacidad / Valor
              </label>
              <input
                id="mfg-val"
                type="number"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="mt-1 w-full rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500"
              >
                {editingId ? 'Actualizar' : 'Agregar'}
              </button>
            </div>
          </form>

          <div
            className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#151B2E]"
            tabIndex={0}
          >
            <table className="min-w-full divide-y divide-white/[0.06] text-sm">
              <caption className="sr-only">Líneas de producción</caption>
              <thead className="bg-white/[0.04] text-left text-xs font-semibold text-slate-400">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Título
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Categoría
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Valor
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6" aria-busy="true">
                      <div className="flex items-center justify-center gap-2" aria-label="Cargando">
                        <span className="h-2 w-28 animate-pulse rounded bg-white/[0.08]" />
                        <span className="h-2 w-20 animate-pulse rounded bg-white/[0.08] [animation-delay:120ms]" />
                        <span className="h-2 w-24 animate-pulse rounded bg-white/[0.08] [animation-delay:240ms]" />
                      </div>
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                      Sin registros.
                    </td>
                  </tr>
                ) : (
                  items.map((i) => (
                    <tr key={i.id} className="transition-colors hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-medium text-white">{i.title}</td>
                      <td className="px-4 py-3 text-slate-400">{i.category || '—'}</td>
                      <td className="px-4 py-3 text-slate-300">{i.value ?? '—'}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            aria-label={`Editar ${i.title}`}
                            onClick={() => {
                              setEditingId(i.id);
                              setTitle(i.title);
                              setCategory(i.category || 'linea-produccion');
                              setValue(
                                i.value !== null && i.value !== undefined ? String(i.value) : ''
                              );
                            }}
                            className="rounded text-xs font-medium text-emerald-400 transition-colors hover:text-emerald-300 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            aria-label={`Eliminar ${i.title}`}
                            onClick={() => handleDelete(i.id)}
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

      {activeTab === 'esrs-products' && (
        <section
          id="panel-esrs-products"
          role="tabpanel"
          aria-labelledby="tab-esrs-products"
          className="space-y-6"
        >
          {organizationId ? (
            <CarbonProductsPanel orgId={organizationId} />
          ) : (
            <p className="text-sm text-slate-400">
              Seleccioná una organización para gestionar huella de producto.
            </p>
          )}
          {esrsE1 && (
            <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <h2 className="text-sm font-semibold text-slate-300">Reporte ESRS E1</h2>
              <pre className="mt-2 max-h-48 overflow-auto rounded bg-white/[0.04] p-3 text-xs text-slate-300">
                {JSON.stringify(esrsE1, null, 2)}
              </pre>
            </div>
          )}
        </section>
      )}

      {activeTab === 'api-monetization' && (
        <section
          id="panel-api-monetization"
          role="tabpanel"
          aria-labelledby="tab-api-monetization"
          className="space-y-4"
        >
          <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">
                API Keys de Carbono / Manufactura
              </h2>
              <Link
                href="/pricing"
                className="rounded-lg border border-white/[0.12] bg-[#151B2E] px-3 py-1.5 text-sm text-slate-200 transition-colors hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
              >
                Ver planes
              </Link>
            </div>
            <form onSubmit={handleCreateKey} className="mt-4 flex gap-2">
              <label htmlFor="mfg-key" className="sr-only">
                Nombre API key
              </label>
              <input
                id="mfg-key"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="Nombre de API key ERP/MES"
                className="flex-1 rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200"
              />
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
              >
                Crear
              </button>
            </form>
            <div className="mt-4 space-y-2">
              {apiKeys.map((k) => (
                <div
                  key={k.id}
                  className="flex items-center justify-between rounded bg-white/[0.04] px-3 py-2 text-sm"
                >
                  <span>{k.name || k.id}</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteKey(k.id)}
                    className="text-xs text-red-400 hover:underline"
                  >
                    Revocar
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
