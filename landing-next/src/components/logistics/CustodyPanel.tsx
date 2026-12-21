'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { authenticatedFetch } from '@/lib/api';
import {
  Package,
  Plus,
  Radio,
  ShieldCheck,
  AlertTriangle,
  ArrowRightLeft,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';

// Cadena de custodia — consume /api/v1/custody/* (auth org-scoped) y linkea
// al tracking público /track/[tracking_number] (verificación sin login).

interface Shipment {
  id: string;
  tracking_number: string;
  kind?: string;
  status: string;
  mode?: string;
  origin?: string | null;
  destination?: string | null;
  weight_kg?: number | null;
  declared_value?: number | null;
  currency?: string;
  created_at?: string;
  updated_at?: string;
}

interface CustodyEvent {
  id?: string;
  seq: number;
  event_type: string;
  section?: string | null;
  actor_type?: string;
  location?: { name?: string; address?: string } | null;
  quantity?: number | null;
  condition?: string | null;
  notes?: string | null;
  event_hash?: string;
  anomalies?: unknown[];
  created_at?: string;
}

interface CustodyFlag {
  id?: string;
  rule?: string;
  severity?: string;
  detail?: Record<string, unknown>;
  created_at?: string;
}

interface ShipmentDetail {
  shipment: Shipment;
  events: CustodyEvent[];
  open_flags: CustodyFlag[];
}

interface VerifyResult {
  chain_valid?: boolean;
  events_checked?: number;
  broken_at_seq?: number | null;
  errors?: unknown[];
}

const EVENT_LABELS: Record<string, string> = {
  created: 'Creado',
  received: 'Recibido',
  sorted: 'Clasificado',
  dispatch_confirmed: 'Despacho confirmado',
  linehaul_loaded: 'Carga en larga distancia',
  hub_arrival: 'Llegada a hub',
  customs_scan: 'Escaneo de aduana',
  out_for_delivery: 'En reparto',
  delivered: 'Entregado',
  exception: 'Excepción',
  custody_transfer: 'Traspaso de custodia',
  returned: 'Devuelto',
};

const SCAN_EVENT_TYPES = Object.keys(EVENT_LABELS).filter((t) => t !== 'created');
const SECTIONS = ['reception', 'sorting', 'dispatch', 'transit', 'hub', 'customs', 'last_mile'];
const SECTION_LABELS: Record<string, string> = {
  reception: 'Recepción',
  sorting: 'Clasificación',
  dispatch: 'Despacho',
  transit: 'Tránsito',
  hub: 'Hub',
  customs: 'Aduana',
  last_mile: 'Última milla',
};

const STATUS_STYLES: Record<string, string> = {
  created: 'bg-slate-700/50 text-slate-300',
  accepted_origin: 'bg-sky-500/10 text-sky-300 border border-sky-500/30',
  in_transit: 'bg-blue-500/10 text-blue-300 border border-blue-500/30',
  customs_hold: 'bg-amber-500/10 text-amber-300 border border-amber-500/30',
  out_for_delivery: 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/30',
  delivered: 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30',
  returned: 'bg-red-500/10 text-red-300 border border-red-500/30',
  exception: 'bg-red-500/10 text-red-300 border border-red-500/30',
};

const inputCls =
  'mt-1 w-full rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40';
const labelCls = 'block text-xs font-medium text-slate-300';
const btnPrimary =
  'rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 disabled:opacity-50';
const btnGhost =
  'rounded-lg border border-white/[0.12] bg-[#151B2E] px-3 py-1.5 text-sm font-medium text-slate-200 transition-colors hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50';

function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleString('es-UY', { dateStyle: 'short', timeStyle: 'short' });
}

