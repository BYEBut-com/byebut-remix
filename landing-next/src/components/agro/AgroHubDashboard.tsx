'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CloudSun,
  Coins,
  Download,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  TrendingUp,
  Wifi,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';
import { ForecastPanel } from '@/components/tasacion/ForecastPanel';
import { AgroUruguayPanel } from '@/components/agro/AgroUruguayPanel';
import { AgroAlertsPanel } from '@/components/agro/AgroAlertsPanel';
import { AgroYieldPanel } from '@/components/agro/AgroYieldPanel';
import { AgroScoutingPanel } from '@/components/agro/AgroScoutingPanel';

// ─── Tipos ───────────────────────────────────────────────────────────────────

interface OrganizationOption {
  id: string;
  name: string;
}

interface AgroField {
  id: string;
  name: string;
  crop_type: string | null;
  variety: string | null;
  hectares: number | null;
  lat: number | null;
  lng: number | null;
  season: string | null;
  status: string;
  yield_estimate: number | null;
  planted_at: string | null;
  expected_harvest_at: string | null;
}

interface AgroItem {
  id: string;
  name: string;
  status: string;
  revenue: number;
  created_at: string;
}

interface SensorReading {
  id: string;
  field_id: string | null;
  device_id: string | null;
  metric: string;
  value: number;
  unit: string | null;
  recorded_at: string;
  source: string;
}

interface TraceEvent {
  id: string;
  lot_code: string;
  field_id: string | null;
  event_type: string;
  notes: string | null;
  occurred_at: string;
  agro_fields?: { name: string | null; crop_type: string | null } | null;
}

interface WeatherCurrent {
  temperature_2m: number | null;
  relative_humidity_2m: number | null;
  precipitation: number | null;
  wind_speed_10m: number | null;
  weather_code: number | null;
  time: string | null;
}

interface WeatherDaily {
  time: string[];
  precipitation_sum: number[];
  temperature_2m_max: number[];
  temperature_2m_min: number[];
}

interface Overview {
  org: { id: string; name: string | null; country: string | null };
  metrics: {
    fields_total: number;
    fields_active: number;
    total_hectares: number;
    items_total: number;
    items_active: number;
    items_revenue: number;
    readings_total: number;
    trace_events_total: number;
  };
  fields: AgroField[];
  items: AgroItem[];
  latest_by_metric: Record<string, SensorReading>;
  metric_catalog: string[];
  trace_event_types: string[];
  weather: {
    current: WeatherCurrent | null;
    daily: WeatherDaily | null;
    timezone: string;
    source: string;
  } | null;
  weather_field_id: string | null;
  market: {
    country: string;
    indicators: Array<{
      code: string;
      name: string;
      value: number | null;
      unit: string;
      year: number | null;
    }>;
    source: string;
  };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function errorMessage(response: Response): Promise<string> {
  const payload: unknown = await response.json().catch(() => null);
  if (isRecord(payload)) {
    if (typeof payload.message === 'string') return payload.message;
    if (typeof payload.error === 'string') return payload.error;
  }
  return `La solicitud falló (HTTP ${response.status})`;
}

function fmtDate(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('es-UY');
}

function fmtDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleString('es-UY', { dateStyle: 'short', timeStyle: 'short' });
}

