'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { authenticatedFetch } from '@/lib/api';
import { ForecastPanel } from '@/components/tasacion/ForecastPanel';
import { getVerticalSuiteMeta } from '@/lib/verticalSuites';

interface OrgOption {
  id: string;
  name: string;
}

export interface VerticalItem {
  id: string;
  title: string;
  category?: string | null;
  status: 'active' | 'inactive' | 'archived' | 'pending';
  value?: number | null;
  description?: string | null;
  created_at?: string;
}

export interface TierBHubConfig {
  verticalKey: string;
  title: string;
  subtitle: string;
  itemLabel: string;
  categories: { value: string; label: string }[];
  forecastDomain?: string;
  forecastTitle?: string;
  forecastFeatures?: Record<string, number>;
  monetizationNote: string;
}

type TabId = 'overview' | 'items' | 'monetization';

const STATUS_LABELS: Record<VerticalItem['status'], string> = {
  active: 'Activo',
  pending: 'Pendiente',
  inactive: 'Inactivo',
  archived: 'Archivado',
};

export function TierBHubDashboard({ config }: { config: TierBHubConfig }) {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [orgs, setOrgs] = useState<OrgOption[]>([]);
  const [organizationId, setOrganizationId] = useState('');
  const [stats, setStats] = useState<{ total?: number; active?: number; totalValue?: number }>({});
  const [items, setItems] = useState<VerticalItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(config.categories[0]?.value || 'general');
  const [status, setStatus] = useState<VerticalItem['status']>('active');
  const [value, setValue] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const loadOrganizations = useCallback(async () => {
    try {
      const res = await authenticatedFetch('/api/v1/organizations');
      if (!res.ok) return;
      const data = await res.json();
      const list: OrgOption[] = Array.isArray(data) ? data : data?.organizations || [];
      setOrgs(list);
      if (list.length > 0 && !organizationId) setOrganizationId(list[0].id);
    } catch {
      // Non-fatal
    }
  }, [organizationId]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const orgQuery = organizationId ? `?org_id=${encodeURIComponent(organizationId)}` : '';
      const [dashRes, itemsRes] = await Promise.all([
        authenticatedFetch(`/api/v1/${config.verticalKey}/dashboard${orgQuery}`),
        authenticatedFetch(`/api/v1/${config.verticalKey}/items${orgQuery}`),
      ]);
      if (dashRes.ok) {
        const d = await dashRes.json();
        setStats(d?.stats || d || {});
      }
      if (itemsRes.ok) {
        const it = await itemsRes.json();
        setItems(Array.isArray(it) ? it : it?.items || []);
      } else {
        setError(`No se pudieron cargar registros (${itemsRes.status}).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de red.');
    } finally {
      setLoading(false);
    }
  }, [config.verticalKey, organizationId]);

  useEffect(() => {
    void loadOrganizations();
  }, [loadOrganizations]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const url = editingId
        ? `/api/v1/${config.verticalKey}/items/${editingId}`
        : `/api/v1/${config.verticalKey}/items`;
      const res = await authenticatedFetch(url, {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          category,
          status,
          value: value ? Number(value) : undefined,
          description: description.trim() || undefined,
          org_id: organizationId || undefined,
        }),
      });
      if (!res.ok) {
        setError(`Error guardando (${res.status}).`);
      } else {
        setNotice(editingId ? 'Registro actualizado.' : 'Registro creado.');
        setEditingId(null);
        setTitle('');
        setValue('');
        setDescription('');
        await loadData();
      }
    } catch {
      setError('Error guardando registro.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await authenticatedFetch(
      `/api/v1/${config.verticalKey}/items/${id}${organizationId ? `?org_id=${encodeURIComponent(organizationId)}` : ''}`,
      {
        method: 'DELETE',
      }
    );
    if (res.ok) {
      setNotice('Registro eliminado.');
      await loadData();
    } else {
      setError(`Error eliminando (${res.status}).`);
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
    a.download = `${config.verticalKey}-items-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: { id: TabId; label: string }[] = [
    { id: 'overview', label: 'Resumen' },
    { id: 'items', label: config.itemLabel },
    { id: 'monetization', label: 'Monetización' },
  ];

  const suiteMeta = getVerticalSuiteMeta(config.verticalKey);

  return (
    <div className="space-y-6 p-4 md:p-6">
      <header className="flex flex-col gap-4 border-b border-slate-200 pb-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">{config.title}</h1>
            {suiteMeta && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                {suiteMeta.suiteLabel}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-600">{config.subtitle}</p>
        </div>
        <div className="flex items-center gap-3">
          {orgs.length > 0 && (
            <div className="flex items-center gap-2">
              <label
                htmlFor={`${config.verticalKey}-org`}
                className="text-xs font-medium text-slate-600"
              >
                Organización
              </label>
              <select
                id={`${config.verticalKey}-org`}
                value={organizationId}
                onChange={(e) => setOrganizationId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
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
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Exportar CSV
          </button>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      <div
        role="tablist"
        aria-label={`Secciones de ${config.title}`}
        className="flex flex-wrap gap-2 border-b border-slate-200"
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
            className={`border-b-2 px-4 py-2 text-sm font-medium ${
              activeTab === t.id
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-600'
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
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Total registros</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {stats.total ?? items.length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Activos</p>
              <p className="mt-1 text-2xl font-bold text-emerald-700">
                {stats.active ?? items.filter((i) => i.status === 'active').length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-medium text-slate-500">Valor acumulado</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {(stats.totalValue ?? items.reduce((a, b) => a + (b.value || 0), 0)).toLocaleString(
                  'es-UY'
                )}
              </p>
            </div>
          </div>

          {config.forecastDomain && config.forecastFeatures && (
            <ForecastPanel
              domain={config.forecastDomain}
              title={config.forecastTitle || `Proyección ${config.title}`}
              features={config.forecastFeatures}
              orgId={organizationId || undefined}
            />
          )}
        </section>
      )}

      {activeTab === 'items' && (
        <section id="panel-items" role="tabpanel" aria-labelledby="tab-items" className="space-y-6">
          <form
            onSubmit={handleSave}
            className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-4"
          >
            <div>
              <label
                htmlFor={`${config.verticalKey}-title`}
                className="block text-xs font-medium text-slate-700"
              >
                Título
              </label>
              <input
                id={`${config.verticalKey}-title`}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor={`${config.verticalKey}-cat`}
                className="block text-xs font-medium text-slate-700"
              >
                Categoría
              </label>
              <select
                id={`${config.verticalKey}-cat`}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {config.categories.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor={`${config.verticalKey}-status`}
                className="block text-xs font-medium text-slate-700"
              >
                Estado
              </label>
              <select
                id={`${config.verticalKey}-status`}
                value={status}
                onChange={(e) => setStatus(e.target.value as VerticalItem['status'])}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="active">Activo</option>
                <option value="pending">Pendiente</option>
                <option value="inactive">Inactivo</option>
                <option value="archived">Archivado</option>
              </select>
            </div>
            <div>
              <label
                htmlFor={`${config.verticalKey}-val`}
                className="block text-xs font-medium text-slate-700"
              >
                Valor numérico
              </label>
              <input
                id={`${config.verticalKey}-val`}
                type="number"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-3">
              <label
                htmlFor={`${config.verticalKey}-desc`}
                className="block text-xs font-medium text-slate-700"
              >
                Descripción
              </label>
              <input
                id={`${config.verticalKey}-desc`}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-end gap-2">
              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {editingId ? 'Actualizar' : 'Agregar'}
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
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white" tabIndex={0}>
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <caption className="sr-only">Registros de {config.title}</caption>
              <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600">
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
                    Valor
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                      Cargando...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                      Sin registros.
                    </td>
                  </tr>
                ) : (
                  items.map((i) => (
                    <tr key={i.id}>
                      <td className="px-4 py-3 font-medium text-slate-900">{i.title}</td>
                      <td className="px-4 py-3 text-slate-600">{i.category || '—'}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {STATUS_LABELS[i.status] || i.status}
                      </td>
                      <td className="px-4 py-3 text-slate-800">{i.value ?? '—'}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(i.id);
                              setTitle(i.title);
                              setCategory(i.category || config.categories[0]?.value || 'general');
                              setStatus(i.status);
                              setValue(
                                i.value !== null && i.value !== undefined ? String(i.value) : ''
                              );
                              setDescription(i.description || '');
                            }}
                            className="text-xs font-medium text-emerald-700 hover:underline"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(i.id)}
                            className="text-xs font-medium text-red-600 hover:underline"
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

      {activeTab === 'monetization' && (
        <section
          id="panel-monetization"
          role="tabpanel"
          aria-labelledby="tab-monetization"
          className="rounded-xl border border-slate-200 bg-white p-6"
        >
          <h2 className="text-base font-semibold text-slate-900">Monetización & Planes</h2>
          {suiteMeta && (
            <p className="mt-1 text-xs font-medium text-emerald-700">
              Cobertura: {suiteMeta.monetizationLabel}
            </p>
          )}
          <p className="mt-1 text-sm text-slate-600">{config.monetizationNote}</p>
          <Link
            href="/pricing"
            className="mt-4 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
          >
            Ver planes en /pricing
          </Link>
        </section>
      )}
    </div>
  );
}
