'use client';

import React, { useEffect, useState } from 'react';
import {
  Package,
  ShieldCheck,
  ShieldX,
  MapPin,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Link2,
} from 'lucide-react';
import { buildApiUrl } from '@/lib/api';

interface TrackEvent {
  seq: number;
  event_type: string;
  section: string | null;
  location: unknown;
  quantity: number | null;
  condition: string | null;
  notes: string | null;
  event_hash: string;
  has_anomalies: boolean;
  created_at: string;
}

interface TrackResponse {
  tracking_number: string;
  status: string;
  kind: string;
  mode: string;
  origin: unknown;
  destination: unknown;
  head_hash: string | null;
  event_count: number;
  events: TrackEvent[];
  verify_url: string;
}

interface VerifyResponse {
  chain_valid: boolean;
  events_checked: number;
  broken_at_seq: number | null;
  verified_at: string;
}

const EVENT_LABELS: Record<string, string> = {
  created: 'Envío creado',
  received: 'Recibido en origen',
  sorted: 'Clasificado',
  dispatch_confirmed: 'Despachado',
  linehaul_loaded: 'Cargado en transporte',
  hub_arrival: 'Llegada a hub',
  customs_scan: 'Trámite de aduana',
  out_for_delivery: 'En reparto',
  delivered: 'Entregado',
  exception: 'Excepción',
  custody_transfer: 'Traspaso de custodia',
  returned: 'Devuelto',
};

const STATUS_LABELS: Record<string, string> = {
  created: 'Creado',
  accepted_origin: 'Aceptado en origen',
  in_transit: 'En tránsito',
  customs_hold: 'En aduana',
  out_for_delivery: 'En reparto',
  delivered: 'Entregado',
  returned: 'Devuelto',
  exception: 'Con incidencia',
};

