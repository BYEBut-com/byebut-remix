'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Activity, DollarSign, Download, Plus, RefreshCw, Trophy, Users } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

type SportsStatus = 'activo' | 'pausado' | 'finalizado';

interface SportsItem {
  id: string;
  name: string;
  category: string;
  status: SportsStatus;
  engagement: number;
  revenue: number;
  created_at: string;
}

interface OrganizationOption {
  id: string;
  name: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseSportsItem(value: unknown): SportsItem | null {
  if (!isRecord(value)) return null;
  const engagement = finiteNumber(value.engagement);
  const revenue = finiteNumber(value.revenue);
  if (
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.category !== 'string' ||
    !['activo', 'pausado', 'finalizado'].includes(String(value.status)) ||
    engagement === null ||
    revenue === null ||
    typeof value.created_at !== 'string'
  ) {
    return null;
  }
  return {
    id: value.id,
    name: value.name,
    category: value.category,
    status: value.status as SportsStatus,
    engagement,
    revenue,
    created_at: value.created_at,
  };
}

async function responseError(response: Response): Promise<string> {
  const payload: unknown = await response.json().catch(() => null);
  if (isRecord(payload)) {
    if (typeof payload.message === 'string') return payload.message;
    if (typeof payload.error === 'string') return payload.error;
  }
  return `La solicitud falló (HTTP ${response.status})`;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('es-UY', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}

export default function SportsDashboardPage() {
  const [organizations, setOrganizations] = useState<OrganizationOption[]>([]);
  const [organizationId, setOrganizationId] = useState('');
  const [items, setItems] = useState<SportsItem[]>([]);
  const [organizationsLoading, setOrganizationsLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const loadOrganizations = async () => {
      try {
        const response = await authenticatedFetch('/api/v1/organizations', {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(await responseError(response));
        const payload: unknown = await response.json();
        const rawOrganizations = isRecord(payload)
          ? Array.isArray(payload.data)
            ? payload.data
            : payload.organizations
          : null;
        if (!Array.isArray(rawOrganizations)) {
          throw new Error('La respuesta de organizaciones no tiene un formato válido.');
        }

        const parsedOrganizations = rawOrganizations.map((organization): OrganizationOption | null => {
          if (!isRecord(organization) || typeof organization.id !== 'string') return null;
          return {
            id: organization.id,
            name: typeof organization.name === 'string' ? organization.name : organization.id,
          };
        });
        if (parsedOrganizations.some((organization) => organization === null)) {
          throw new Error('La respuesta contiene una organización inválida.');
        }

        const availableOrganizations = parsedOrganizations.filter(
          (organization): organization is OrganizationOption => organization !== null
        );
        setOrganizations(availableOrganizations);
        setOrganizationId((current) =>
          availableOrganizations.some((organization) => organization.id === current)
            ? current
            : availableOrganizations.length === 1
              ? availableOrganizations[0].id
              : ''
        );
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar las organizaciones.');
        }
      } finally {
        if (!controller.signal.aborted) setOrganizationsLoading(false);
      }
    };

    void loadOrganizations();
    return () => controller.abort();
  }, []);

  const loadItems = useCallback(async () => {
    if (!organizationId) {
      setItems([]);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams({ org_id: organizationId });
      const response = await authenticatedFetch(`/api/v1/sports/dashboard?${query}`);
      if (!response.ok) throw new Error(await responseError(response));
      const payload: unknown = await response.json();
      if (!isRecord(payload) || payload.success !== true || !Array.isArray(payload.items)) {
        throw new Error('La respuesta del Sports Hub no tiene un formato válido.');
      }
      const parsedItems = payload.items.map(parseSportsItem);
      if (parsedItems.some((item) => item === null)) {
        throw new Error('El Sports Hub devolvió registros con formato inválido.');
      }
      setItems(parsedItems.filter((item): item is SportsItem => item !== null));
    } catch (loadError) {
      setItems([]);
      setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar los datos deportivos.');
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    if (organizationId) void loadItems();
  }, [loadItems, organizationId]);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!organizationId || !name.trim() || !category.trim()) return;

    setSubmitting(true);
    setError(null);
    try {
      const response = await authenticatedFetch('/api/v1/sports/items', {
        method: 'POST',
        body: JSON.stringify({
          org_id: organizationId,
          name: name.trim(),
          category: category.trim(),
          status: 'activo',
          engagement: 0,
          revenue: 0,
        }),
      });
      if (!response.ok) throw new Error(await responseError(response));
      setName('');
      setCategory('');
      setShowCreateForm(false);
      await loadItems();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'No se pudo crear el registro.');
    } finally {
      setSubmitting(false);
    }
  };

