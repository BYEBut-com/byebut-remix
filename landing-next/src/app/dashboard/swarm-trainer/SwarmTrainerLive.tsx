'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  BarChart,
  Bar,
} from 'recharts';
import { Play, Pause, RefreshCw, Zap } from 'lucide-react';

interface MetricPoint {
  ts: string;
  xp_total: number;
  xp_gained: number;
  role: string;
  success: boolean;
  level: number;
  task_type: string;
}

interface MetricsResponse {
  agents: Record<string, MetricPoint[]>;
  updated_at: string;
}

interface StatusResponse {
  is_running: boolean;
  training_interval_secs: number;
  total_sessions: number;
}

const COLORS = [
  '#a855f7', '#3b82f6', '#22c55e', '#eab308', '#ef4444',
  '#06b6d4', '#f97316', '#ec4899', '#84cc16', '#8b5cf6',
];

const POLL_MS = 10_000;

export default function SwarmTrainerLive() {
  const [metrics, setMetrics] = useState<MetricsResponse | null>(null);
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const [mRes, sRes] = await Promise.all([
        fetch('/api/swarm-trainer?endpoint=metrics', { cache: 'no-store' }),
        fetch('/api/swarm-trainer?endpoint=status', { cache: 'no-store' }),
      ]);
      if (mRes.ok) setMetrics(await mRes.json());
      if (sRes.ok) setStatus(await sRes.json());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error de conexión');
    }
  }, []);

  useEffect(() => {
    fetchData();
    const id = setInterval(fetchData, POLL_MS);
    return () => clearInterval(id);
  }, [fetchData]);

  const post = useCallback(async (endpoint: string, body?: object) => {
    setBusy(endpoint);
    try {
      const res = await fetch(`/api/swarm-trainer?endpoint=${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await fetchData();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Acción falló');
    } finally {
      setBusy(null);
    }
  }, [fetchData]);

  // XP total acumulado por agente en el tiempo (una línea por agente)
  const xpSeries = useMemo(() => {
    if (!metrics?.agents) return [];
    const agents = Object.entries(metrics.agents)
      .sort((a, b) => (b[1].at(-1)?.xp_total ?? 0) - (a[1].at(-1)?.xp_total ?? 0))
      .slice(0, 6);

    // Unir todos los timestamps
    const allTs = new Set<string>();
    agents.forEach(([, pts]) => pts.forEach((p) => allTs.add(p.ts)));
    const sortedTs = [...allTs].sort();

    return sortedTs.map((ts) => {
      const row: Record<string, number | string> = {
        time: new Date(ts).toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit' }),
      };
      agents.forEach(([name, pts]) => {
        // último punto <= ts
        let val = 0;
        for (const p of pts) {
          if (p.ts <= ts) val = p.xp_total;
          else break;
        }
        row[name] = val;
      });
      return row;
    });
  }, [metrics]);

  // XP ganado por sesión (barras, últimos puntos de todos los agentes)
  const gainedSeries = useMemo(() => {
    if (!metrics?.agents) return [];
    const rows: { time: string; gained: number; success: number }[] = [];
    Object.values(metrics.agents).forEach((pts) => {
      pts.forEach((p) => {
        rows.push({
          time: new Date(p.ts).toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          gained: p.xp_gained,
          success: p.success ? 1 : 0,
        });
      });
    });
    return rows.sort((a, b) => a.time.localeCompare(b.time)).slice(-30);
  }, [metrics]);

  const agentNames = useMemo(
    () => Object.keys(metrics?.agents ?? {}),
    [metrics]
  );

  return (
    <div className="space-y-6">
      {/* Controles interactivos */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={() => post('run')}
          disabled={busy !== null}
          className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-purple-600 to-blue-600 px-4 py-2 text-sm font-medium text-white hover:from-purple-500 hover:to-blue-500 disabled:opacity-50 transition-all"
        >
          <Zap className="h-4 w-4" />
          {busy === 'run' ? 'Ejecutando…' : 'Ejecutar sesión ahora'}
        </button>
        {status?.is_running ? (
          <button
            onClick={() => post('stop')}
            disabled={busy !== null}
            className="flex items-center gap-2 rounded-lg bg-red-600/80 px-4 py-2 text-sm font-medium text-white hover:bg-red-500 disabled:opacity-50 transition-all"
          >
            <Pause className="h-4 w-4" /> Detener
          </button>
        ) : (
          <button
            onClick={() => post('start')}
            disabled={busy !== null}
            className="flex items-center gap-2 rounded-lg bg-green-600/80 px-4 py-2 text-sm font-medium text-white hover:bg-green-500 disabled:opacity-50 transition-all"
          >
            <Play className="h-4 w-4" /> Iniciar
          </button>
        )}
        <div className="flex items-center gap-2 ml-auto text-xs text-white/50">
          <RefreshCw className={`h-3 w-3 ${busy ? 'animate-spin' : ''}`} />
          auto-refresh {POLL_MS / 1000}s · {agentNames.length} agentes con métricas
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* Gráfica: XP acumulado por agente */}
      <div className="rounded-xl border border-white/10 bg-white/5 backdrop-blur-sm p-4">
        <h3 className="mb-3 text-sm font-semibold text-white/90">
          XP acumulado por agente — tiempo real
        </h3>
        {xpSeries.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-white/40 text-sm">
            Esperando primeras métricas del trainer…
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={xpSeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
              <XAxis dataKey="time" stroke="rgba(255,255,255,0.5)" fontSize={11} />
              <YAxis stroke="rgba(255,255,255,0.5)" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'rgba(15,23,42,0.95)',
                  border: '1px solid rgba(255,255,255,0.15)',
                  borderRadius: 8,
                }}
              />
              <Legend />
              {agentNames.slice(0, 6).map((name, i) => (
                <Line
                  key={name}
                  type="monotone"
                  dataKey={name}
                  stroke={COLORS[i % COLORS.length]}
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Gráfica: XP ganado por participación */}
      <div className="rounded-xl border border-white/10 bg-white/5 backdrop-blur-sm p-4">
        <h3 className="mb-3 text-sm font-semibold text-white/90">
          XP ganado por participación (últimas 30)
        </h3>
        {gainedSeries.length === 0 ? (
          <div className="flex h-48 items-center justify-center text-white/40 text-sm">
            Sin datos todavía.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={gainedSeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
              <XAxis dataKey="time" stroke="rgba(255,255,255,0.5)" fontSize={10} interval="preserveStartEnd" />
              <YAxis stroke="rgba(255,255,255,0.5)" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'rgba(15,23,42,0.95)',
                  border: '1px solid rgba(255,255,255,0.15)',
                  borderRadius: 8,
                }}
              />
              <Bar dataKey="gained" name="XP ganado" fill="#a855f7" radius={[4, 4, 0, 0]} />
              <Bar dataKey="success" name="Éxito" fill="#22c55e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