function timeAgo(value: string | null | undefined): string {
  if (!value) return '';
  const diff = Date.now() - new Date(value).getTime();
  if (Number.isNaN(diff) || diff < 0) return '';
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'ahora';
  if (mins < 60) return `hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `hace ${hours} h`;
  return `hace ${Math.floor(hours / 24)} d`;
}

const METRIC_LABELS: Record<string, string> = {
  soil_moisture: 'Humedad de suelo',
  soil_temperature: 'Temp. de suelo',
  air_temperature: 'Temp. ambiente',
  humidity: 'Humedad ambiente',
  rainfall: 'Lluvia',
  wind_speed: 'Viento',
  solar_radiation: 'Radiación solar',
  ndvi: 'NDVI',
  ph: 'pH',
  ec: 'Conductividad',
};

const EVENT_LABELS: Record<string, string> = {
  sowing: 'Siembra',
  germination: 'Germinación',
  irrigation: 'Riego',
  fertilization: 'Fertilización',
  treatment: 'Tratamiento',
  scouting: 'Monitoreo',
  harvest: 'Cosecha',
  drying: 'Secado',
  storage: 'Almacenamiento',
  shipment: 'Envío',
  sale: 'Venta',
  certification: 'Certificación',
  other: 'Otro',
};

const FIELD_STATUS_LABELS: Record<string, string> = {
  active: 'Activo',
  fallow: 'Barbecho',
  harvested: 'Cosechado',
  inactive: 'Inactivo',
};

const inputCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500';
const btnPrimary =
  'inline-flex items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-500 disabled:opacity-50';
const btnGhost =
  'inline-flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800';

// ─── Componente principal ────────────────────────────────────────────────────

export function AgroHubDashboard() {
  const [organizations, setOrganizations] = useState<OrganizationOption[]>([]);
  const [organizationId, setOrganizationId] = useState('');
  const [orgLoading, setOrgLoading] = useState(true);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Form states
  const [fieldFormOpen, setFieldFormOpen] = useState(false);
  const [editingField, setEditingField] = useState<AgroField | null>(null);
  const [fieldName, setFieldName] = useState('');
  const [fieldCrop, setFieldCrop] = useState('');
  const [fieldHectares, setFieldHectares] = useState('');
  const [fieldLat, setFieldLat] = useState('');
  const [fieldLng, setFieldLng] = useState('');
  const [fieldSeason, setFieldSeason] = useState('');
  const [fieldStatus, setFieldStatus] = useState('active');

  const [readingFieldId, setReadingFieldId] = useState('');
  const [readingMetric, setReadingMetric] = useState('soil_moisture');
  const [readingValue, setReadingValue] = useState('');
  const [readingUnit, setReadingUnit] = useState('');
  const [readingDevice, setReadingDevice] = useState('');

  const [traceFilter, setTraceFilter] = useState('');
  const [traceLotCode, setTraceLotCode] = useState('');
  const [traceFieldId, setTraceFieldId] = useState('');
  const [traceEventType, setTraceEventType] = useState('irrigation');
  const [traceNotes, setTraceNotes] = useState('');
  const [traceEvents, setTraceEvents] = useState<TraceEvent[]>([]);

  const [itemName, setItemName] = useState('');
  const [itemFormOpen, setItemFormOpen] = useState(false);

  // ── Carga de organizaciones ──
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await authenticatedFetch('/api/v1/organizations', {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(await errorMessage(response));
        const payload: unknown = await response.json();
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
        setOrganizationId((current) =>
          parsed.some((o) => o.id === current) ? current : parsed.length === 1 ? parsed[0].id : ''
        );
      } catch (e) {
        if (!controller.signal.aborted) {
          setError(e instanceof Error ? e.message : 'No se pudieron cargar las organizaciones');
        }
      } finally {
        if (!controller.signal.aborted) setOrgLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, []);

  // ── Carga del overview ──
  const loadOverview = useCallback(
    async (signal?: AbortSignal) => {
      if (!organizationId) {
        setOverview(null);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const query = new URLSearchParams({ org_id: organizationId });
        const response = await authenticatedFetch(`/api/v1/agro/overview?${query}`, { signal });
        if (!response.ok) throw new Error(await errorMessage(response));
        const payload: unknown = await response.json();
        if (!isRecord(payload) || payload.success !== true) {
          throw new Error('Respuesta del backend inválida');
        }
        setOverview(payload as unknown as Overview);
      } catch (e) {
        if (!signal?.aborted) {
          setOverview(null);
          setError(e instanceof Error ? e.message : 'No se pudo cargar el overview');
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [organizationId]
  );

  useEffect(() => {
    const controller = new AbortController();
    if (organizationId) void loadOverview(controller.signal);
    else setOverview(null);
    return () => controller.abort();
  }, [loadOverview, organizationId]);

  // ── Trazabilidad: carga de eventos ──
  const loadTrace = useCallback(async () => {
    if (!organizationId) return;
    try {
      const query = new URLSearchParams({ org_id: organizationId, limit: '200' });
      if (traceFilter.trim()) query.set('lot_code', traceFilter.trim());
      const response = await authenticatedFetch(`/api/v1/agro/trace?${query}`);
      if (!response.ok) throw new Error(await errorMessage(response));
      const payload: unknown = await response.json();
      if (isRecord(payload) && Array.isArray(payload.events)) {
        setTraceEvents(payload.events as TraceEvent[]);
      }
    } catch {
      // silencioso: la trazabilidad es complementaria
    }
  }, [organizationId, traceFilter]);

  useEffect(() => {
    void loadTrace();
  }, [loadTrace]);

  // ── Acciones ──
  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const saveField = async (event: FormEvent) => {
    event.preventDefault();
    if (!organizationId || !fieldName.trim()) return;
    const body: Record<string, unknown> = {
      org_id: organizationId,
      name: fieldName.trim(),
      crop_type: fieldCrop.trim() || null,
      hectares: fieldHectares.trim() ? Number(fieldHectares) : null,
      lat: fieldLat.trim() ? Number(fieldLat) : null,
      lng: fieldLng.trim() ? Number(fieldLng) : null,
      season: fieldSeason.trim() || null,
      status: fieldStatus,
    };
    try {
      const editing = editingField !== null;
      const response = await authenticatedFetch(
        editing ? `/api/v1/agro/fields/${editingField.id}` : '/api/v1/agro/fields',
        {
          method: editing ? 'PUT' : 'POST',
          body: JSON.stringify(editing ? body : body),
        }
      );
      if (!response.ok) throw new Error(await errorMessage(response));
      setFieldFormOpen(false);
      setEditingField(null);
      setFieldName('');
      setFieldCrop('');
      setFieldHectares('');
      setFieldLat('');
      setFieldLng('');
      setFieldSeason('');
      setFieldStatus('active');
      flash(editing ? 'Campo actualizado' : 'Campo creado');
      await loadOverview();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el campo');
    }
  };

  const deleteField = async (field: AgroField) => {
    if (!organizationId || !window.confirm(`¿Eliminar el campo "${field.name}"?`)) return;
    try {
      const query = new URLSearchParams({ org_id: organizationId });
      const response = await authenticatedFetch(`/api/v1/agro/fields/${field.id}?${query}`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      flash('Campo eliminado');
      await loadOverview();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo eliminar el campo');
    }
  };

  const startEditField = (field: AgroField) => {
    setEditingField(field);
    setFieldName(field.name);
    setFieldCrop(field.crop_type ?? '');
    setFieldHectares(field.hectares !== null ? String(field.hectares) : '');
    setFieldLat(field.lat !== null ? String(field.lat) : '');
    setFieldLng(field.lng !== null ? String(field.lng) : '');
    setFieldSeason(field.season ?? '');
    setFieldStatus(field.status);
    setFieldFormOpen(true);
  };

  const submitReading = async (event: FormEvent) => {
    event.preventDefault();
    if (!organizationId || readingValue.trim() === '') return;
    const body = {
      org_id: organizationId,
      field_id: readingFieldId || null,
      device_id: readingDevice.trim() || null,
      metric: readingMetric,
      value: Number(readingValue),
      unit: readingUnit.trim() || null,
      source: 'manual',
    };
    try {
      const response = await authenticatedFetch('/api/v1/agro/readings', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      setReadingValue('');
      flash('Lectura registrada');
      await loadOverview();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar la lectura');
    }
  };

  const submitTrace = async (event: FormEvent) => {
    event.preventDefault();
    if (!organizationId || !traceLotCode.trim()) return;
    const body = {
      org_id: organizationId,
      lot_code: traceLotCode.trim(),
      field_id: traceFieldId || null,
      event_type: traceEventType,
      notes: traceNotes.trim() || null,
    };
    try {
      const response = await authenticatedFetch('/api/v1/agro/trace', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      setTraceNotes('');
      setTraceFilter(traceLotCode.trim());
      flash('Evento de trazabilidad registrado');
      await loadTrace();
      await loadOverview();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar el evento');
    }
  };

  const createItem = async (event: FormEvent) => {
    event.preventDefault();
    if (!organizationId || !itemName.trim()) return;
    try {
      const response = await authenticatedFetch('/api/v1/agro/items', {
        method: 'POST',
        body: JSON.stringify({
          org_id: organizationId,
          name: itemName.trim(),
          data: {},
        }),
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      setItemName('');
      setItemFormOpen(false);
      flash('Registro creado');
      await loadOverview();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo crear el registro');
    }
  };

  const deleteItem = async (item: AgroItem) => {
    if (!organizationId || !window.confirm(`¿Eliminar "${item.name}"?`)) return;
    try {
      const query = new URLSearchParams({ org_id: organizationId });
      const response = await authenticatedFetch(`/api/v1/agro/items/${item.id}?${query}`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      await loadOverview();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo eliminar el registro');
    }
  };

  const exportCsv = () => {
    if (!overview) return;
    const rows = [
      ['Campo', 'Cultivo', 'Hectáreas', 'Estado', 'Campaña'],
      ...overview.fields.map((f) => [
        f.name,
        f.crop_type ?? '',
        f.hectares ?? '',
        FIELD_STATUS_LABELS[f.status] ?? f.status,
        f.season ?? '',
      ]),
    ];
    const csv = rows
      .map((row) => row.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(','))
      .join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'agro-campos.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  // ── Forecast features ──
  const forecastFeatures = useMemo<Record<string, number>>(() => {
    const features: Record<string, number> = {};
    const m = overview?.metrics;
    if (m) {
      features.fields_total = m.fields_total;
      features.fields_active = m.fields_active;
      features.total_hectares = m.total_hectares;
      features.items_total = m.items_total;
      features.items_revenue = m.items_revenue;
      features.readings_total = m.readings_total;
      features.trace_events_total = m.trace_events_total;
    }
    return features;
  }, [overview]);

  const metrics = overview?.metrics;
  const weather = overview?.weather ?? null;
  const latestByMetric = overview?.latest_by_metric ?? {};
  const metricCatalog = overview?.metric_catalog ?? [];
  const eventTypes = overview?.trace_event_types ?? [];
  const fields = overview?.fields ?? [];
  const items = overview?.items ?? [];

  return (
    <main className="space-y-8 pb-16 text-slate-100">
      {/* Header */}
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 md:flex-row md:items-center">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <span className="text-sm font-medium text-emerald-400">Agro Hub</span>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-emerald-400 border border-emerald-800/40">
              Sector: Agro
            </span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Agro</h1>
          <p className="mt-1 text-sm text-slate-400">
            Campos, clima, sensores, mercado, producción y trazabilidad por organización.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={exportCsv} disabled={!overview} className={btnGhost}>
            <Download className="h-4 w-4" />
            Exportar campos CSV
          </button>
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={!organizationId || loading}
            className={btnGhost}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingField(null);
              setFieldName('');
              setFieldCrop('');
              setFieldHectares('');
              setFieldLat('');
              setFieldLng('');
              setFieldSeason('');
              setFieldStatus('active');
              setFieldFormOpen(true);
            }}
            disabled={!organizationId}
            className={btnPrimary}
          >
            <Plus className="h-4 w-4" />
            Nuevo campo
          </button>
        </div>
      </header>

      {/* Selector de organización */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label htmlFor="agro-organization" className="text-sm text-slate-400">
          Organización
        </label>
        <select
          id="agro-organization"
          value={organizationId}
          onChange={(e) => setOrganizationId(e.target.value)}
          disabled={orgLoading || organizations.length === 0}
          className="max-w-md rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white disabled:opacity-60"
        >
          <option value="">
            {orgLoading
              ? 'Cargando organizaciones…'
              : organizations.length === 0
                ? 'Sin organizaciones disponibles'
                : 'Seleccioná una organización'}
          </option>
          {organizations.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          {notice}
        </div>
      )}

      {!orgLoading && organizations.length === 0 && !error && (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">
          No hay organizaciones disponibles.
        </div>
      )}

      {/* KPIs */}
      <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {[
          {
            label: 'Campos',
            value: metrics?.fields_active ?? 0,
            suffix: `/${metrics?.fields_total ?? 0}`,
          },
          { label: 'Hectáreas', value: metrics?.total_hectares ?? 0 },
          { label: 'Registros', value: metrics?.items_total ?? 0 },
          { label: 'Valor registros', value: metrics?.items_revenue ?? 0 },
          { label: 'Lecturas sensores', value: metrics?.readings_total ?? 0 },
          { label: 'Eventos trazabilidad', value: metrics?.trace_events_total ?? 0 },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <p className="text-xs text-slate-400">{kpi.label}</p>
            <p className="mt-2 text-xl font-semibold text-white">
              {loading ? '—' : Number(kpi.value).toLocaleString('es-UY')}
              {'suffix' in kpi && kpi.suffix ? (
                <span className="ml-1 text-sm font-normal text-slate-500">{kpi.suffix}</span>
              ) : null}
            </p>
          </div>
        ))}
      </section>

      {/* Clima + Mercado + Sensores */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Clima */}
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <div className="mb-3 flex items-center gap-2 text-cyan-400">
            <CloudSun className="h-4 w-4" />
            <h2 className="text-sm font-semibold text-white">Clima del campo</h2>
          </div>
          {weather?.current ? (
            <div className="space-y-3">
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold text-white">
                  {weather.current.temperature_2m !== null
                    ? `${Math.round(weather.current.temperature_2m)}°C`
                    : '—'}
                </span>
                <span className="text-xs text-slate-400">
                  {weather.current.time ? fmtDateTime(weather.current.time) : ''}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs text-slate-400">
                <div>
                  <p>Humedad</p>
                  <p className="text-sm text-slate-200">
                    {weather.current.relative_humidity_2m !== null
                      ? `${weather.current.relative_humidity_2m}%`
                      : '—'}
                  </p>
                </div>
                <div>
                  <p>Lluvia</p>
                  <p className="text-sm text-slate-200">
                    {weather.current.precipitation !== null
                      ? `${weather.current.precipitation} mm`
                      : '—'}
                  </p>
                </div>
                <div>
                  <p>Viento</p>
                  <p className="text-sm text-slate-200">
                    {weather.current.wind_speed_10m !== null
                      ? `${weather.current.wind_speed_10m} km/h`
                      : '—'}
                  </p>
                </div>
              </div>
              {weather.daily && (
                <div className="pt-2">
                  <p className="mb-1 text-xs text-slate-500">Lluvia próximos 7 días (mm)</p>
                  <div className="flex items-end gap-1">
                    {weather.daily.time.map((day, i) => {
                      const precip = weather.daily?.precipitation_sum[i] ?? 0;
                      const max = Math.max(...(weather.daily?.precipitation_sum ?? [1]), 1);
                      return (
                        <div key={day} className="flex flex-1 flex-col items-center gap-1">
                          <div
                            className="w-full rounded-sm bg-cyan-500/70"
                            style={{ height: `${Math.max(4, (precip / max) * 32)}px` }}
                            title={`${day}: ${precip} mm`}
                          />
                          <span className="text-[9px] text-slate-500">
                            {new Date(`${day}T12:00:00`).toLocaleDateString('es-UY', {
                              weekday: 'short',
                            })}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              <p className="text-[10px] text-slate-600">Fuente: Open-Meteo · {weather.timezone}</p>
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              {organizationId
                ? 'Cargá un campo activo con coordenadas (lat/lng) para ver el clima.'
                : 'Seleccioná una organización.'}
            </p>
          )}
        </div>

        {/* Mercado */}
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <div className="mb-3 flex items-center gap-2 text-amber-400">
            <TrendingUp className="h-4 w-4" />
            <h2 className="text-sm font-semibold text-white">Mercado agro</h2>
          </div>
          {overview?.market.indicators?.length ? (
            <ul className="space-y-3">
              {overview.market.indicators.map((ind) => (
                <li key={ind.code} className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-slate-200">{ind.name}</p>
                    <p className="text-[10px] text-slate-500">
                      {ind.year ? `Año ${ind.year}` : ''} · ISO3 {overview.market.country}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-white">
                    {ind.value !== null ? `${ind.value.toLocaleString('es-UY')} ${ind.unit}` : '—'}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">
              {loading ? 'Cargando indicadores…' : 'Sin indicadores disponibles.'}
            </p>
          )}
          <p className="mt-3 text-[10px] text-slate-600">Fuente: World Bank Open Data</p>
        </div>

        {/* Sensores */}
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <div className="mb-3 flex items-center gap-2 text-violet-400">
            <Wifi className="h-4 w-4" />
            <h2 className="text-sm font-semibold text-white">Últimas lecturas de sensores</h2>
          </div>
          {Object.keys(latestByMetric).length > 0 ? (
            <ul className="space-y-2">
              {Object.entries(latestByMetric).map(([metric, reading]) => (
                <li
                  key={metric}
                  className="flex items-center justify-between rounded-lg bg-slate-950/60 px-3 py-2 text-sm"
                >
                  <span className="text-slate-400">
                    {METRIC_LABELS[metric] ?? metric}
                    <span className="ml-1 text-[10px] text-slate-600">
                      {reading.source}
                      {reading.device_id ? ` · ${reading.device_id}` : ''}
                    </span>
                    {reading.recorded_at && (
                      <span className="ml-1 text-[10px] text-slate-600">
                        · {timeAgo(reading.recorded_at)}
                      </span>
                    )}
                  </span>
                  <span className="font-medium text-white">
                    {Number(reading.value).toLocaleString('es-UY')}
                    {reading.unit ? ` ${reading.unit}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">
              Todavía no hay lecturas. Registrá la primera abajo o ingerí desde un dispositivo.
            </p>
          )}

          {/* Form lectura manual */}
          <form onSubmit={submitReading} className="mt-4 space-y-2 border-t border-slate-800 pt-3">
            <p className="text-xs font-medium text-slate-400">Cargar lectura</p>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={readingFieldId}
                onChange={(e) => setReadingFieldId(e.target.value)}
                className={inputCls}
              >
                <option value="">Todos los campos</option>
                {fields.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <select
                value={readingMetric}
                onChange={(e) => setReadingMetric(e.target.value)}
                className={inputCls}
              >
                {(metricCatalog.length ? metricCatalog : Object.keys(METRIC_LABELS)).map((m) => (
                  <option key={m} value={m}>
                    {METRIC_LABELS[m] ?? m}
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="any"
                required
                placeholder="Valor"
                value={readingValue}
                onChange={(e) => setReadingValue(e.target.value)}
                className={inputCls}
              />
              <input
                placeholder="Unidad (ej: %, mm, °C)"
                value={readingUnit}
                onChange={(e) => setReadingUnit(e.target.value)}
                className={inputCls}
              />
            </div>
            <input
              placeholder="Device ID (opcional)"
              value={readingDevice}
              onChange={(e) => setReadingDevice(e.target.value)}
              className={inputCls}
            />
            <button type="submit" disabled={!organizationId} className={btnPrimary}>
              Registrar lectura
            </button>
          </form>
        </div>
      </section>

      {/* Alertas + Rinde + Scouting (sub-routers /api/v1/agro/{alerts,yield,scouts}) */}
      {organizationId && (
        <section className="space-y-4">
          <AgroAlertsPanel orgId={organizationId} />
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <AgroYieldPanel orgId={organizationId} fields={fields} />
            <AgroScoutingPanel orgId={organizationId} fields={fields} />
          </div>
        </section>
      )}

      {/* Open Data Uruguay — solo si la org es uruguaya o no tiene país cargado */}
      {(!overview?.org?.country ||
        overview.org.country === 'UY' ||
        overview.org.country === 'URY' ||
        overview.org.country === 'Uruguay') && <AgroUruguayPanel fields={fields} />}

      {/* Campos */}
      <section className="rounded-xl border border-slate-800 bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-800 p-5">
          <div>
            <h2 className="font-semibold text-white">Campos productivos</h2>
            <p className="mt-1 text-xs text-slate-400">
              {fields.length} campos ·{' '}
              {Number(metrics?.total_hectares ?? 0).toLocaleString('es-UY')} ha totales
            </p>
          </div>
        </div>

        {fieldFormOpen && (
          <form
            onSubmit={saveField}
            className="grid gap-3 border-b border-slate-800 p-5 md:grid-cols-3"
          >
            <label className="space-y-1 text-sm text-slate-300">
              Nombre del campo *
              <input
                required
                value={fieldName}
                onChange={(e) => setFieldName(e.target.value)}
                className={inputCls}
                placeholder="Ej: Lote Norte"
              />
            </label>
            <label className="space-y-1 text-sm text-slate-300">
              Cultivo
              <input
                value={fieldCrop}
                onChange={(e) => setFieldCrop(e.target.value)}
                className={inputCls}
                placeholder="Ej: soja, trigo, arroz"
              />
            </label>
            <label className="space-y-1 text-sm text-slate-300">
              Hectáreas
              <input
                type="number"
                step="any"
                min="0"
                value={fieldHectares}
                onChange={(e) => setFieldHectares(e.target.value)}
                className={inputCls}
              />
            </label>
            <label className="space-y-1 text-sm text-slate-300">
              Latitud
              <input
                type="number"
                step="any"
                value={fieldLat}
                onChange={(e) => setFieldLat(e.target.value)}
                className={inputCls}
                placeholder="-34.90"
              />
            </label>
            <label className="space-y-1 text-sm text-slate-300">
              Longitud
              <input
                type="number"
                step="any"
                value={fieldLng}
                onChange={(e) => setFieldLng(e.target.value)}
                className={inputCls}
                placeholder="-56.16"
              />
            </label>
            <label className="space-y-1 text-sm text-slate-300">
              Campaña / temporada
              <input
                value={fieldSeason}
                onChange={(e) => setFieldSeason(e.target.value)}
                className={inputCls}
                placeholder="Ej: 2025/26"
              />
            </label>
            <label className="space-y-1 text-sm text-slate-300">
              Estado
              <select
                value={fieldStatus}
                onChange={(e) => setFieldStatus(e.target.value)}
                className={inputCls}
              >
                {Object.entries(FIELD_STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end gap-2 md:col-span-2">
              <button type="submit" className={btnPrimary}>
                {editingField ? 'Guardar cambios' : 'Crear campo'}
              </button>
              <button type="button" onClick={() => setFieldFormOpen(false)} className={btnGhost}>
                Cancelar
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-950/60 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-5 py-3">Campo</th>
                <th className="px-5 py-3">Cultivo</th>
                <th className="px-5 py-3">Hectáreas</th>
                <th className="px-5 py-3">Estado</th>
                <th className="px-5 py-3">Campaña</th>
                <th className="px-5 py-3">Coordenadas</th>
                <th className="px-5 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-400">
                    Cargando campos…
                  </td>
                </tr>
              ) : fields.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-400">
                    {organizationId
                      ? 'Todavía no hay campos. Creá el primero con "Nuevo campo".'
                      : 'Seleccioná una organización.'}
                  </td>
                </tr>
              ) : (
                fields.map((f) => (
                  <tr key={f.id} className="text-slate-300">
                    <td className="px-5 py-4 font-medium text-white">{f.name}</td>
                    <td className="px-5 py-4">{f.crop_type ?? '—'}</td>
                    <td className="px-5 py-4">
                      {f.hectares !== null ? f.hectares.toLocaleString('es-UY') : '—'}
                    </td>
                    <td className="px-5 py-4">{FIELD_STATUS_LABELS[f.status] ?? f.status}</td>
                    <td className="px-5 py-4">{f.season ?? '—'}</td>
                    <td className="px-5 py-4 text-xs text-slate-500">
                      {f.lat !== null && f.lng !== null ? `${f.lat}, ${f.lng}` : '—'}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => startEditField(f)}
                        aria-label={`Editar ${f.name}`}
                        className="mr-2 rounded p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteField(f)}
                        aria-label={`Eliminar ${f.name}`}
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

      {/* Trazabilidad */}
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold text-white">Trazabilidad por lote</h2>
            <p className="mt-1 text-xs text-slate-400">
              Eventos del campo a la mesa: siembra, riego, cosecha, envío, venta.
            </p>
          </div>
          <div className="flex gap-2">
            <input
              placeholder="Filtrar por lote (ej: L-2026-014)"
              value={traceFilter}
              onChange={(e) => setTraceFilter(e.target.value)}
              className={`${inputCls} max-w-xs`}
            />
            <button type="button" onClick={() => void loadTrace()} className={btnGhost}>
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>

        <form
          onSubmit={submitTrace}
          className="mb-4 grid gap-3 rounded-lg border border-slate-800 bg-slate-950/50 p-4 md:grid-cols-5"
        >
          <input
            required
            placeholder="Código de lote *"
            value={traceLotCode}
            onChange={(e) => setTraceLotCode(e.target.value)}
            className={inputCls}
          />
          <select
            value={traceFieldId}
            onChange={(e) => setTraceFieldId(e.target.value)}
            className={inputCls}
          >
            <option value="">Campo (opcional)</option>
            {fields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <select
            value={traceEventType}
            onChange={(e) => setTraceEventType(e.target.value)}
            className={inputCls}
          >
            {(eventTypes.length ? eventTypes : Object.keys(EVENT_LABELS)).map((t) => (
              <option key={t} value={t}>
                {EVENT_LABELS[t] ?? t}
              </option>
            ))}
          </select>
          <input
            placeholder="Notas"
            value={traceNotes}
            onChange={(e) => setTraceNotes(e.target.value)}
            className={inputCls}
          />
          <button type="submit" disabled={!organizationId} className={btnPrimary}>
            Registrar evento
          </button>
        </form>

        {traceEvents.length === 0 ? (
          <p className="text-sm text-slate-500">
            No hay eventos de trazabilidad{traceFilter ? ` para "${traceFilter}"` : ''} todavía.
          </p>
        ) : (
          <ol className="relative space-y-4 border-l border-slate-800 pl-6">
            {traceEvents.map((ev) => (
              <li key={ev.id} className="relative">
                <span className="absolute -left-[31px] top-1 h-3 w-3 rounded-full border-2 border-cyan-500 bg-slate-950" />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-cyan-500/10 px-2 py-0.5 text-xs font-medium text-cyan-300">
                    {EVENT_LABELS[ev.event_type] ?? ev.event_type}
                  </span>
                  <span className="font-mono text-xs text-slate-400">{ev.lot_code}</span>
                  {ev.agro_fields?.name && (
                    <span className="text-xs text-slate-500">
                      · {ev.agro_fields.name}
                      {ev.agro_fields.crop_type ? ` (${ev.agro_fields.crop_type})` : ''}
                    </span>
                  )}
                  <span className="ml-auto text-xs text-slate-500">
                    {fmtDateTime(ev.occurred_at)}
                  </span>
                </div>
                {ev.notes && <p className="mt-1 text-sm text-slate-400">{ev.notes}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Registros genéricos (agro_items) */}
      <section className="rounded-xl border border-slate-800 bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-800 p-5">
          <div>
            <h2 className="font-semibold text-white">Registros y lotes</h2>
            <p className="mt-1 text-xs text-slate-400">
              {items.length} registros persistidos
              {metrics?.items_revenue
                ? ` · valor ${Number(metrics.items_revenue).toLocaleString('es-UY')}`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setItemFormOpen((v) => !v)}
            disabled={!organizationId}
            className={btnGhost}
          >
            <Plus className="h-4 w-4" />
            Nuevo registro
          </button>
        </div>

        {itemFormOpen && (
          <form
            onSubmit={createItem}
            className="flex flex-wrap gap-3 border-b border-slate-800 p-5"
          >
            <input
              required
              placeholder="Nombre del registro (ej: lote, campania, proveedor)"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              className={`${inputCls} max-w-md`}
            />
            <button type="submit" className={btnPrimary}>
              Crear
            </button>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-950/60 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-5 py-3">Nombre</th>
                <th className="px-5 py-3">Estado</th>
                <th className="px-5 py-3">Valor</th>
                <th className="px-5 py-3">Creado</th>
                <th className="px-5 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-slate-400">
                    {organizationId ? 'Sin registros todavía.' : 'Seleccioná una organización.'}
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="text-slate-300">
                    <td className="px-5 py-4 font-medium text-white">{item.name}</td>
                    <td className="px-5 py-4 capitalize">{item.status}</td>
                    <td className="px-5 py-4">{Number(item.revenue).toLocaleString('es-UY')}</td>
                    <td className="px-5 py-4 text-slate-500">{fmtDate(item.created_at)}</td>
                    <td className="px-5 py-4 text-right">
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

      {/* Forecast */}
      <ForecastPanel
        domain="Biology"
        title="Proyección · Agro"
        features={forecastFeatures}
        orgId={organizationId || undefined}
      />

      {/* Leyenda de fuentes externas */}
      <p className="text-center text-[10px] text-slate-600">
        <Coins className="mr-1 inline h-3 w-3" />
        Datos externos sin API key: World Bank (mercado) · Open-Meteo (clima). Lecturas de sensores:
        ingest manual o POST /api/v1/agro/readings desde dispositivos.
      </p>
    </main>
  );
}
