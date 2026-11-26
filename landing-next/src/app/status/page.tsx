'use client';

import React, { useEffect, useState } from 'react';
import { Header } from '@/components/sections/Header';

// Ruta relativa → rewrite /api/v1/* → backend. NEXT_PUBLIC_API_URL solo
// hace falta si el frontend y el backend viven en orígenes distintos.
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? '';

interface WindowStats {
  checks_total: number;
  checks_up: number;
  checks_down: number;
  checks_asleep?: number;
  uptime_pct: number | null;
  avg_latency_ms: number | null;
  last_status: string | null;
  last_checked_at: string | null;
  last_latency_ms: number | null;
}

interface StatusResponse {
  generated_at: string;
  services: Record<string, Record<string, WindowStats>>;
  proof: {
    algorithm: string;
    chain_head: string | null;
    latest_signed_checks: Array<Record<string, unknown>>;
    note: string;
  };
}

const STATUS_STYLE: Record<string, { dot: string; label: string }> = {
  up: { dot: 'bg-emerald-400', label: 'Operativo' },
  degraded: { dot: 'bg-amber-400', label: 'Degradado' },
  down: { dot: 'bg-red-400', label: 'Caído' },
  asleep: { dot: 'bg-sky-400', label: 'En reposo' },
};

export default function StatusPage() {
  const [data, setData] = useState<StatusResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  const load = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/status`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setData(await res.json());
      setError(null);
      setLastUpdate(new Date());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error de conexión');
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, []);

  const services = data ? Object.entries(data.services) : [];
  // 'asleep' no es falla: un servicio dormido por el Power Governor
  // está bien — cuenta como operativo para el banner general.
  const allUp = services.every(([, w]) => {
    const s = w['24h']?.last_status;
    return s === 'up' || s === 'asleep';
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Header />
      <div className="max-w-4xl mx-auto px-6 py-12">
        <header className="mb-10">
          <h1 className="text-3xl font-bold tracking-tight">Estado del Sistema</h1>
          <p className="mt-2 text-slate-400">
            Disponibilidad medida en tiempo real por UptimeSentryAgent. Cada medición va firmada
            criptográficamente —{' '}
            <a href="#verificacion" className="text-cyan-400 hover:underline">
              verificable abajo
            </a>
            .
          </p>
          {lastUpdate && (
            <p className="mt-1 text-xs text-slate-500">
              Actualizado {lastUpdate.toLocaleTimeString('es-UY')} · auto-refresh 60s
            </p>
          )}
        </header>

        {error && (
          <div className="mb-6 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            No se pudo obtener el estado: {error}
          </div>
        )}

        {!data && !error && <p className="text-slate-400">Cargando estado…</p>}

        {data && (
          <>
            <div
              className={`mb-8 rounded-xl border p-5 ${
                allUp
                  ? 'border-emerald-500/30 bg-emerald-500/10'
                  : 'border-amber-500/30 bg-amber-500/10'
              }`}
            >
              <div className="flex items-center gap-3">
                <span
                  className={`h-3 w-3 rounded-full ${allUp ? 'bg-emerald-400' : 'bg-amber-400'}`}
                />
                <span className="font-semibold">
                  {allUp ? 'Todos los sistemas operativos' : 'Algunos sistemas degradados'}
                </span>
              </div>
            </div>

            <div className="space-y-3">
              {services.map(([name, windows]) => {
                const w24 = windows['24h'];
                const w7 = windows['7d'];
                const w30 = windows['30d'];
                const status = w24?.last_status || 'unknown';
                const style = STATUS_STYLE[status] || {
                  dot: 'bg-slate-400',
                  label: status,
                };
                return (
                  <div
                    key={name}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-5 py-4"
                  >
                    <div className="flex items-center gap-3">
                      <span className={`h-2.5 w-2.5 rounded-full ${style.dot}`} />
                      <div>
                        <p className="font-medium">{name}</p>
                        <p className="text-xs text-slate-500">
                          {w24?.last_latency_ms != null && `${w24.last_latency_ms}ms · `}
                          {w24?.last_checked_at &&
                            `último check ${new Date(w24.last_checked_at).toLocaleTimeString('es-UY')}`}
                        </p>
                      </div>
                    </div>
                    <div className="text-right text-sm">
                      <p className="font-mono text-slate-300">{style.label}</p>
                      <p className="text-xs text-slate-500">
                        {w24?.uptime_pct != null && `24h ${w24.uptime_pct}% · `}
                        {w7?.uptime_pct != null && `7d ${w7.uptime_pct}% · `}
                        {w30?.uptime_pct != null && `30d ${w30.uptime_pct}%`}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {services.length === 0 && (
              <p className="text-slate-400">
                Sin mediciones registradas todavía. El agente reporta cada 60 segundos.
              </p>
            )}

            <section
              id="verificacion"
              className="mt-12 rounded-xl border border-white/10 bg-white/[0.02] p-6"
            >
              <h2 className="text-lg font-semibold">Verificación criptográfica</h2>
              <p className="mt-2 text-sm text-slate-400">{data.proof.note}</p>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex gap-2">
                  <dt className="w-36 shrink-0 text-slate-500">Algoritmo</dt>
                  <dd className="font-mono text-xs text-slate-300">{data.proof.algorithm}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-36 shrink-0 text-slate-500">Chain head</dt>
                  <dd className="font-mono text-xs break-all text-slate-300">
                    {data.proof.chain_head || 'sin checkpoints firmados aún'}
                  </dd>
                </div>
              </dl>
              <p className="mt-4 text-xs text-slate-500">
                Cada checkpoint incluye el hash del anterior — alterar una medición histórica rompe
                la cadena. Los checks sin firma aparecen como <code>signed: false</code> hasta que
                se configure la clave del agente.
              </p>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
