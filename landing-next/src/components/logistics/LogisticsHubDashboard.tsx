'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { authenticatedFetch } from '@/lib/api';
import { ForecastPanel } from '@/components/tasacion/ForecastPanel';
import { CustodyPanel } from '@/components/logistics/CustodyPanel';

interface OrgOption {
  id: string;
  name: string;
}

interface LogisticsItem {
  id: string;
  title: string;
  category?: string | null;
  status: 'active' | 'inactive' | 'archived' | 'pending';
  value?: number | null;
  description?: string | null;
  created_at?: string;
}

interface DeviceItem {
  id: string;
  device_id: string;
  device_type?: string;
  status?: string;
}

interface CarbonActivity {
  id: string;
  category?: string;
  description?: string;
  kg_co2e?: number;
  created_at?: string;
}

type TabId = 'overview' | 'custody' | 'operations' | 'fleet-carbon' | 'monetization';

// Dark theme — el dashboard es dark-only (#0B0F19 / superficies #151B2E).
const inputCls =
  'mt-1 w-full rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40';
const labelCls = 'block text-xs font-medium text-slate-300';

export function LogisticsHubDashboard() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [orgs, setOrgs] = useState<OrgOption[]>([]);
  const [organizationId, setOrganizationId] = useState('');
  const [stats, setStats] = useState<{ total?: number; active?: number; totalValue?: number }>({});
  const [items, setItems] = useState<LogisticsItem[]>([]);
  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [activities, setActivities] = useState<CarbonActivity[]>([]);
  const [tradeInfo, setTradeInfo] = useState<Record<string, unknown> | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('ruta');
  const [status, setStatus] = useState<LogisticsItem['status']>('active');
  const [value, setValue] = useState('');
  const [geoQuery, setGeoQuery] = useState('');
  const [geoResult, setGeoResult] = useState<string | null>(null);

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
      const [dashRes, itemsRes, devRes, tradeRes] = await Promise.all([
        authenticatedFetch('/api/v1/logistics/dashboard'),
        authenticatedFetch('/api/v1/logistics/items'),
        authenticatedFetch('/api/v1/devices/list'),
        authenticatedFetch('/api/v1/external/trade'),
      ]);

      if (dashRes.ok) {
        const d = await dashRes.json();
        setStats(d?.stats || d || {});
      }
      if (itemsRes.ok) {
        const it = await itemsRes.json();
        setItems(Array.isArray(it) ? it : it?.items || []);
      } else {
        setError(`Error cargando operaciones logísticas (${itemsRes.status}).`);
      }
      if (devRes.ok) {
        const dv = await devRes.json();
        setDevices(Array.isArray(dv) ? dv : dv?.devices || []);
      }
      if (tradeRes.ok) {
        const tr = await tradeRes.json();
        setTradeInfo(tr?.data || tr || null);
      }

      if (organizationId) {
        const actRes = await authenticatedFetch(`/api/v1/carbon/org/${organizationId}/activities`);
        if (actRes.ok) {
          const actData = await actRes.json();
          setActivities(Array.isArray(actData) ? actData : actData?.activities || []);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando logística.');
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
    if (!geoQuery.trim()) return;
    setGeoResult(null);
    try {
      const res = await authenticatedFetch(
        `/api/v1/external/geocode?q=${encodeURIComponent(geoQuery.trim())}`
      );
      if (!res.ok) {
        setGeoResult(`Geocodificación no disponible (${res.status}).`);
        return;
      }
      const data = await res.json();
      const first = Array.isArray(data?.results) ? data.results[0] : data;
      setGeoResult(
        first?.lat && first?.lon
          ? `${first.lat}, ${first.lon} — ${first.display_name || geoQuery}`
          : 'Sin resultados.'
      );
    } catch {
      setGeoResult('Error consultando geocodificación.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setNotice(null);
    setError(null);
    try {
      const payload = {
        title: title.trim(),
        category,
        status,
        value: value ? Number(value) : undefined,
      };
      const url = editingId ? `/api/v1/logistics/items/${editingId}` : '/api/v1/logistics/items';
      const res = await authenticatedFetch(url, {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        setError(`Error guardando operación (${res.status}).`);
        return;
      }
      setNotice(editingId ? 'Operación actualizada.' : 'Operación creada.');
      setEditingId(null);
      setTitle('');
      setValue('');
      await loadData();
    } catch {
      setError('Error guardando operación.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await authenticatedFetch(`/api/v1/logistics/items/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setNotice('Operación eliminada.');
        await loadData();
      }
    } catch {
      setError('Error eliminando operación.');
    }
  };

  const handleExportCsv = () => {
    const headers = ['id', 'title', 'category', 'status', 'value', 'created_at'];
    const rows = items.map((i) =>
      [i.id, i.title, i.category || '', i.status, i.value ?? '', i.created_at || '']
        .map((c) => `"${String(c).replace(/"/g, '""')}"`)
        .join(',')
    );
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logistics-items-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: { id: TabId; label: string }[] = [
    { id: 'overview', label: 'Resumen' },
    { id: 'custody', label: 'Cadena de Custodia' },
    { id: 'operations', label: 'Operaciones & Rutas' },
    { id: 'fleet-carbon', label: 'Flota & Carbono' },
    { id: 'monetization', label: 'Planes' },
  ];

  return (
    <div className="space-y-6 p-4 md:p-6">
      <header className="flex flex-col gap-4 border-b border-white/[0.08] pb-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Hub Logística & Transporte</h1>
          <p className="text-sm text-slate-400">
            Rutas, despachos, comercio exterior, flota conectada y emisiones de transporte.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {orgs.length > 0 && (
            <div className="flex items-center gap-2">
              <label htmlFor="log-org" className="text-xs font-medium text-slate-400">
                Organización
              </label>
              <select
                id="log-org"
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
        aria-label="Secciones de Logística"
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
              <p className="text-xs font-medium text-slate-500">Operaciones registradas</p>
              <p className="mt-1 text-2xl font-bold text-white">{stats.total ?? items.length}</p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <p className="text-xs font-medium text-slate-500">Dispositivos / Flota</p>
              <p className="mt-1 text-2xl font-bold text-white">{devices.length}</p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <p className="text-xs font-medium text-slate-500">Actividades carbono</p>
              <p className="mt-1 text-2xl font-bold text-emerald-400">{activities.length}</p>
            </div>
          </div>

          {tradeInfo && tradeInfo.success !== false && tradeInfo.data != null && (
            <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <h2 className="text-sm font-semibold text-slate-300">
                Comercio Exterior (Datos Externos)
              </h2>
              <pre className="mt-2 max-h-40 overflow-auto rounded bg-white/[0.04] p-3 text-xs text-slate-300">
                {JSON.stringify(tradeInfo.data ?? tradeInfo, null, 2)}
              </pre>
            </div>
          )}

          <ForecastPanel
            domain="Transportation"
            title="Proyección de Transporte (Transportation)"
            features={{ distancia_km: 120, carga_kg: 5000, combustible: 1, ruta: 3 }}
            orgId={organizationId || undefined}
          />
        </section>
      )}

      {activeTab === 'custody' && (
        <section id="panel-custody" role="tabpanel" aria-labelledby="tab-custody">
          <CustodyPanel orgId={organizationId} />
        </section>
      )}

      {activeTab === 'operations' && (
        <section
          id="panel-operations"
          role="tabpanel"
          aria-labelledby="tab-operations"
          className="space-y-6"
        >
          <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
            <label htmlFor="log-geo" className={labelCls}>
              Geocodificar origen / destino
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="log-geo"
                value={geoQuery}
                onChange={(e) => setGeoQuery(e.target.value)}
                placeholder="Puerto de Montevideo, Uruguay"
                className="flex-1 rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
              />
              <button
                type="button"
                onClick={handleGeocode}
                className="rounded-lg border border-white/[0.12] bg-[#151B2E] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
              >
                Buscar
              </button>
            </div>
            {geoResult && <p className="mt-1 text-xs text-slate-400">{geoResult}</p>}
          </div>

          <form
            onSubmit={handleSave}
            className="grid grid-cols-1 gap-4 rounded-xl border border-white/[0.08] bg-[#151B2E] p-4 md:grid-cols-4"
          >
            <div>
              <label htmlFor="log-title" className={labelCls}>
                Operación / Ruta
              </label>
              <input
                id="log-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="log-cat" className={labelCls}>
                Tipo
              </label>
              <select
                id="log-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputCls}
              >
                <option value="ruta">Ruta terrestre</option>
                <option value="maritimo">Marítimo</option>
                <option value="almacen">Almacén</option>
              </select>
            </div>
            <div>
              <label htmlFor="log-val" className={labelCls}>
                Costo / Carga
              </label>
              <input
                id="log-val"
                type="number"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className={inputCls}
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
              <caption className="sr-only">Operaciones logísticas</caption>
              <thead className="bg-white/[0.04] text-left text-xs font-semibold text-slate-400">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Título
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Tipo
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Estado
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
                      Sin operaciones.
                    </td>
                  </tr>
                ) : (
                  items.map((i) => (
                    <tr key={i.id} className="transition-colors hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-medium text-white">{i.title}</td>
                      <td className="px-4 py-3 text-slate-400">{i.category || '—'}</td>
                      <td className="px-4 py-3 text-slate-400">{i.status}</td>
                      <td className="px-4 py-3 text-slate-300">{i.value ?? '—'}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            aria-label={`Editar ${i.title}`}
                            onClick={() => {
                              setEditingId(i.id);
                              setTitle(i.title);
                              setCategory(i.category || 'ruta');
                              setStatus(i.status);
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

      {activeTab === 'fleet-carbon' && (
        <section
          id="panel-fleet-carbon"
          role="tabpanel"
          aria-labelledby="tab-fleet-carbon"
          className="space-y-4"
        >
          <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
            <h2 className="text-sm font-semibold text-slate-300">
              Dispositivos conectados ({devices.length})
            </h2>
            <ul className="mt-2 divide-y divide-white/[0.06] text-sm">
              {devices.length === 0 ? (
                <li className="py-2 text-slate-500">Sin dispositivos registrados.</li>
              ) : (
                devices.map((d) => (
                  <li key={d.id} className="flex justify-between py-2">
                    <span className="font-mono text-xs text-slate-300">{d.device_id}</span>
                    <span className="text-xs text-slate-500">{d.device_type || 'device'}</span>
                  </li>
                ))
              )}
            </ul>
          </div>
        </section>
      )}

      {activeTab === 'monetization' && (
        <section
          id="panel-monetization"
          role="tabpanel"
          aria-labelledby="tab-monetization"
          className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-6"
        >
          <h2 className="text-base font-semibold text-white">Monetización Logística</h2>
          <p className="mt-1 text-sm text-slate-400">
            Facturación específica de rutas y telemetría en preparación. Podés gestionar tu
            suscripción general desde la página de planes.
          </p>
          <Link
            href="/pricing"
            className="mt-4 inline-block rounded-lg bg-white/[0.08] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
          >
            Ver planes en /pricing
          </Link>
        </section>
      )}
    </div>
  );
}