export function CustodyPanel({ orgId }: { orgId: string }) {
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Crear shipment
  const [showCreate, setShowCreate] = useState(false);
  const [cTracking, setCTracking] = useState('');
  const [cKind, setCKind] = useState('package');
  const [cMode, setCMode] = useState('road');
  const [cOrigin, setCOrigin] = useState('');
  const [cDestination, setCDestination] = useState('');
  const [cWeight, setCWeight] = useState('');
  const [cDescription, setCDescription] = useState('');
  const [saving, setSaving] = useState(false);

  // Detalle
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ShipmentDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [verify, setVerify] = useState<VerifyResult | null>(null);
  const [verifying, setVerifying] = useState(false);

  // Nuevo evento de escaneo
  const [eType, setEType] = useState<string>('received');
  const [eSection, setESection] = useState('reception');
  const [eLocation, setELocation] = useState('');
  const [eNotes, setENotes] = useState('');
  const [eQuantity, setEQuantity] = useState('');
  const [eCondition, setECondition] = useState('');

  // Traspaso de custodia
  const [showTransfer, setShowTransfer] = useState(false);
  const [tActor, setTActor] = useState('');

  const orgQuery = orgId ? `?org_id=${encodeURIComponent(orgId)}` : '';

  const loadShipments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authenticatedFetch(`/api/v1/custody/shipments${orgQuery}`);
      if (!res.ok) {
        setError(`No se pudieron cargar envíos (${res.status}).`);
        return;
      }
      const data = await res.json();
      setShipments(Array.isArray(data?.shipments) ? data.shipments : []);
    } catch {
      setError('Error de red cargando envíos.');
    } finally {
      setLoading(false);
    }
  }, [orgQuery]);

  const loadDetail = useCallback(
    async (id: string) => {
      setDetailLoading(true);
      setVerify(null);
      try {
        const res = await authenticatedFetch(`/api/v1/custody/shipments/${id}${orgQuery}`);
        if (!res.ok) {
          setDetail(null);
          return;
        }
        setDetail((await res.json()) as ShipmentDetail);
      } catch {
        setDetail(null);
      } finally {
        setDetailLoading(false);
      }
    },
    [orgQuery]
  );

  useEffect(() => {
    void loadShipments();
  }, [loadShipments]);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
    else setDetail(null);
  }, [selectedId, loadDetail]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cTracking.trim()) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authenticatedFetch('/api/v1/custody/shipments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tracking_number: cTracking.trim(),
          kind: cKind,
          mode: cMode,
          origin: cOrigin.trim() || undefined,
          destination: cDestination.trim() || undefined,
          weight_kg: cWeight ? Number(cWeight) : undefined,
          description: cDescription.trim() || undefined,
          org_id: orgId || undefined,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        setError(
          j?.error === 'tracking_number ya existe en esta org'
            ? 'Ese tracking ya existe.'
            : `Error creando envío (${res.status}).`
        );
        return;
      }
      const j = await res.json();
      setNotice(
        `Envío ${j?.shipment?.tracking_number ?? cTracking} creado — el evento genesis ya quedó sellado en la cadena.`
      );
      setShowCreate(false);
      setCTracking('');
      setCOrigin('');
      setCDestination('');
      setCWeight('');
      setCDescription('');
      await loadShipments();
      if (j?.shipment?.id) setSelectedId(j.shipment.id);
    } catch {
      setError('Error de red creando envío.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !detail) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await authenticatedFetch(
        `/api/v1/custody/shipments/${selectedId}/events${orgQuery}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event_type: eType,
            section: eSection,
            location: eLocation.trim() ? { name: eLocation.trim() } : null,
            notes: eNotes.trim() || undefined,
            quantity: eQuantity ? Number(eQuantity) : undefined,
            condition: eCondition.trim() || undefined,
          }),
        }
      );
      const j = await res.json().catch(() => null);
      if (!res.ok) {
        setError(
          j?.error === 'shipment_delivered_es_terminal' ||
            j?.error === 'shipment_returned_es_terminal'
            ? 'El envío ya está en estado terminal — no admite más eventos.'
            : `Evento rechazado (${res.status}): ${j?.error ?? 'error'}`
        );
        return;
      }
      setNotice(
        `Escaneo #${j?.seq ?? '—'} sellado — hash ${String(j?.event_hash ?? '').slice(0, 12)}…`
      );
      setENotes('');
      setELocation('');
      setEQuantity('');
      setECondition('');
      await loadDetail(selectedId);
      await loadShipments();
    } catch {
      setError('Error de red registrando escaneo.');
    } finally {
      setSaving(false);
    }
  };

  const handleTransfer = async () => {
    if (!selectedId || !tActor.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await authenticatedFetch(
        `/api/v1/custody/shipments/${selectedId}/custody-transfer${orgQuery}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ to_actor_id: tActor.trim() }),
        }
      );
      const j = await res.json().catch(() => null);
      if (!res.ok) {
        setError(`Traspaso rechazado (${res.status}): ${j?.error ?? 'error'}`);
        return;
      }
      setNotice('Custodia transferida — evento sellado en la cadena.');
      setShowTransfer(false);
      setTActor('');
      await loadDetail(selectedId);
    } catch {
      setError('Error de red en el traspaso.');
    } finally {
      setSaving(false);
    }
  };

  const handleVerify = async () => {
    if (!selectedId) return;
    setVerifying(true);
    try {
      const res = await authenticatedFetch(
        `/api/v1/custody/shipments/${selectedId}/verify${orgQuery}`
      );
      if (res.ok) setVerify((await res.json()) as VerifyResult);
      else setVerify(null);
    } catch {
      setVerify(null);
    } finally {
      setVerifying(false);
    }
  };

  const inTransit = shipments.filter((s) =>
    ['accepted_origin', 'in_transit', 'customs_hold', 'out_for_delivery'].includes(s.status)
  ).length;
  const delivered = shipments.filter((s) => s.status === 'delivered').length;

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
          <p className="text-xs font-medium text-slate-500">Envíos registrados</p>
          <p className="mt-1 text-2xl font-bold text-white">{shipments.length}</p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
          <p className="text-xs font-medium text-slate-500">En tránsito</p>
          <p className="mt-1 text-2xl font-bold text-blue-300">{inTransit}</p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
          <p className="text-xs font-medium text-slate-500">Entregados</p>
          <p className="mt-1 text-2xl font-bold text-emerald-400">{delivered}</p>
        </div>
      </div>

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

      {/* Crear envío */}
      <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-300">
            <Package className="h-4 w-4 text-emerald-400" /> Envíos con cadena de custodia
          </h2>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void loadShipments()}
              className={btnGhost}
              aria-label="Recargar envíos"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setShowCreate((v) => !v)} className={btnPrimary}>
              <Plus className="mr-1 inline h-4 w-4" /> Nuevo envío
            </button>
          </div>
        </div>

        {showCreate && (
          <form onSubmit={handleCreate} className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label htmlFor="cust-tracking" className={labelCls}>
                N° de tracking *
              </label>
              <input
                id="cust-tracking"
                value={cTracking}
                onChange={(e) => setCTracking(e.target.value)}
                required
                placeholder="BYE-2026-0001"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="cust-kind" className={labelCls}>
                Tipo
              </label>
              <select
                id="cust-kind"
                value={cKind}
                onChange={(e) => setCKind(e.target.value)}
                className={inputCls}
              >
                <option value="package">Paquete</option>
                <option value="pallet">Pallet</option>
                <option value="document">Documento</option>
                <option value="container">Contenedor</option>
              </select>
            </div>
            <div>
              <label htmlFor="cust-mode" className={labelCls}>
                Modo
              </label>
              <select
                id="cust-mode"
                value={cMode}
                onChange={(e) => setCMode(e.target.value)}
                className={inputCls}
              >
                <option value="road">Terrestre</option>
                <option value="air">Aéreo</option>
                <option value="sea">Marítimo</option>
              </select>
            </div>
            <div>
              <label htmlFor="cust-origin" className={labelCls}>
                Origen
              </label>
              <input
                id="cust-origin"
                value={cOrigin}
                onChange={(e) => setCOrigin(e.target.value)}
                placeholder="Montevideo"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="cust-dest" className={labelCls}>
                Destino
              </label>
              <input
                id="cust-dest"
                value={cDestination}
                onChange={(e) => setCDestination(e.target.value)}
                placeholder="Buenos Aires"
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="cust-weight" className={labelCls}>
                Peso (kg)
              </label>
              <input
                id="cust-weight"
                type="number"
                min="0"
                step="0.01"
                value={cWeight}
                onChange={(e) => setCWeight(e.target.value)}
                className={inputCls}
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="cust-desc" className={labelCls}>
                Descripción
              </label>
              <input
                id="cust-desc"
                value={cDescription}
                onChange={(e) => setCDescription(e.target.value)}
                placeholder="Contenido del envío"
                className={inputCls}
              />
            </div>
            <div className="md:col-span-3">
              <button type="submit" disabled={saving} className={btnPrimary}>
                {saving ? 'Creando…' : 'Crear envío y sellar evento inicial'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Lista de shipments */}
      <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#151B2E]">
        <table className="min-w-full divide-y divide-white/[0.06] text-sm">
          <caption className="sr-only">Envíos con cadena de custodia</caption>
          <thead className="bg-white/[0.04] text-left text-xs font-semibold text-slate-400">
            <tr>
              <th scope="col" className="px-4 py-3">
                Tracking
              </th>
              <th scope="col" className="px-4 py-3">
                Ruta
              </th>
              <th scope="col" className="px-4 py-3">
                Modo
              </th>
              <th scope="col" className="px-4 py-3">
                Estado
              </th>
              <th scope="col" className="px-4 py-3">
                Creado
              </th>
              <th scope="col" className="px-4 py-3">
                Acciones
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  Cargando envíos…
                </td>
              </tr>
            ) : shipments.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  <Package className="mx-auto mb-2 h-8 w-8 text-slate-600" />
                  Sin envíos todavía — creá el primero para sellar su cadena de custodia.
                </td>
              </tr>
            ) : (
              shipments.map((s) => (
                <tr
                  key={s.id}
                  className={`transition-colors hover:bg-white/[0.02] ${selectedId === s.id ? 'bg-emerald-500/[0.04]' : ''}`}
                >
                  <td className="px-4 py-3 font-mono text-xs font-medium text-slate-200">
                    {s.tracking_number}
                  </td>
                  <td className="px-4 py-3 text-slate-400">
                    {s.origin || '—'} <ArrowRightLeft className="inline h-3 w-3" />{' '}
                    {s.destination || '—'}
                  </td>
                  <td className="px-4 py-3 text-slate-400 capitalize">{s.mode || '—'}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium ${STATUS_STYLES[s.status] ?? 'bg-slate-700/50 text-slate-300'}`}
                    >
                      {s.status.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{fmtDate(s.created_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedId(s.id)}
                        className="rounded text-xs font-medium text-emerald-400 hover:text-emerald-300 hover:underline"
                      >
                        Cadena
                      </button>
                      <Link
                        href={`/track/${encodeURIComponent(s.tracking_number)}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 rounded text-xs font-medium text-slate-400 hover:text-slate-200 hover:underline"
                      >
                        Público <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Detalle: timeline + verify + flags + nuevo evento */}
      {selectedId && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="space-y-4 xl:col-span-2">
            <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-300">
                  Cadena de custodia —{' '}
                  <span className="font-mono text-emerald-300">
                    {detail?.shipment?.tracking_number ?? '…'}
                  </span>
                </h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleVerify()}
                    disabled={verifying}
                    className={btnGhost}
                  >
                    <ShieldCheck className="mr-1 inline h-4 w-4" />
                    {verifying ? 'Verificando…' : 'Verificar cadena'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowTransfer((v) => !v)}
                    className={btnGhost}
                  >
                    <ArrowRightLeft className="mr-1 inline h-4 w-4" /> Transferir
                  </button>
                </div>
              </div>

              {verify && (
                <div
                  className={`mt-3 rounded-lg border px-4 py-3 text-sm ${verify.chain_valid ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-red-500/30 bg-red-500/10 text-red-300'}`}
                >
                  {verify.chain_valid
                    ? `Cadena íntegra — ${verify.events_checked ?? 0} eventos verificados criptográficamente.`
                    : `Cadena ROTA en el evento seq ${verify.broken_at_seq ?? '?'} — no usar como evidencia.`}
                </div>
              )}

              {detail?.open_flags && detail.open_flags.length > 0 && (
                <div className="mt-3 space-y-1">
                  {detail.open_flags.map((f, i) => (
                    <div
                      key={f.id ?? i}
                      className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span className="font-mono">{f.rule}</span>
                      {f.severity && <span className="ml-auto uppercase">{f.severity}</span>}
                    </div>
                  ))}
                </div>
              )}

              {showTransfer && (
                <div className="mt-3 flex gap-2 rounded-lg border border-white/[0.08] bg-white/[0.02] p-3">
                  <input
                    value={tActor}
                    onChange={(e) => setTActor(e.target.value)}
                    placeholder="ID del nuevo custodio (courier / depósito / aduana)"
                    className={inputCls.replace('mt-1 ', '')}
                  />
                  <button
                    type="button"
                    onClick={() => void handleTransfer()}
                    disabled={saving || !tActor.trim()}
                    className={btnPrimary}
                  >
                    Sellar traspaso
                  </button>
                </div>
              )}

              <ol className="mt-4 space-y-0">
                {detailLoading && (
                  <li className="py-4 text-center text-sm text-slate-500">Cargando eventos…</li>
                )}
                {!detailLoading && detail && detail.events.length === 0 && (
                  <li className="py-4 text-center text-sm text-slate-500">Sin eventos.</li>
                )}
                {detail?.events.map((ev, idx) => {
                  const isLast = idx === (detail?.events.length ?? 0) - 1;
                  const hasAnomalies = Array.isArray(ev.anomalies) && ev.anomalies.length > 0;
                  return (
                    <li key={ev.id ?? ev.seq} className="relative flex gap-3 pb-4">
                      <div className="flex flex-col items-center">
                        <span
                          className={`mt-1 h-2.5 w-2.5 rounded-full ${isLast ? 'bg-emerald-400' : 'bg-slate-600'}`}
                        />
                        {!isLast && <span className="w-px flex-1 bg-slate-700/60" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-slate-200">
                            #{ev.seq} · {EVENT_LABELS[ev.event_type] ?? ev.event_type}
                          </span>
                          {ev.section && (
                            <span className="rounded bg-slate-700/50 px-2 py-0.5 text-[10px] uppercase tracking-wide text-slate-400">
                              {SECTION_LABELS[ev.section] ?? ev.section}
                            </span>
                          )}
                          {hasAnomalies && (
                            <span className="rounded bg-amber-500/10 px-2 py-0.5 text-[10px] uppercase text-amber-300">
                              anomalía
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                          <span>{fmtDate(ev.created_at)}</span>
                          {ev.location?.name && <span>📍 {ev.location.name}</span>}
                          {ev.quantity != null && <span>qty {ev.quantity}</span>}
                          {ev.condition && <span>cond: {ev.condition}</span>}
                        </div>
                        {ev.notes && <p className="mt-0.5 text-xs text-slate-500">{ev.notes}</p>}
                        {ev.event_hash && (
                          <p className="mt-0.5 break-all font-mono text-[10px] text-slate-600">
                            {ev.event_hash.slice(0, 24)}…
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>

          {/* Form nuevo evento */}
          <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-300">
              <Radio className="h-4 w-4 text-cyan-400" /> Registrar escaneo
            </h2>
            <form onSubmit={handleAddEvent} className="mt-3 space-y-3">
              <div>
                <label htmlFor="ev-type" className={labelCls}>
                  Evento
                </label>
                <select
                  id="ev-type"
                  value={eType}
                  onChange={(e) => setEType(e.target.value)}
                  className={inputCls}
                >
                  {SCAN_EVENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {EVENT_LABELS[t] ?? t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ev-section" className={labelCls}>
                  Sección
                </label>
                <select
                  id="ev-section"
                  value={eSection}
                  onChange={(e) => setESection(e.target.value)}
                  className={inputCls}
                >
                  {SECTIONS.map((s) => (
                    <option key={s} value={s}>
                      {SECTION_LABELS[s] ?? s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ev-loc" className={labelCls}>
                  Ubicación
                </label>
                <input
                  id="ev-loc"
                  value={eLocation}
                  onChange={(e) => setELocation(e.target.value)}
                  placeholder="Hub Pocitos, Montevideo"
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ev-qty" className={labelCls}>
                    Cantidad
                  </label>
                  <input
                    id="ev-qty"
                    type="number"
                    min="0"
                    step="0.01"
                    value={eQuantity}
                    onChange={(e) => setEQuantity(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="ev-cond" className={labelCls}>
                    Condición
                  </label>
                  <input
                    id="ev-cond"
                    value={eCondition}
                    onChange={(e) => setECondition(e.target.value)}
                    placeholder="OK / dañado"
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="ev-notes" className={labelCls}>
                  Notas
                </label>
                <input
                  id="ev-notes"
                  value={eNotes}
                  onChange={(e) => setENotes(e.target.value)}
                  placeholder="Detalle del escaneo"
                  className={inputCls}
                />
              </div>
              <button type="submit" disabled={saving} className={`${btnPrimary} w-full`}>
                {saving ? 'Sellando…' : 'Sellar evento en la cadena'}
              </button>
              <p className="text-[11px] leading-relaxed text-slate-500">
                Cada escaneo genera seq + prev_hash + payload_hash + event_hash encadenados. El
                cliente puede verificar la cadena completa sin login en el link público.
              </p>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
