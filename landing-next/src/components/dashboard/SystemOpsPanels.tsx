'use client';

/**
 * Paneles del Control Center (/admin/internal/system) — Fase 2.
 *
 * Eventos: tail del event stream del agent-observer (JSONL por día).
 * Logs:    tail de los .log del repo.
 * Battery: inventario de los .jsonl de .agents/training (size/mtime, counts opcionales).
 *
 * Todos consumen /api/v1/system/* que es admin-only server-side.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import { resolveApiWsBaseUrl } from '@/lib/wsUrl';
import { Activity, Database, FileText, RefreshCw, Wifi, WifiOff } from 'lucide-react';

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

/** Suscripción WS liviana a un topic admin (system.events / system.logs). */
function useAdminTopic<T>(topic: string, enabled: boolean, onMessage: (msg: T) => void) {
  const session = useAuthStore((s) => s.session);
  const cbRef = useRef(onMessage);
  cbRef.current = onMessage;

  useEffect(() => {
    if (!enabled) return;
    const token = session?.access_token;
    if (!token) return;
    const ws = new WebSocket(`${resolveApiWsBaseUrl()}/system/topic`);
    ws.onopen = () => ws.send(JSON.stringify({ token }));
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === 'auth_ok') {
          ws.send(JSON.stringify({ type: 'subscribe', data: { topic } }));
        } else if (msg.topic === topic) {
          cbRef.current(msg as T);
        }
      } catch {
        /* noop */
      }
    };
    return () => ws.close();
  }, [topic, enabled, session?.access_token]);
}

const card = 'bg-slate-900/60 border border-slate-800 rounded-2xl p-6';
const btn =
  'text-xs px-2.5 py-1 rounded bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700 flex items-center gap-1';

function fmtBytes(n: number): string {
  if (n > 1 << 20) return `${(n / (1 << 20)).toFixed(1)} MB`;
  if (n > 1 << 10) return `${(n / (1 << 10)).toFixed(1)} KB`;
  return `${n} B`;
}

interface EventStreamMeta {
  file_exists?: boolean;
  file_mtime?: string | null;
  age_seconds?: number | null;
  stale?: boolean | null;
}

