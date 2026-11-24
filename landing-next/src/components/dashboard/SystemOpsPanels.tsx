'use client';

/**
 * Paneles del Control Center (/dashboard/system) — Fase 2.
 *
 * Eventos: tail del event stream del agent-observer (JSONL por día).
 * Logs:    tail de los .log del repo.
 * Battery: inventario de los .jsonl de .agents/training (size/mtime, counts opcionales).
 *
 * Todos consumen /api/v1/system/* que es admin-only server-side.
 */

import { useCallback, useEffect, useState } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import { Activity, Database, FileText, RefreshCw } from 'lucide-react';

function useSystemApi() {
  const session = useAuthStore((s) => s.session);
  return useCallback(
    async (path: string) => {
      const res = await fetch(path, {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
    [session?.access_token]
  );
}

const card = 'bg-slate-900/60 border border-slate-800 rounded-2xl p-6';
const btn =
  'text-xs px-2.5 py-1 rounded bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700 flex items-center gap-1';

function fmtBytes(n: number): string {
  if (n > 1 << 20) return `${(n / (1 << 20)).toFixed(1)} MB`;
  if (n > 1 << 10) return `${(n / (1 << 10)).toFixed(1)} KB`;
  return `${n} B`;
}

// ── Eventos ────────────────────────────────────────────────────────────
export function SystemEventsPanel() {
  const api = useSystemApi();
  const [events, setEvents] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api('/api/v1/system/events?tail=150');
      setEvents(Array.isArray(data.events) ? data.events : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setLoading(false);
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className={card}>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-semibold text-white flex items-center gap-2">
          <Activity className="w-5 h-5 text-sky-400" />
          Event stream del observer
        </h2>
        <button onClick={load} className={btn}>
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          Refrescar
        </button>
      </div>
      {error && <p className="text-sm text-red-400 mb-3">{error}</p>}
      <div className="max-h-[32rem] overflow-auto rounded-lg bg-slate-950 border border-slate-800">
        {events.length === 0 && !loading && (
          <p className="p-4 text-sm text-slate-500">Sin eventos para hoy.</p>
        )}
        {events.map((ev, i) => {
          const e = ev as { ts?: string; type?: string; event?: string; session_id?: string };
          return (
            <div
              key={i}
              className="px-3 py-1.5 border-b border-slate-800/60 text-[11px] font-mono flex gap-3"
            >
              <span className="text-slate-500 shrink-0">{e.ts ?? ''}</span>
              <span className="text-emerald-400 shrink-0">{e.type ?? e.event ?? '?'}</span>
              <span className="text-slate-400 truncate">
                {JSON.stringify(ev).slice(0, 300)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Logs ───────────────────────────────────────────────────────────────
export function SystemLogsPanel() {
  const api = useSystemApi();
  const [logs, setLogs] = useState<{ name: string; size_bytes: number; mtime: string }[]>([]);
  const [selected, setSelected] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api('/api/v1/system/logs/list')
      .then((d) => {
        const list = Array.isArray(d.logs) ? d.logs : [];
        setLogs(list);
        if (list.length && !selected) setSelected(list[0].name);
      })
      .catch(() => setLogs([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);

  const loadLog = useCallback(
    async (name: string) => {
      if (!name) return;
      setLoading(true);
      try {
        const d = await api(`/api/v1/system/logs?name=${encodeURIComponent(name)}&tail=300`);
        setContent(typeof d.content === 'string' ? d.content : '');
      } catch {
        setContent('error al leer el log');
      }
      setLoading(false);
    },
    [api]
  );

  useEffect(() => {
    if (selected) loadLog(selected);
  }, [selected, loadLog]);

  return (
    <div className={card}>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h2 className="text-xl font-semibold text-white flex items-center gap-2">
          <FileText className="w-5 h-5 text-amber-400" />
          Logs del sistema
        </h2>
        <div className="flex items-center gap-2">
          <select
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-200"
          >
            {logs.map((l) => (
              <option key={l.name} value={l.name}>
                {l.name} ({fmtBytes(l.size_bytes)})
              </option>
            ))}
          </select>
          <button onClick={() => loadLog(selected)} className={btn}>
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>
      <pre className="max-h-[32rem] overflow-auto rounded-lg bg-slate-950 border border-slate-800 p-3 text-[11px] text-slate-300 whitespace-pre-wrap">
        {content || 'Seleccioná un log.'}
      </pre>
    </div>
  );
}

// ── Battery ────────────────────────────────────────────────────────────
export function SystemBatteryPanel() {
  const api = useSystemApi();
  const [data, setData] = useState<{
    files: { path: string; size_bytes: number; mtime: string; records?: number }[];
    total_files: number;
    total_bytes: number;
    total_records?: number;
  } | null>(null);
  const [withCounts, setWithCounts] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await api(`/api/v1/system/battery${withCounts ? '?count=1' : ''}`);
      setData(d);
    } catch {
      setData(null);
    }
    setLoading(false);
  }, [api, withCounts]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className={card}>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h2 className="text-xl font-semibold text-white flex items-center gap-2">
          <Database className="w-5 h-5 text-violet-400" />
          Battery de entrenamiento
        </h2>
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-400 flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={withCounts}
              onChange={(e) => setWithCounts(e.target.checked)}
              className="accent-emerald-500"
            />
            Contar records
          </label>
          <button onClick={load} className={btn}>
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>
      {data && (
        <p className="text-sm text-slate-400 mb-3">
          {data.total_files} archivos · {fmtBytes(data.total_bytes)}
          {data.total_records !== undefined && ` · ${data.total_records.toLocaleString('es-AR')} records`}
        </p>
      )}
      <div className="max-h-[28rem] overflow-auto rounded-lg bg-slate-950 border border-slate-800">
        {(data?.files ?? []).map((f) => (
          <div
            key={f.path}
            className="px-3 py-1.5 border-b border-slate-800/60 text-[11px] font-mono flex gap-3"
          >
            <span className="text-slate-300 truncate flex-1">{f.path}</span>
            <span className="text-slate-500 shrink-0">{fmtBytes(f.size_bytes)}</span>
            {f.records !== undefined && (
              <span className="text-emerald-400 shrink-0">{f.records.toLocaleString('es-AR')}</span>
            )}
            <span className="text-slate-600 shrink-0">{f.mtime.slice(0, 16).replace('T', ' ')}</span>
          </div>
        ))}
        {data && data.files.length === 0 && (
          <p className="p-4 text-sm text-slate-500">Battery vacía o no accesible.</p>
        )}
      </div>
    </div>
  );
}
