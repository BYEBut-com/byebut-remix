'use client';

import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { Download, Info, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';
import {
  apiErrorMessage,
  fmtDate,
  fmtNum,
  isRecord,
  parseEnergyItem,
  type EnergyItem,
} from './types';

interface EnergyAssetsPanelProps {
  orgId: string;
  onMutated?: () => void;
}

const STATUS_LABELS: Record<string, string> = {
  active: 'Activo',
  inactive: 'Inactivo',
  paused: 'Pausado',
  completed: 'Completado',
};

const STATUS_BADGE: Record<string, string> = {
  active: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  inactive: 'border-slate-700 bg-slate-800/70 text-slate-300',
  paused: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  completed: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300',
};

const inputCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400';
const labelCls = 'block text-xs font-medium text-slate-300 mb-1.5';

function validateDataJson(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return 'El campo Datos debe contener un JSON válido (ej: {"kw_pico": 50}).';
  }
  if (!isRecord(parsed)) {
    return 'El JSON de Datos debe ser un objeto (entre llaves { ... }).';
  }
  return null;
}

export function EnergyAssetsPanel({ orgId, onMutated }: EnergyAssetsPanelProps) {
  const uid = useId();
  const [items, setItems] = useState<EnergyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<EnergyItem | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemStatus, setItemStatus] = useState('active');
  const [itemRevenue, setItemRevenue] = useState('');
  const [itemDataJson, setItemDataJson] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [revenueError, setRevenueError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const loadItems = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const query = new URLSearchParams({ org_id: orgId });
        const response = await authenticatedFetch(`/api/v1/energy/items?${query}`, { signal });
        if (!response.ok) throw new Error(await apiErrorMessage(response));
        const payload: unknown = await response.json();
        if (!isRecord(payload) || payload.success !== true || !Array.isArray(payload.items)) {
          throw new Error('La respuesta de /api/v1/energy/items no tiene un formato válido.');
        }
        const parsed = payload.items.map(parseEnergyItem);
        if (parsed.some((item) => item === null)) {
          throw new Error('El backend devolvió registros con formato inválido.');
        }
        setItems(parsed.filter((item): item is EnergyItem => item !== null));
      } catch (err) {
        if (!signal?.aborted) {
          setItems([]);
          setError(err instanceof Error ? err.message : 'No se pudieron cargar los activos.');
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [orgId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadItems(controller.signal);
    return () => controller.abort();
  }, [loadItems]);

  const startCreate = () => {
    setEditingItem(null);
    setItemName('');
    setItemStatus('active');
    setItemRevenue('');
    setItemDataJson('');
    setJsonError(null);
    setRevenueError(null);
    setFormOpen(true);
  };

  const startEdit = (item: EnergyItem) => {
    setEditingItem(item);
    setItemName(item.name);
    setItemStatus(item.status || 'active');
    setItemRevenue(item.revenue ? String(item.revenue) : '');
    setItemDataJson(
      item.data && Object.keys(item.data).length > 0 ? JSON.stringify(item.data, null, 2) : ''
    );
    setJsonError(null);
    setRevenueError(null);
    setFormOpen(true);
  };

  const saveItem = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!itemName.trim() || saving) return;

    const jsonValidation = validateDataJson(itemDataJson);
    if (jsonValidation) {
      setJsonError(jsonValidation);
      return;
    }

    const numericRevenue = itemRevenue.trim() === '' ? 0 : Number(itemRevenue);
    if (!Number.isFinite(numericRevenue) || numericRevenue < 0) {
      setRevenueError('El valor numérico debe ser mayor o igual a cero.');
      return;
    }

    const parsedData: Record<string, unknown> = itemDataJson.trim()
      ? (JSON.parse(itemDataJson) as Record<string, unknown>)
      : {};

    setSaving(true);
    setError(null);
    try {
      const editing = editingItem !== null;
      const url = editing
        ? `/api/v1/energy/items/${encodeURIComponent(editingItem.id)}`
        : '/api/v1/energy/items';

      const response = await authenticatedFetch(url, {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          org_id: orgId,
          name: itemName.trim(),
          status: itemStatus,
          revenue: numericRevenue,
          data: parsedData,
        }),
      });
      if (!response.ok) throw new Error(await apiErrorMessage(response));

      setFormOpen(false);
      setEditingItem(null);
      setItemName('');
      setItemStatus('active');
      setItemRevenue('');
      setItemDataJson('');
      flash(editing ? 'Activo actualizado.' : 'Activo registrado.');
      await loadItems();
      onMutated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el registro.');
    } finally {
      setSaving(false);
    }
  };

  const deleteItem = async (item: EnergyItem) => {
    setDeletingId(item.id);
    setError(null);
    try {
      const query = new URLSearchParams({ org_id: orgId });
      const response = await authenticatedFetch(
        `/api/v1/energy/items/${encodeURIComponent(item.id)}?${query}`,
        { method: 'DELETE' }
      );
      if (!response.ok) throw new Error(await apiErrorMessage(response));
      setConfirmDeleteId(null);
      flash(`Registro "${item.name}" eliminado.`);
      await loadItems();
      onMutated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el registro.');
    } finally {
      setDeletingId(null);
    }
  };

  const exportCsv = () => {
    const escape = (val: string | number) => `"${String(val).replaceAll('"', '""')}"`;
    const rows = [
      ['ID', 'Nombre', 'Estado', 'Valor numérico', 'Creado', 'Datos JSON'],
      ...items.map((item) => [
        item.id,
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
    link.download = `energy-items-${orgId.slice(0, 8)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const nameId = `${uid}-name`;
  const statusId = `${uid}-status`;
  const revenueId = `${uid}-revenue`;
  const revenueErrId = `${uid}-revenue-err`;
  const dataId = `${uid}-data`;
  const dataHelpId = `${uid}-data-help`;
  const dataErrId = `${uid}-data-err`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-lg font-semibold text-white">Activos e ítems energéticos</h2>
          <p className="mt-1 text-sm text-slate-400">
            Registro por organización en <code className="text-slate-300">energy_items</code> (
            <code className="text-slate-300">/api/v1/energy/items</code>).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void loadItems()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Actualizar
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={items.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800 disabled:opacity-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={startCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nuevo registro
          </button>
        </div>
      </div>

      {/* Nota honesta sobre el esquema real */}
      <div className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-xs text-slate-400">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
        <p>
          La tabla <code className="text-slate-300">energy_items</code> almacena registros genéricos
          con <code className="text-slate-300">name</code>,{' '}
          <code className="text-slate-300">status</code>,{' '}
          <code className="text-slate-300">revenue</code> (numérico) y{' '}
          <code className="text-slate-300">data</code> (JSONB); todavía no posee columnas SQL
          nativas para kWh medidos o potencia instalada. Podés guardar atributos técnicos (ej.{' '}
          <code className="text-slate-300">kw_instalados</code>,{' '}
          <code className="text-slate-300">medidor</code>) dentro del objeto JSON{' '}
          <code className="text-slate-300">data</code>.
        </p>
      </div>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300"
        >
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300"
        >
          {error}
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={saveItem}
          aria-labelledby={`${uid}-form-title`}
          className="grid gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 md:grid-cols-3"
        >
          <div className="md:col-span-3">
            <h3 id={`${uid}-form-title`} className="text-base font-semibold text-white">
              {editingItem ? `Editar "${editingItem.name}"` : 'Nuevo activo o ítem energético'}
            </h3>
          </div>

          <div>
            <label htmlFor={nameId} className={labelCls}>
              Nombre del registro <span aria-hidden="true">*</span>
            </label>
            <input
              id={nameId}
              name="name"
              type="text"
              required
              minLength={1}
              maxLength={255}
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="Ej: Tablero Planta Montevideo"
              className={inputCls}
            />
          </div>

          <div>
            <label htmlFor={statusId} className={labelCls}>
              Estado
            </label>
            <select
              id={statusId}
              name="status"
              value={itemStatus}
              onChange={(e) => setItemStatus(e.target.value)}
              className={inputCls}
            >
              <option value="active">Activo</option>
              <option value="inactive">Inactivo</option>
              <option value="paused">Pausado</option>
              <option value="completed">Completado</option>
            </select>
          </div>

          <div>
            <label htmlFor={revenueId} className={labelCls}>
              Valor numérico (campo revenue)
            </label>
            <input
              id={revenueId}
              name="revenue"
              type="number"
              min={0}
              step="any"
              value={itemRevenue}
              aria-invalid={revenueError ? 'true' : undefined}
              aria-describedby={revenueError ? revenueErrId : undefined}
              onChange={(e) => {
                setItemRevenue(e.target.value);
                if (revenueError) setRevenueError(null);
              }}
              onBlur={() => {
                if (itemRevenue.trim() !== '') {
                  const val = Number(itemRevenue);
                  if (!Number.isFinite(val) || val < 0) {
                    setRevenueError('El valor numérico debe ser mayor o igual a cero.');
                  }
                }
              }}
              placeholder="0"
              className={inputCls}
            />
            {revenueError && (
              <p id={revenueErrId} className="mt-1 text-xs text-rose-400">
                {revenueError}
              </p>
            )}
          </div>

          <div className="md:col-span-3">
            <label htmlFor={dataId} className={labelCls}>
              Datos adicionales (JSON objeto, opcional)
            </label>
            <p id={dataHelpId} className="mb-1.5 text-xs text-slate-500">
              Ejemplo: {`{"tipo": "inversor_solar", "kw_pico": 45, "ubicacion": "UTE Zona 1"}`}
            </p>
            <textarea
              id={dataId}
              name="data"
              rows={3}
              value={itemDataJson}
              aria-invalid={jsonError ? 'true' : undefined}
              aria-describedby={jsonError ? `${dataHelpId} ${dataErrId}` : dataHelpId}
              onChange={(e) => {
                setItemDataJson(e.target.value);
                if (jsonError) setJsonError(null);
              }}
              onBlur={() => setJsonError(validateDataJson(itemDataJson))}
              placeholder="{}"
              className={`${inputCls} font-mono text-xs`}
            />
            {jsonError && (
              <p id={dataErrId} className="mt-1 text-xs text-rose-400">
                {jsonError}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2 md:col-span-3">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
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

      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60">
        <div className="border-b border-slate-800 px-5 py-4">
          <h3 className="font-semibold text-white">Registros persistidos</h3>
          <p className="mt-0.5 text-xs text-slate-400">
            {items.length} {items.length === 1 ? 'registro' : 'registros'} en la organización
          </p>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Tabla de activos e ítems energéticos"
          className="overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400"
        >
          <table className="w-full text-left text-sm">
            <caption className="sr-only">
              Listado de activos e ítems energéticos registrados para la organización seleccionada
            </caption>
            <thead className="bg-slate-950/60 text-xs uppercase text-slate-400">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">
                  Nombre
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  Estado
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  Valor numérico
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  Creado
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  Datos JSON
                </th>
                <th scope="col" className="px-5 py-3 text-right font-medium">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-400">
                    Cargando registros…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-400">
                    Todavía no hay registros para esta organización.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="text-slate-300">
                    <th scope="row" className="px-5 py-4 text-left font-medium text-white">
                      {item.name}
                    </th>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${
                          STATUS_BADGE[item.status] ??
                          'border-slate-700 bg-slate-800 text-slate-300'
                        }`}
                      >
                        {STATUS_LABELS[item.status] ?? item.status}
                      </span>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap">{fmtNum(item.revenue)}</td>
                    <td className="px-5 py-4 whitespace-nowrap text-slate-400">
                      {fmtDate(item.created_at)}
                    </td>
                    <td className="px-5 py-4">
                      {Object.keys(item.data).length === 0 ? (
                        <span className="text-xs text-slate-500">—</span>
                      ) : (
                        <details>
                          <summary className="cursor-pointer text-xs text-cyan-300">
                            Ver JSON ({Object.keys(item.data).length} claves)
                          </summary>
                          <pre className="mt-2 max-w-xs overflow-auto whitespace-pre-wrap rounded-lg bg-slate-950 p-2 text-[11px] text-slate-300">
                            {JSON.stringify(item.data, null, 2)}
                          </pre>
                        </details>
                      )}
                    </td>
                    <td className="px-5 py-4 text-right whitespace-nowrap">
                      {confirmDeleteId === item.id ? (
                        <span className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void deleteItem(item)}
                            disabled={deletingId === item.id}
                            className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-500 disabled:opacity-50"
                          >
                            {deletingId === item.id ? 'Eliminando…' : 'Confirmar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-md border border-slate-700 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
                          >
                            Cancelar
                          </button>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            aria-label={`Editar ${item.name}`}
                            className="rounded p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label={`Eliminar ${item.name}`}
                            className="rounded p-2 text-slate-400 hover:bg-rose-500/10 hover:text-rose-300"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
