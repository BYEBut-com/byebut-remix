'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { authenticatedFetch } from '@/lib/api';

type ScoutType = 'pest' | 'disease' | 'weed' | 'phenology' | 'soil' | 'other';
type SeverityLevel = 'low' | 'medium' | 'high' | 'critical';
type MonitoringKind =
  'rain_gauge' | 'pheromone_trap' | 'sticky_trap' | 'weather' | 'min_soil' | 'other';
type TrendDirection = 'rising' | 'stable' | 'falling';

interface ScoutRecord {
  id: string;
  fieldId: string | null;
  lotCode: string | null;
  scoutType: ScoutType;
  category: string;
  severity: SeverityLevel | null;
  incidencePct: number | null;
  gpsLat: number;
  gpsLng: number;
  notes: string | null;
  scoutName: string | null;
  recordedAt: string;
  fieldName?: string;
}

interface PressureItem {
  category: string;
  count: number;
  avgSeverity: number;
  lastSeen: string;
  trend: TrendDirection;
}

interface MonitoringPoint {
  id: string;
  fieldId: string;
  name: string;
  kind: MonitoringKind;
  gpsLat: number;
  gpsLng: number;
  active: boolean;
  createdAt: string;
}

interface FieldOption {
  id: string;
  name: string;
}

interface AgroScoutingPanelProps {
  orgId: string;
  fields: FieldOption[];
}

const SCOUT_TYPE_LABELS: Record<ScoutType, string> = {
  pest: 'Plaga',
  disease: 'Enfermedad',
  weed: 'Maleza',
  phenology: 'Fenología',
  soil: 'Suelo',
  other: 'Otro',
};

const SEVERITY_LABELS: Record<SeverityLevel, string> = {
  low: 'Baja',
  medium: 'Media',
  high: 'Alta',
  critical: 'Crítica',
};

const KIND_LABELS: Record<MonitoringKind, string> = {
  rain_gauge: 'Pluviómetro',
  pheromone_trap: 'Trampa de feromonas',
  sticky_trap: 'Trampa adhesiva',
  weather: 'Estación meteorológica',
  min_soil: 'Sensor de suelo',
  other: 'Otro',
};

const inputCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500';

function severityBadge(severity: SeverityLevel | null) {
  switch (severity) {
    case 'critical':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/40';
    case 'high':
      return 'bg-orange-500/15 text-orange-300 border-orange-500/40';
    case 'medium':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/40';
    case 'low':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/40';
    default:
      return 'bg-slate-800 text-slate-400 border-slate-700';
  }
}

function trendLabel(trend: TrendDirection) {
  return trend === 'rising' ? '↑' : trend === 'falling' ? '↓' : '→';
}