function formatTs(iso: string): string {
  try {
    return new Date(iso).toLocaleString('es-UY', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export default function TrackView({ trackingNumber }: { trackingNumber: string }) {
  const [data, setData] = useState<TrackResponse | null>(null);
  const [verify, setVerify] = useState<VerifyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(buildApiUrl(`/api/v1/track/${encodeURIComponent(trackingNumber)}`));
        if (!res.ok) {
          if (!cancelled) setError(res.status === 404 ? 'not_found' : 'error');
          return;
        }
        const json = (await res.json()) as TrackResponse;
        if (cancelled) return;
        setData(json);
        // Verificación criptográfica automática de la cadena
        const vres = await fetch(
          buildApiUrl(`/api/v1/track/${encodeURIComponent(trackingNumber)}/verify`)
        );
        if (vres.ok && !cancelled) {
          setVerify((await vres.json()) as VerifyResponse);
        }
      } catch {
        if (!cancelled) setError('error');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [trackingNumber]);

  if (loading) {
    return (
      <main className="min-h-screen bg-[#0B0F19] text-slate-200 flex items-center justify-center">
        <div className="text-center">
          <Package className="w-10 h-10 mx-auto mb-4 text-slate-500 animate-pulse" />
          <p className="text-slate-400">Verificando cadena de custodia…</p>
        </div>
      </main>
    );
  }

  if (error === 'not_found' || !data) {
    return (
      <main className="min-h-screen bg-[#0B0F19] text-slate-200 flex items-center justify-center">
        <div className="text-center max-w-md px-6">
          <Package className="w-12 h-12 mx-auto mb-4 text-slate-600" />
          <h1 className="text-xl font-semibold mb-2">Envío no encontrado</h1>
          <p className="text-slate-400 text-sm">
            El número de tracking <code className="text-slate-300">{trackingNumber}</code> no existe
            o aún no fue registrado en la red de custodia ByeBut.
          </p>
        </div>
      </main>
    );
  }

  const statusLabel = STATUS_LABELS[data.status] ?? data.status;

  return (
    <main className="min-h-screen bg-[#0B0F19] text-slate-200">
      <div className="max-w-2xl mx-auto px-4 py-10">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-1">
            <Package className="w-6 h-6 text-emerald-400" />
            <span className="text-xs uppercase tracking-widest text-slate-500">
              Cadena de custodia verificable
            </span>
          </div>
          <h1 className="text-2xl font-bold font-mono">{data.tracking_number}</h1>
          <div className="mt-3 flex items-center gap-3 flex-wrap">
            <span className="px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-300 text-sm border border-emerald-500/20">
              {statusLabel}
            </span>
            <span className="text-xs text-slate-500 uppercase">
              {data.mode} · {data.kind}
            </span>
          </div>
        </div>

        {/* Verificación */}
        <div
          className={`mb-8 rounded-xl border p-4 flex items-start gap-3 ${
            verify?.chain_valid
              ? 'border-emerald-500/30 bg-emerald-500/5'
              : 'border-amber-500/30 bg-amber-500/5'
          }`}
        >
          {verify?.chain_valid ? (
            <ShieldCheck className="w-5 h-5 text-emerald-400 mt-0.5 shrink-0" />
          ) : (
            <ShieldX className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
          )}
          <div className="text-sm">
            <p className="font-medium">
              {verify?.chain_valid
                ? `Cadena íntegra — ${verify.events_checked} eventos verificados criptográficamente`
                : 'Verificación de cadena no disponible o incompleta'}
            </p>
            <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
              <Link2 className="w-3 h-3" />
              head hash:{' '}
              <code className="font-mono text-[10px] break-all">
                {data.head_hash ? `${data.head_hash.slice(0, 24)}…` : '—'}
              </code>
            </p>
          </div>
        </div>

        {/* Timeline */}
        <div className="space-y-0">
          {data.events.length === 0 && (
            <p className="text-slate-500 text-sm text-center py-8">
              Sin eventos registrados todavía.
            </p>
          )}
          {data.events.map((e, i) => {
            const isLast = i === data.events.length - 1;
            const loc = e.location as { name?: string; address?: string } | null;
            return (
              <div key={e.seq} className="flex gap-4">
                {/* Línea temporal */}
                <div className="flex flex-col items-center">
                  <div
                    className={`w-3 h-3 rounded-full mt-1.5 shrink-0 ${
                      isLast ? 'bg-emerald-400' : 'bg-slate-600'
                    } ${e.has_anomalies ? 'ring-2 ring-amber-400' : ''}`}
                  />
                  {!isLast && <div className="w-px flex-1 bg-slate-700/60" />}
                </div>
                {/* Contenido */}
                <div className={`pb-6 ${isLast ? 'pb-0' : ''} flex-1 min-w-0`}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium">
                      {EVENT_LABELS[e.event_type] ?? e.event_type}
                    </span>
                    {e.section && (
                      <span className="text-[10px] uppercase tracking-wide px-2 py-0.5 rounded bg-slate-700/50 text-slate-400">
                        {e.section}
                      </span>
                    )}
                    {e.has_anomalies && (
                      <span className="flex items-center gap-1 text-[10px] text-amber-400">
                        <AlertTriangle className="w-3 h-3" /> incidencia
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 mt-1 flex items-center gap-3 flex-wrap">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatTs(e.created_at)}
                    </span>
                    {loc?.name && (
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {loc.name}
                      </span>
                    )}
                    {e.quantity != null && <span>×{e.quantity}</span>}
                  </div>
                  {e.notes && <p className="text-xs text-slate-500 mt-1">{e.notes}</p>}
                  <p className="text-[10px] font-mono text-slate-600 mt-1 break-all">
                    #{e.seq} · {e.event_hash.slice(0, 20)}…
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer verify hint */}
        <div className="mt-10 pt-6 border-t border-slate-800 text-xs text-slate-500 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-500/60" />
          Cada evento está encadenado criptográficamente (hash del anterior + contenido + timestamp
          + actor). Cualquier alteración rompe la cadena y es detectable.
        </div>
      </div>
    </main>
  );
}