// ── Eventos ────────────────────────────────────────────────────────────
export function SystemEventsPanel() {
  const api = useSystemApi();
  const session = useAuthStore((s) => s.session);
  const [events, setEvents] = useState<Record<string, unknown>[]>([]);
  const [streamMeta, setStreamMeta] = useState<EventStreamMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  // 'ws' = push real por systemEventBus · 'poll' = fallback REST 5s · null = off
  const [transport, setTransport] = useState<'ws' | 'poll' | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api('/api/v1/system/events?tail=150');
      setEvents(Array.isArray(data.events) ? data.events : []);
      setStreamMeta({
        file_exists: data.file_exists,
        file_mtime: data.file_mtime ?? null,
        age_seconds: data.age_seconds ?? null,
        stale: data.stale ?? null,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setLoading(false);
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  // Live por WS: handshake JWT → subscribe 'system.events' (admin-only
  // server-side). Si el WS no levanta o es rechazado → fallback a polling.
  useEffect(() => {
    if (!live) {
      wsRef.current?.close();
      wsRef.current = null;
      setTransport(null);
      return;
    }
    const token = session?.access_token;
    if (!token) {
      setTransport('poll');
      return;
    }
    let disposed = false;
    let subscribed = false;
    const ws = new WebSocket(`${resolveApiWsBaseUrl()}/system/events`);
    wsRef.current = ws;

    const fallbackToPoll = () => {
      if (!disposed) setTransport('poll');
    };

    ws.onopen = () => ws.send(JSON.stringify({ token }));
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === 'auth_ok') {
          ws.send(JSON.stringify({ type: 'subscribe', data: { topic: 'system.events' } }));
        } else if (msg.type === 'subscribed') {
          subscribed = true;
          setTransport('ws');
        } else if (msg.type === 'system_event' && msg.event) {
          subscribed = true;
          setTransport('ws');
          setEvents((prev) => [msg.event as Record<string, unknown>, ...prev].slice(0, 300));
        } else if (msg.type === 'subscribe_error' || msg.type === 'auth_error') {
          ws.close();
        }
      } catch {
        /* mensaje no-JSON — ignorar */
      }
    };
    ws.onerror = () => ws.close();
    ws.onclose = () => {
      if (!disposed && wsRef.current === ws) {
        wsRef.current = null;
        fallbackToPoll();
      }
    };
    // Si en 4s no hubo subscribe exitoso → polling. `subscribed` es un ref
    // local del efecto: leer `transport` acá sería stale closure.
    const guard = setTimeout(() => {
      if (!disposed && !subscribed) fallbackToPoll();
    }, 4000);

    return () => {
      disposed = true;
      clearTimeout(guard);
      ws.close();
      if (wsRef.current === ws) wsRef.current = null;
    };
  }, [live, session?.access_token]);

  // Fallback polling cuando el transporte WS no está disponible.
  useEffect(() => {
    if (!live || transport !== 'poll') return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [live, transport, load]);

  return (
    <div className={card}>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xl font-semibold text-white flex items-center gap-2">
          <Activity className="w-5 h-5 text-sky-400" />
          Event stream del observer
        </h2>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setLive((v) => !v)}
            className={`${btn} ${live ? 'text-emerald-300 border-emerald-600' : ''}`}
            title="Push en vivo por WebSocket (fallback: polling 5s)"
          >
            {transport === 'ws' ? (
              <Wifi className="w-3 h-3 text-emerald-400" />
            ) : (
              <WifiOff className={`w-3 h-3 ${live ? 'text-amber-400' : 'text-slate-500'}`} />
            )}
            {live ? (transport === 'ws' ? 'En vivo · WS' : 'En vivo · poll') : 'Pausado'}
          </button>
          <button onClick={load} className={btn}>
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            Refrescar
          </button>
        </div>
      </div>
      {error && <p className="text-sm text-red-400 mb-3">{error}</p>}
      {/* Frescura del stream: distingue "observer caído" de "sin eventos" */}
      {streamMeta && streamMeta.file_exists === false && (
        <p className="text-xs text-amber-400/90 mb-3">
          ⚠️ No existe events-&lt;hoy&gt;.jsonl — el observer no escribió hoy (puede estar inactivo
          o caído). "Sin eventos" acá no significa necesariamente que no pasó nada.
        </p>
      )}
      {streamMeta && streamMeta.file_exists === true && streamMeta.stale === true && (
        <p className="text-xs text-amber-400/90 mb-3">
          ⚠️ Último evento hace{' '}
          {streamMeta.age_seconds != null
            ? streamMeta.age_seconds >= 3600
              ? `${Math.round(streamMeta.age_seconds / 3600)}h`
              : `${Math.round(streamMeta.age_seconds / 60)}min`
            : 'más de 10min'}{' '}
          — el observer puede estar detenido; los eventos en vivo (WS/poll) seguirían llegando solo
          si el proceso de hooks sigue vivo.
        </p>
      )}
      {streamMeta && streamMeta.file_exists === true && streamMeta.stale === false && (
        <p className="text-[11px] text-slate-500 mb-3">
          Stream fresco · último write{' '}
          {streamMeta.age_seconds != null && streamMeta.age_seconds < 90
            ? `hace ${streamMeta.age_seconds}s`
            : streamMeta.file_mtime
              ? new Date(streamMeta.file_mtime).toLocaleTimeString()
              : ''}
        </p>
      )}
      <div className="max-h-[32rem] overflow-auto rounded-lg bg-slate-950 border border-slate-800">
        {events.length === 0 && !loading && (
          <p className="p-4 text-sm text-slate-500">
            Sin eventos para hoy.
            {streamMeta?.stale === true || streamMeta?.file_exists === false
              ? ' Ojo: el observer puede estar caído — ver aviso arriba.'
              : ''}
          </p>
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
              <span className="text-slate-400 truncate">{JSON.stringify(ev).slice(0, 300)}</span>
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
  const session = useAuthStore((s) => s.session);
  const [logs, setLogs] = useState<{ name: string; size_bytes: number; mtime: string }[]>([]);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [selected, setSelected] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [liveLines, setLiveLines] = useState<string[]>([]);
  const [wsLive, setWsLive] = useState(false);

  useEffect(() => {
    api('/api/v1/system/logs/list')
      .then((d) => {
        const list = Array.isArray(d.logs) ? d.logs : [];
        setLogs(list);
        setLogsError(list.length ? null : 'sin logs disponibles');
        if (list.length && !selected) setSelected(list[0].name);
      })
      .catch((e) => {
        setLogs([]);
        setLogsError(e instanceof Error ? e.message : 'error al listar logs');
      });
  }, [api]);

  // Push live del log activo (systemEventBus → topic system.logs).
  // Solo sigue el .log más reciente — al cambiar de log se limpia el tail.
  useAdminTopic<{ log?: string; line?: string }>(
    'system.logs',
    true,
    useCallback(
      (msg) => {
        setWsLive(true);
        if (msg.log === selected && typeof msg.line === 'string') {
          setLiveLines((prev) => [...prev, msg.line!].slice(-300));
        }
      },
      [selected]
    )
  );

  const loadLog = useCallback(
    async (name: string) => {
      if (!name) return;
      setLoading(true);
      try {
        const d = await api(`/api/v1/system/logs?name=${encodeURIComponent(name)}&tail=300`);
        setContent(typeof d.content === 'string' ? d.content : '');
        setLiveLines([]); // el tail REST ya incluye lo streameado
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
          {wsLive && (
            <span className="flex items-center gap-1 text-[10px] font-normal text-emerald-400">
              <Wifi className="w-3 h-3" /> en vivo
            </span>
          )}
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
      {logsError && <p className="text-sm text-amber-400 mb-3">{logsError}</p>}
      <pre className="max-h-[32rem] overflow-auto rounded-lg bg-slate-950 border border-slate-800 p-3 text-[11px] text-slate-300 whitespace-pre-wrap">
        {(content || 'Seleccioná un log.') + (liveLines.length ? '\n' + liveLines.join('\n') : '')}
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
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const d = await api(`/api/v1/system/battery${withCounts ? '?count=1' : ''}`);
      setData(d);
    } catch (e) {
      setData(null);
      setError(e instanceof Error ? e.message : 'error al leer la battery');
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
      {error && <p className="text-sm text-red-400 mb-3">{error}</p>}
      {data && (
        <p className="text-sm text-slate-400 mb-3">
          {data.total_files} archivos · {fmtBytes(data.total_bytes)}
          {data.total_records !== undefined &&
            ` · ${data.total_records.toLocaleString('es-AR')} records`}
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
            <span className="text-slate-600 shrink-0">
              {f.mtime.slice(0, 16).replace('T', ' ')}
            </span>
          </div>
        ))}
        {data && data.files.length === 0 && (
          <p className="p-4 text-sm text-slate-500">Battery vacía o no accesible.</p>
        )}
      </div>
    </div>
  );
}