  const exportCsv = () => {
    const escape = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
    const rows = [
      ['Nombre', 'Categoría', 'Estado', 'Participación', 'Ingresos', 'Creado'],
      ...items.map((item) => [
        item.name,
        item.category,
        item.status,
        item.engagement,
        item.revenue,
        item.created_at,
      ]),
    ];
    const csv = rows.map((row) => row.map(escape).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sports-hub.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const activeItems = items.filter((item) => item.status === 'activo').length;
  const totalRevenue = items.reduce((total, item) => total + item.revenue, 0);
  const averageEngagement =
    items.length === 0
      ? 0
      : Math.round(items.reduce((total, item) => total + item.engagement, 0) / items.length);

  return (
    <main className="min-h-screen space-y-8 bg-slate-950 p-6 text-slate-100 md:p-8">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 md:flex-row md:items-center">
        <div>
          <div className="mb-1 flex items-center gap-2 text-indigo-400">
            <Trophy className="h-5 w-5" />
            <span className="text-sm font-medium">Sports Hub</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Gestión deportiva</h1>
          <p className="mt-1 text-sm text-slate-400">Registros y métricas guardados para tu organización.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-sm text-slate-200 hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={() => setShowCreateForm((visible) => !visible)}
            disabled={!organizationId}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Nuevo registro
          </button>
        </div>
      </header>

      <section className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label htmlFor="sports-organization" className="text-sm text-slate-400">
          Organización
        </label>
        <select
          id="sports-organization"
          value={organizationId}
          onChange={(event) => setOrganizationId(event.target.value)}
          disabled={organizationsLoading || organizations.length === 0}
          className="max-w-md rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-60"
        >
          <option value="">
            {organizationsLoading
              ? 'Cargando organizaciones…'
              : organizations.length === 0
                ? 'Sin organizaciones disponibles'
                : 'Seleccioná una organización'}
          </option>
          {organizations.map((organization) => (
            <option key={organization.id} value={organization.id}>
              {organization.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => void loadItems()}
          disabled={!organizationId || loading}
          aria-label="Actualizar datos"
          className="inline-flex w-fit items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
          {error}
        </div>
      )}

      {!organizationsLoading && organizations.length === 0 && !error && (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">
          No hay organizaciones disponibles para cargar datos deportivos.
        </div>
      )}

      {organizations.length > 1 && !organizationId && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
          Elegí una organización para ver sus datos. No se selecciona una organización automáticamente.
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { title: 'Registros', value: items.length.toLocaleString('es-UY'), icon: Trophy },
          { title: 'Activos', value: activeItems.toLocaleString('es-UY'), icon: Activity },
          { title: 'Participación promedio', value: averageEngagement.toLocaleString('es-UY'), icon: Users },
          { title: 'Ingresos registrados', value: formatCurrency(totalRevenue), icon: DollarSign },
        ].map(({ title, value, icon: Icon }) => (
          <div key={title} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <div className="flex items-center justify-between text-sm text-slate-400">
              {title}
              <Icon className="h-5 w-5 text-indigo-400" />
            </div>
            <div className="mt-3 text-2xl font-semibold text-white">{loading ? '—' : value}</div>
          </div>
        ))}
      </section>

      {showCreateForm && (
        <form onSubmit={handleCreate} className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-5 md:grid-cols-[1fr_1fr_auto]">
          <label className="space-y-1 text-sm text-slate-300">
            Nombre
            <input
              required
              minLength={3}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            />
          </label>
          <label className="space-y-1 text-sm text-slate-300">
            Categoría
            <input
              required
              minLength={2}
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            />
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="self-end rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {submitting ? 'Guardando…' : 'Guardar'}
          </button>
        </form>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-800 p-5">
          <div>
            <h2 className="font-semibold text-white">Registros deportivos</h2>
            <p className="mt-1 text-xs text-slate-400">{items.length} registros persistidos</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-950/60 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-5 py-3">Nombre</th>
                <th className="px-5 py-3">Categoría</th>
                <th className="px-5 py-3">Estado</th>
                <th className="px-5 py-3">Participación</th>
                <th className="px-5 py-3">Ingresos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-slate-400">
                    Cargando registros…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-slate-400">
                    {organizationId ? 'Todavía no hay registros en esta organización.' : 'Seleccioná una organización.'}
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="text-slate-300">
                    <td className="px-5 py-4 font-medium text-white">{item.name}</td>
                    <td className="px-5 py-4">{item.category}</td>
                    <td className="px-5 py-4 capitalize">{item.status}</td>
                    <td className="px-5 py-4">{item.engagement.toLocaleString('es-UY')}</td>
                    <td className="px-5 py-4">{formatCurrency(item.revenue)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
