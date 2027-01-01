'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Layers, CheckCircle2, Banknote, Search } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';
import { ForecastPanel } from '@/components/tasacion/ForecastPanel';
import { VerticalSpecificsPanel } from '@/components/dashboard/VerticalSpecificsPanel';
import { getVerticalSuiteMeta } from '@/lib/verticalSuites';
import { ComplianceDisclaimer } from '@/components/legal/ComplianceDisclaimer';
// Tipos espejo de packages/contracts/src/{org,verticalHub}.ts.
// Se declaran local porque el import relativo a ../packages/contracts
// rompe el type-check en Vercel (zod no es resolvable desde ese árbol).
interface OrgOption {
  id: string;
  name: string | null;
}

type VerticalHubStatus = 'active' | 'inactive' | 'archived' | 'pending';

interface VerticalHubItem {
  id: string;
  org_id?: string;
  vertical?: string;
  title: string;
  category?: string | null;
  status: VerticalHubStatus;
  value?: number | null;
  description?: string | null;
  data?: Record<string, unknown>;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export type VerticalItem = VerticalHubItem;

export interface TierBHubConfig {
  verticalKey: string;
  title: string;
  subtitle: string;
  itemLabel: string;
  categories: { value: string; label: string }[];
  forecastDomain?: string;
  forecastTitle?: string;
  forecastFeatures?: Record<string, number>;
  specificsVertical?: 'retail' | 'government' | 'healthcare';
  monetizationNote: string;
}

type TabId = 'overview' | 'items' | 'monetization';

// Dark theme — el dashboard es dark-only (#0B0F19 / superficies #151B2E).
const inputCls =
  'mt-1 w-full rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40';
const labelCls = 'block text-xs font-medium text-slate-300';
const btnPrimary =
  'rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 disabled:opacity-50';
const btnGhost =
  'rounded-lg border border-white/[0.12] bg-[#151B2E] px-3 py-1.5 text-sm font-medium text-slate-200 transition-colors hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50';

const STATUS_LABELS: Record<VerticalItem['status'], string> = {
  active: 'Activo',
  pending: 'Pendiente',
  inactive: 'Inactivo',
  archived: 'Archivado',
};

const STATUS_BADGE: Record<VerticalItem['status'], string> = {
  active: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
  pending: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
  inactive: 'bg-slate-500/10 text-slate-400 border-slate-500/30',
  archived: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/30',
};

function StatusBadge({ status }: { status: VerticalItem['status'] }) {
  return (
    <span
      className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${STATUS_BADGE[status] ?? STATUS_BADGE.inactive}`}
    >
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

function fmtValue(v: number | null | undefined): string {
  if (v === null || v === undefined) return '—';
  return v.toLocaleString('es-UY', { maximumFractionDigits: 0 });
}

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
  const [query, setQuery] = useState('');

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

  const q = query.trim().toLowerCase();
  const visibleItems = useMemo(() => {
    if (!q) return items;
    return items.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        (i.category ?? '').toLowerCase().includes(q) ||
        (i.description ?? '').toLowerCase().includes(q)
    );
  }, [items, q]);

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const i of items) {
      const key = i.category || 'general';
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [items]);

  const categoryLabel = useMemo(() => {
    const m = new Map(config.categories.map((c) => [c.value, c.label]));
    return (v: string) => m.get(v) ?? v;
  }, [config.categories]);

  return (
    <div className="space-y-6 p-4 md:p-6">
      <header className="flex flex-col gap-4 border-b border-white/[0.08] pb-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-white">{config.title}</h1>
            {suiteMeta && (
              <span className="rounded-full bg-white/[0.08] px-2.5 py-0.5 text-xs font-medium text-slate-300">
                {suiteMeta.suiteLabel}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-400">{config.subtitle}</p>
        </div>
        <div className="flex items-center gap-3">
          {orgs.length > 0 && (
            <div className="flex items-center gap-2">
              <label
                htmlFor={`${config.verticalKey}-org`}
                className="text-xs font-medium text-slate-400"
              >
                Organización
              </label>
              <select
                id={`${config.verticalKey}-org`}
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
          <button type="button" onClick={handleExportCsv} className={btnGhost}>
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
        aria-label={`Secciones de ${config.title}`}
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
            <div className="flex items-center gap-4 rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <div className="rounded-lg bg-sky-500/10 p-2.5 text-sky-400">
                <Layers className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Total registros</p>
                <p className="mt-0.5 text-2xl font-bold text-white">
                  {stats.total ?? items.length}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <div className="rounded-lg bg-emerald-500/10 p-2.5 text-emerald-400">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Activos</p>
                <p className="mt-0.5 text-2xl font-bold text-emerald-400">
                  {stats.active ?? items.filter((i) => i.status === 'active').length}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <div className="rounded-lg bg-amber-500/10 p-2.5 text-amber-400">
                <Banknote className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Valor acumulado</p>
                <p className="mt-0.5 text-2xl font-bold text-white">
                  {fmtValue(stats.totalValue ?? items.reduce((a, b) => a + (b.value || 0), 0))}
                </p>
              </div>
            </div>
          </div>

          {byCategory.length > 0 && (
            <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <p className="text-xs font-medium text-slate-500">Distribución por categoría</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {byCategory.map(([cat, n]) => (
                  <span
                    key={cat}
                    className="rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1 text-xs text-slate-300"
                  >
                    {categoryLabel(cat)} <span className="font-semibold text-white">{n}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {config.specificsVertical && (
            <VerticalSpecificsPanel
              vertical={config.specificsVertical}
              organizationId={organizationId || undefined}
            />
          )}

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
            className="grid grid-cols-1 gap-4 rounded-xl border border-white/[0.08] bg-[#151B2E] p-4 md:grid-cols-4"
          >
            <div>
              <label htmlFor={`${config.verticalKey}-title`} className={labelCls}>
                Título
              </label>
              <input
                id={`${config.verticalKey}-title`}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor={`${config.verticalKey}-cat`} className={labelCls}>
                Categoría
              </label>
              <select
                id={`${config.verticalKey}-cat`}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputCls}
              >
                {config.categories.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor={`${config.verticalKey}-status`} className={labelCls}>
                Estado
              </label>
              <select
                id={`${config.verticalKey}-status`}
                value={status}
                onChange={(e) => setStatus(e.target.value as VerticalItem['status'])}
                className={inputCls}
              >
                <option value="active">Activo</option>
                <option value="pending">Pendiente</option>
                <option value="inactive">Inactivo</option>
                <option value="archived">Archivado</option>
              </select>
            </div>
            <div>
              <label htmlFor={`${config.verticalKey}-val`} className={labelCls}>
                Valor numérico
              </label>
              <input
                id={`${config.verticalKey}-val`}
                type="number"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className={inputCls}
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor={`${config.verticalKey}-desc`} className={labelCls}>
                Descripción
              </label>
              <input
                id={`${config.verticalKey}-desc`}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={inputCls}
              />
            </div>
            <div className="flex items-end gap-2">
              <button type="submit" disabled={saving} className={`${btnPrimary} w-full`}>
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
                  className={btnGhost}
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>

          {items.length > 0 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Buscar en ${config.itemLabel.toLowerCase()}…`}
                aria-label={`Buscar registros de ${config.title}`}
                className="w-full rounded-lg border border-white/[0.12] bg-[#0D1117] py-2 pl-9 pr-3 text-sm text-slate-200 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
              />
            </div>
          )}

          <div
            className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#151B2E]"
            tabIndex={0}
          >
            <table className="min-w-full divide-y divide-white/[0.06] text-sm">
              <caption className="sr-only">Registros de {config.title}</caption>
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
                ) : visibleItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      {items.length === 0 ? (
                        <div className="space-y-2">
                          <p>Sin registros todavía.</p>
                          <p className="text-xs text-slate-500">
                            Agregá el primero con el formulario de arriba o pedinos una demo con
                            datos de ejemplo.
                          </p>
                        </div>
                      ) : (
                        <p>Ningún registro coincide con «{query}» — probá otra búsqueda.</p>
                      )}
                    </td>
                  </tr>
                ) : (
                  visibleItems.map((i) => (
                    <tr key={i.id} className="transition-colors hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-medium text-slate-200">{i.title}</td>
                      <td className="px-4 py-3 text-slate-400">{i.category || '—'}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={i.status} />
                      </td>
                      <td className="px-4 py-3 text-slate-300">{fmtValue(i.value)}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            aria-label={`Editar ${i.title}`}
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
                            className="text-xs font-medium text-emerald-400 transition-colors hover:text-emerald-300 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 rounded"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            aria-label={`Eliminar ${i.title}`}
                            onClick={() => handleDelete(i.id)}
                            className="text-xs font-medium text-red-400 transition-colors hover:text-red-300 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/50 rounded"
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
          className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-6"
        >
          <h2 className="text-base font-semibold text-white">Monetización & Planes</h2>
          {suiteMeta && (
            <p className="mt-1 text-xs font-medium text-emerald-400">
              Cobertura: {suiteMeta.monetizationLabel}
            </p>
          )}
          <p className="mt-1 text-sm text-slate-400">{config.monetizationNote}</p>
          <Link
            href="/pricing"
            className="mt-4 inline-block rounded-lg bg-white/[0.08] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
          >
            Ver planes en /pricing
          </Link>
        </section>
      )}
      {/* T3: descargo de estimaciones por vertical (auditoría externa). */}
      <ComplianceDisclaimer vertical={config.title} />
    </div>
  );
}
