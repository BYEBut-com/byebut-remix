'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Building2, Download, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';
import { ForecastPanel } from '@/components/tasacion/ForecastPanel';
import { useConfirm } from '@/components/ui/confirm-dialog';

interface OrganizationOption {
  id: string;
  name: string;
}

interface VerticalItem {
  id: string;
  name: string;
  status: string;
  revenue: number;
  data: Record<string, unknown>;
  created_at: string;
}

interface VerticalItemsDashboardProps {
  endpoint: string;
  title: string;
  description: string;
  /** Dominio del predictor (/session/predict). Si se define, se monta ForecastPanel. */
  forecastDomain?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseItem(value: unknown): VerticalItem | null {
  if (!isRecord(value)) return null;
  const revenue =
    typeof value.revenue === 'number' || typeof value.revenue === 'string'
      ? Number(value.revenue)
      : Number.NaN;
  if (
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.status !== 'string' ||
    !Number.isFinite(revenue) ||
    typeof value.created_at !== 'string' ||
    (value.data !== undefined && value.data !== null && !isRecord(value.data))
  ) {
    return null;
  }
  return {
    id: value.id,
    name: value.name,
    status: value.status,
    revenue,
    data: isRecord(value.data) ? value.data : {},
    created_at: value.created_at,
  };
}

async function errorMessage(response: Response): Promise<string> {
  const payload: unknown = await response.json().catch(() => null);
  if (isRecord(payload)) {
    if (typeof payload.message === 'string') return payload.message;
    if (typeof payload.error === 'string') return payload.error;
  }
  return `La solicitud falló (HTTP ${response.status})`;
}

export function VerticalItemsDashboard({
  endpoint,
  title,
  description,
  forecastDomain,
}: VerticalItemsDashboardProps) {
  const [organizations, setOrganizations] = useState<OrganizationOption[]>([]);
  const [organizationId, setOrganizationId] = useState('');
  const [items, setItems] = useState<VerticalItem[]>([]);
  const [organizationsLoading, setOrganizationsLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<VerticalItem | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemStatus, setItemStatus] = useState('active');
  const [itemRevenue, setItemRevenue] = useState('');
  const [itemDataJson, setItemDataJson] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const loadOrganizations = async () => {
      try {
        const response = await authenticatedFetch('/api/v1/organizations', {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(await errorMessage(response));
        const payload: unknown = await response.json();
        const rawOrganizations = isRecord(payload)
          ? Array.isArray(payload.data)
            ? payload.data
            : payload.organizations
          : null;
        if (!Array.isArray(rawOrganizations)) {
          throw new Error('La respuesta de organizaciones no tiene un formato válido.');
        }

        const parsed = rawOrganizations.map((organization): OrganizationOption | null => {
          if (!isRecord(organization) || typeof organization.id !== 'string') return null;
          return {
            id: organization.id,
            name: typeof organization.name === 'string' ? organization.name : organization.id,
          };
        });
        if (parsed.some((organization) => organization === null)) {
          throw new Error('La respuesta contiene una organización inválida.');
        }
        const available = parsed.filter(
          (organization): organization is OrganizationOption => organization !== null
        );
        setOrganizations(available);
        setOrganizationId((current) =>
          available.some((organization) => organization.id === current)
            ? current
            : available.length === 1
              ? available[0].id
              : ''
        );
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'No se pudieron cargar las organizaciones.'
          );
        }
      } finally {
        if (!controller.signal.aborted) setOrganizationsLoading(false);
      }
    };

    void loadOrganizations();
    return () => controller.abort();
  }, []);

  const loadItems = useCallback(
    async (signal?: AbortSignal) => {
      if (!organizationId) {
        setItems([]);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const query = new URLSearchParams({ org_id: organizationId });
        const response = await authenticatedFetch(`/api/v1/${endpoint}/items?${query}`, { signal });
        if (!response.ok) throw new Error(await errorMessage(response));
        const payload: unknown = await response.json();
        if (!isRecord(payload) || payload.success !== true || !Array.isArray(payload.items)) {
          throw new Error('La respuesta del backend no tiene un formato válido.');
        }
        const parsedItems = payload.items.map(parseItem);
        if (parsedItems.some((item) => item === null)) {
          throw new Error('El backend devolvió registros con formato inválido.');
        }
        setItems(parsedItems.filter((item): item is VerticalItem => item !== null));
      } catch (loadError) {
        if (!signal?.aborted) {
          setItems([]);
          setError(
            loadError instanceof Error ? loadError.message : 'No se pudieron cargar los registros.'
          );
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [endpoint, organizationId]
  );

  useEffect(() => {
    const controller = new AbortController();
    if (organizationId) void loadItems(controller.signal);
    else setItems([]);
    return () => controller.abort();
  }, [loadItems, organizationId]);

  const startCreate = () => {
    setEditingItem(null);
    setItemName('');
    setItemStatus('active');
    setItemRevenue('');
    setItemDataJson('');
    setFormOpen(true);
  };

  const startEdit = (item: VerticalItem) => {
    setEditingItem(item);
    setItemName(item.name);
    setItemStatus(item.status || 'active');
    setItemRevenue(item.revenue ? String(item.revenue) : '');
    setItemDataJson(
      item.data && Object.keys(item.data).length > 0 ? JSON.stringify(item.data, null, 2) : ''
    );
    setFormOpen(true);
  };

  const saveItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!organizationId || !itemName.trim()) return;

    setSaving(true);
    setError(null);
    try {
      // Datos extra opcionales: textarea JSON libre, validado antes de enviar.
      let parsedData: Record<string, unknown> = editingItem?.data ?? {};
      if (itemDataJson.trim()) {
        let parsed: unknown;
        try {
          parsed = JSON.parse(itemDataJson);
        } catch {
          throw new Error('El campo Datos no es un JSON válido.');
        }
        if (!isRecord(parsed)) throw new Error('El campo Datos debe ser un objeto JSON.');
        parsedData = parsed;
      }
      const revenue = itemRevenue.trim() === '' ? 0 : Number(itemRevenue);
      if (!Number.isFinite(revenue) || revenue < 0) {
        throw new Error('El valor debe ser un número mayor o igual a cero.');
      }

      const editing = editingItem !== null;
      const response = await authenticatedFetch(
        editing
          ? `/api/v1/${endpoint}/items/${encodeURIComponent(editingItem.id)}`
          : `/api/v1/${endpoint}/items`,
        {
          method: editing ? 'PUT' : 'POST',
          body: JSON.stringify({
            org_id: organizationId,
            name: itemName.trim(),
            data: parsedData,
            status: itemStatus,
            revenue,
          }),
        }
      );
      if (!response.ok) throw new Error(await errorMessage(response));
      setFormOpen(false);
      setEditingItem(null);
      setItemName('');
      setItemStatus('active');
      setItemRevenue('');
      setItemDataJson('');
      await loadItems();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'No se pudo guardar el registro.');
    } finally {
      setSaving(false);
    }
  };

  const confirm = useConfirm();
  const deleteItem = async (item: VerticalItem) => {
    if (!organizationId) return;
    const confirmed = await confirm({
      message: `¿Eliminar "${item.name}"?`,
      destructive: true,
    });
    if (!confirmed) return;
    setError(null);
    try {
      const query = new URLSearchParams({ org_id: organizationId });
      const response = await authenticatedFetch(
        `/api/v1/${endpoint}/items/${encodeURIComponent(item.id)}?${query}`,
        { method: 'DELETE' }
      );
      if (!response.ok) throw new Error(await errorMessage(response));
      await loadItems();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : 'No se pudo eliminar el registro.'
      );
    }
  };

  const exportCsv = () => {
    const escape = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;
    const rows = [
      ['Nombre', 'Estado', 'Valor registrado', 'Creado', 'Datos'],
      ...items.map((item) => [
        item.name,
        item.status,
        item.revenue,
        item.created_at,
        JSON.stringify(item.data),
      ]),
    ];
    const csv = rows.map((row) => row.map(escape).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${endpoint}-registros.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const activeItems = items.filter((item) => item.status === 'active').length;
  const totalRevenue = items.reduce((total, item) => total + item.revenue, 0);

  // Features numéricas para el predictor: derivadas de los items persistidos.
  const forecastFeatures = useMemo<Record<string, number>>(() => {
    const total = items.reduce((sum, item) => sum + item.revenue, 0);
    const active = items.filter((item) => item.status === 'active').length;
    return {
      item_count: items.length,
      active_items: active,
      total_revenue: total,
      avg_revenue: items.length > 0 ? total / items.length : 0,
    };
  }, [items]);

  return (
    <main className="min-h-screen space-y-8 bg-[var(--bb-bg-canvas,#090D16)] p-6 text-slate-100 md:p-8">
      <header className="flex flex-col justify-between gap-4 border-b border-[var(--bb-border-subtle,#1F2937)] pb-6 md:flex-row md:items-center">
        <div>
          <div className="mb-1 flex items-center gap-2 text-[#0d9488]">
            <Building2 className="h-5 w-5" />
            <span className="text-sm font-medium">{title}</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white">{title}</h1>
          <p className="mt-1 text-sm text-slate-400">{description}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--bb-border-subtle,#1F2937)] bg-[var(--bb-bg-surface,#111827)] px-4 py-2 text-sm text-slate-200 transition-colors duration-[180ms] hover:border-[var(--bb-border-active,rgba(5,150,105,0.45))] motion-reduce:transition-none"
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={startCreate}
            disabled={!organizationId}
            className="inline-flex items-center gap-2 rounded-xl bg-[#f97316] px-4 py-2 text-sm font-medium text-white transition-colors duration-[180ms] hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
          >
            <Plus className="h-4 w-4" />
            Nuevo registro
          </button>
        </div>
      </header>

      <section className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label htmlFor={`${endpoint}-organization`} className="text-sm text-slate-400">
          Organización
        </label>
        <select
          id={`${endpoint}-organization`}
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
          aria-label="Actualizar registros"
          className="inline-flex w-fit items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300"
        >
          {error}
        </div>
      )}

      {!organizationsLoading && organizations.length === 0 && !error && (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">
          No hay organizaciones disponibles para cargar registros.
        </div>
      )}

      {organizations.length > 1 && !organizationId && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
          Elegí una organización para ver sus registros.
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: 'Registros persistidos', value: items.length.toLocaleString('es-UY') },
          { label: 'Registros activos', value: activeItems.toLocaleString('es-UY') },
          { label: 'Valor numérico almacenado', value: totalRevenue.toLocaleString('es-UY') },
        ].map((metric) => (
          <div
            key={metric.label}
            className="rounded-xl border border-[var(--bb-border-subtle,#1F2937)] bg-[var(--bb-bg-surface,#111827)] p-5 transition-colors duration-[180ms] hover:border-[var(--bb-border-active,rgba(5,150,105,0.45))] motion-reduce:transition-none"
          >
            <p className="text-sm text-slate-400">{metric.label}</p>
            <p className="mt-3 text-2xl font-semibold text-white">{loading ? '—' : metric.value}</p>
          </div>
        ))}
      </section>

      {forecastDomain && (
        <ForecastPanel
          domain={forecastDomain}
          title={`Proyección · ${title}`}
          features={forecastFeatures}
          orgId={organizationId || undefined}
        />
      )}

      {formOpen && (
        <form
          onSubmit={saveItem}
          className="grid gap-3 rounded-xl border border-[var(--bb-border-subtle,#1F2937)] bg-[var(--bb-bg-surface,#111827)] p-5 md:grid-cols-2"
        >
          <label className="space-y-1 text-sm text-slate-300">
            Nombre del registro
            <input
              required
              minLength={1}
              maxLength={255}
              value={itemName}
              onChange={(event) => setItemName(event.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            />
          </label>
          <label className="space-y-1 text-sm text-slate-300">
            Estado
            <select
              value={itemStatus}
              onChange={(event) => setItemStatus(event.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            >
              <option value="active">Activo</option>
              <option value="inactive">Inactivo</option>
              <option value="paused">Pausado</option>
              <option value="completed">Completado</option>
            </select>
          </label>
          <label className="space-y-1 text-sm text-slate-300">
            Valor numérico
            <input
              type="number"
              min={0}
              step="any"
              value={itemRevenue}
              onChange={(event) => setItemRevenue(event.target.value)}
              placeholder="0"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
            />
          </label>
          <label className="space-y-1 text-sm text-slate-300 md:col-span-2">
            Datos adicionales (JSON, opcional)
            <textarea
              value={itemDataJson}
              onChange={(event) => setItemDataJson(event.target.value)}
              rows={3}
              placeholder='{"clave": "valor"}'
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
            />
          </label>
          <div className="flex items-end gap-2 md:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#f97316] px-4 py-2 text-sm font-medium text-white transition-colors duration-[180ms] hover:bg-orange-600 disabled:opacity-50 motion-reduce:transition-none"
            >
              {saving ? 'Guardando…' : editingItem ? 'Guardar cambios' : 'Crear registro'}
            </button>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      <section className="overflow-hidden rounded-xl border border-[var(--bb-border-subtle,#1F2937)] bg-[var(--bb-bg-surface,#111827)]">
        <div className="border-b border-[var(--bb-border-subtle,#1F2937)] p-5">
          <h2 className="font-semibold text-white">Registros de {title}</h2>
          <p className="mt-1 text-xs text-slate-400">{items.length} registros persistidos</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-950/60 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-5 py-3">Nombre</th>
                <th className="px-5 py-3">Estado</th>
                <th className="px-5 py-3">Valor almacenado</th>
                <th className="px-5 py-3">Datos</th>
                <th className="px-5 py-3 text-right">Acciones</th>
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
                    {organizationId
                      ? 'Todavía no hay registros para esta organización.'
                      : 'Seleccioná una organización.'}
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="text-slate-300">
                    <td className="px-5 py-4 font-medium text-white">{item.name}</td>
                    <td className="px-5 py-4 capitalize">{item.status}</td>
                    <td className="px-5 py-4">{item.revenue.toLocaleString('es-UY')}</td>
                    <td className="px-5 py-4">
                      <details>
                        <summary className="cursor-pointer text-[#0d9488]">Ver JSON</summary>
                        <pre className="mt-2 max-w-sm overflow-auto whitespace-pre-wrap text-xs text-slate-400">
                          {JSON.stringify(item.data, null, 2)}
                        </pre>
                      </details>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        aria-label={`Editar ${item.name}`}
                        className="mr-2 rounded p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteItem(item)}
                        aria-label={`Eliminar ${item.name}`}
                        className="rounded p-2 text-slate-400 hover:bg-rose-500/10 hover:text-rose-300"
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
      </section>
    </main>
  );
}