export function AgroScoutingPanel({ orgId, fields }: AgroScoutingPanelProps) {
  const [pressure, setPressure] = useState<PressureItem[]>([]);
  const [scouts, setScouts] = useState<ScoutRecord[]>([]);
  const [points, setPoints] = useState<MonitoringPoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [scoutFieldId, setScoutFieldId] = useState('');
  const [scoutType, setScoutType] = useState<ScoutType>('pest');
  const [scoutCategory, setScoutCategory] = useState('');
  const [scoutSeverity, setScoutSeverity] = useState<SeverityLevel>('medium');
  const [scoutIncidence, setScoutIncidence] = useState('');
  const [scoutLat, setScoutLat] = useState('');
  const [scoutLng, setScoutLng] = useState('');
  const [scoutNotes, setScoutNotes] = useState('');

  const [pointFormOpen, setPointFormOpen] = useState(false);
  const [pointFieldId, setPointFieldId] = useState('');
  const [pointName, setPointName] = useState('');
  const [pointKind, setPointKind] = useState<MonitoringKind>('pheromone_trap');
  const [pointLat, setPointLat] = useState('');
  const [pointLng, setPointLng] = useState('');

  const orgQuery = `org_id=${encodeURIComponent(orgId)}`;

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError(null);
    try {
      const [pRes, sRes, mRes] = await Promise.all([
        authenticatedFetch(`/api/v1/agro/scouts/pressure?${orgQuery}`),
        authenticatedFetch(`/api/v1/agro/scouts?${orgQuery}&limit=15`),
        authenticatedFetch(`/api/v1/agro/monitoring-points?${orgQuery}`),
      ]);
      if (!pRes.ok || !sRes.ok || !mRes.ok) {
        throw new Error('No se pudo cargar el monitoreo');
      }
      const [pJson, sJson, mJson] = await Promise.all([pRes.json(), sRes.json(), mRes.json()]);
      setPressure(Array.isArray(pJson.data) ? pJson.data : []);
      setScouts(Array.isArray(sJson.data) ? sJson.data : []);
      setPoints(Array.isArray(mJson.data) ? mJson.data : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al cargar monitoreo');
    } finally {
      setLoading(false);
    }
  }, [orgId, orgQuery]);

  useEffect(() => {
    void load();
  }, [load]);

  const submitScout = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!orgId || !scoutCategory.trim() || scoutLat.trim() === '' || scoutLng.trim() === '') {
      return;
    }
    try {
      const res = await authenticatedFetch(`/api/v1/agro/scouts?${orgQuery}`, {
        method: 'POST',
        body: JSON.stringify({
          fieldId: scoutFieldId || undefined,
          scoutType,
          category: scoutCategory.trim(),
          severity: scoutSeverity,
          incidencePct: scoutIncidence.trim() ? Number(scoutIncidence) : undefined,
          gpsLat: Number(scoutLat),
          gpsLng: Number(scoutLng),
          notes: scoutNotes.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        throw new Error(payload?.error || 'No se pudo registrar el monitoreo');
      }
      setScoutCategory('');
      setScoutIncidence('');
      setScoutNotes('');
      setNotice('Monitoreo registrado');
      setTimeout(() => setNotice(null), 3000);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar el monitoreo');
    }
  };

  const submitPoint = async (event: React.FormEvent) => {
    event.preventDefault();
    if (
      !orgId ||
      !pointFieldId ||
      !pointName.trim() ||
      pointLat.trim() === '' ||
      pointLng.trim() === ''
    ) {
      return;
    }
    try {
      const res = await authenticatedFetch(`/api/v1/agro/monitoring-points?${orgQuery}`, {
        method: 'POST',
        body: JSON.stringify({
          fieldId: pointFieldId,
          name: pointName.trim(),
          kind: pointKind,
          gpsLat: Number(pointLat),
          gpsLng: Number(pointLng),
        }),
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => null);
        throw new Error(payload?.error || 'No se pudo crear el punto de monitoreo');
      }
      setPointName('');
      setPointLat('');
      setPointLng('');
      setPointFormOpen(false);
      setNotice('Punto de monitoreo creado');
      setTimeout(() => setNotice(null), 3000);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo crear el punto de monitoreo');
    }
  };

  const togglePoint = async (point: MonitoringPoint) => {
    try {
      const res = await authenticatedFetch(
        `/api/v1/agro/monitoring-points/${point.id}?${orgQuery}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ active: !point.active }),
        }
      );
      if (!res.ok) throw new Error('No se pudo actualizar el punto');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo actualizar el punto');
    }
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-5">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div>
          <h3 className="text-sm font-semibold text-white">Monitoreo y scouting</h3>
          <p className="text-xs text-slate-400">
            Plagas, enfermedades, puntos de trampeo y presión por categoría (últimos 30 días).
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
          >
            Actualizar
          </button>
          <button
            type="button"
            onClick={() => setFormOpen((v) => !v)}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
          >
            {formOpen ? 'Cerrar' : 'Nuevo monitoreo'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs text-emerald-300">
          {notice}
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={submitScout}
          className="grid gap-3 rounded-lg border border-slate-800 bg-slate-950/50 p-4 md:grid-cols-4"
        >
          <select
            value={scoutFieldId}
            onChange={(e) => setScoutFieldId(e.target.value)}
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
            value={scoutType}
            onChange={(e) => setScoutType(e.target.value as ScoutType)}
            className={inputCls}
          >
            {Object.entries(SCOUT_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <input
            required
            placeholder="Categoría / plaga *"
            value={scoutCategory}
            onChange={(e) => setScoutCategory(e.target.value)}
            className={inputCls}
          />
          <select
            value={scoutSeverity}
            onChange={(e) => setScoutSeverity(e.target.value as SeverityLevel)}
            className={inputCls}
          >
            {Object.entries(SEVERITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                Severidad: {label}
              </option>
            ))}
          </select>
          <input
            type="number"
            step="any"
            min="0"
            max="100"
            placeholder="Incidencia %"
            value={scoutIncidence}
            onChange={(e) => setScoutIncidence(e.target.value)}
            className={inputCls}
          />
          <input
            required
            type="number"
            step="any"
            placeholder="Latitud *"
            value={scoutLat}
            onChange={(e) => setScoutLat(e.target.value)}
            className={inputCls}
          />
          <input
            required
            type="number"
            step="any"
            placeholder="Longitud *"
            value={scoutLng}
            onChange={(e) => setScoutLng(e.target.value)}
            className={inputCls}
          />
          <input
            placeholder="Observaciones"
            value={scoutNotes}
            onChange={(e) => setScoutNotes(e.target.value)}
            className={inputCls}
          />
          <button
            type="submit"
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 md:col-span-4"
          >
            Registrar monitoreo
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Presión de plagas */}
        <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-4">
          <h4 className="mb-3 text-xs font-semibold text-slate-300">
            Presión por categoría (30 días)
          </h4>
          {loading ? (
            <p className="text-xs text-slate-500">Cargando…</p>
          ) : pressure.length === 0 ? (
            <p className="text-xs text-slate-500">Sin registros de scouting todavía.</p>
          ) : (
            <ul className="space-y-2">
              {pressure.map((p) => (
                <li
                  key={p.category}
                  className="flex items-center justify-between rounded-md bg-slate-900 px-3 py-2 text-xs"
                >
                  <span className="text-slate-300">
                    {p.category}{' '}
                    <span className="text-slate-500">
                      ×{p.count} · últ. {new Date(p.lastSeen).toLocaleDateString('es-UY')}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-slate-400">{trendLabel(p.trend)}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] ${severityBadge(
                        p.avgSeverity >= 3
                          ? 'critical'
                          : p.avgSeverity >= 2
                            ? 'high'
                            : p.avgSeverity >= 1
                              ? 'medium'
                              : 'low'
                      )}`}
                    >
                      {p.avgSeverity.toFixed(1)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Monitoreos recientes */}
        <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-4">
          <h4 className="mb-3 text-xs font-semibold text-slate-300">Monitoreos recientes</h4>
          {loading ? (
            <p className="text-xs text-slate-500">Cargando…</p>
          ) : scouts.length === 0 ? (
            <p className="text-xs text-slate-500">
              Registrá el primer scouting con &quot;Nuevo monitoreo&quot;.
            </p>
          ) : (
            <ul className="space-y-2">
              {scouts.map((s) => (
                <li key={s.id} className="rounded-md bg-slate-900 px-3 py-2 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-200">
                      {s.category}
                      {s.fieldName ? ` · ${s.fieldName}` : ''}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] ${severityBadge(s.severity)}`}
                    >
                      {s.severity ? SEVERITY_LABELS[s.severity] : '—'}
                    </span>
                  </div>
                  <p className="text-slate-500">
                    {SCOUT_TYPE_LABELS[s.scoutType] ?? s.scoutType}
                    {s.incidencePct !== null ? ` · ${s.incidencePct}%` : ''} ·{' '}
                    {new Date(s.recordedAt).toLocaleDateString('es-UY')}
                  </p>
                  {s.notes && <p className="text-slate-400">{s.notes}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Puntos de monitoreo */}
        <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h4 className="text-xs font-semibold text-slate-300">Puntos de monitoreo</h4>
            <button
              type="button"
              onClick={() => setPointFormOpen((v) => !v)}
              className="rounded-md border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800"
            >
              {pointFormOpen ? 'Cancelar' : '+ Punto'}
            </button>
          </div>
          {pointFormOpen && (
            <form
              onSubmit={submitPoint}
              className="mb-3 grid gap-2 rounded-md border border-slate-800 bg-slate-900 p-3"
            >
              <select
                required
                value={pointFieldId}
                onChange={(e) => setPointFieldId(e.target.value)}
                className={inputCls}
              >
                <option value="">Campo *</option>
                {fields.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Nombre (ej: Trampa lote norte) *"
                value={pointName}
                onChange={(e) => setPointName(e.target.value)}
                className={inputCls}
              />
              <select
                value={pointKind}
                onChange={(e) => setPointKind(e.target.value as MonitoringKind)}
                className={inputCls}
              >
                {Object.entries(KIND_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  type="number"
                  step="any"
                  placeholder="Latitud *"
                  value={pointLat}
                  onChange={(e) => setPointLat(e.target.value)}
                  className={inputCls}
                />
                <input
                  required
                  type="number"
                  step="any"
                  placeholder="Longitud *"
                  value={pointLng}
                  onChange={(e) => setPointLng(e.target.value)}
                  className={inputCls}
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
              >
                Crear punto
              </button>
            </form>
          )}
          {loading ? (
            <p className="text-xs text-slate-500">Cargando…</p>
          ) : points.length === 0 ? (
            <p className="text-xs text-slate-500">
              Sin puntos cargados — usá &quot;+ Punto&quot; para crear el primero.
            </p>
          ) : (
            <ul className="space-y-2">
              {points.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between rounded-md bg-slate-900 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-medium text-slate-200">{p.name}</p>
                    <p className="text-slate-500">
                      {KIND_LABELS[p.kind] ?? p.kind} · {p.gpsLat.toFixed(3)}, {p.gpsLng.toFixed(3)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void togglePoint(p)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border ${
                      p.active
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                        : 'bg-slate-800 text-slate-500 border-slate-700'
                    }`}
                  >
                    {p.active ? 'Activo' : 'Inactivo'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
