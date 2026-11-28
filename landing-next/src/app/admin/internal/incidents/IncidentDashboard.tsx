'use client';

import { useState, useEffect, useCallback } from 'react';
import { authenticatedFetch } from '@/lib/api';
import {
  AlertTriangle,
  CheckCircle,
  GitCommit,
  Activity,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Server,
  Radio,
  Send,
  RefreshCw,
} from 'lucide-react';

type ServiceState = 'active' | 'asleep' | 'standby' | 'waking' | 'down' | string;

interface ServiceNode {
  service: string;
  port: number;
  role: string;
  state: ServiceState;
  healthy: boolean;
  latency_ms: number | null;
  note: string | null;
}

interface TimelineEvent {
  time: string;
  author: string;
  note: string;
}

interface Incident {
  id: string;
  title: string;
  severity: 'SEV-1' | 'SEV-2' | 'SEV-3';
  status: string;
  owner: string;
  startedAt: string;
  timeline: TimelineEvent[];
}

interface IncidentCommandData {
  generated_at: string;
  snapshot_at: string | null;
  snapshot_error: string | null;
  summary: {
    services_total: number;
    services_up: number;
    services_down: number;
    incidents_open: number;
    events_scanned: number;
    redis_connected: boolean;
  };
  services: ServiceNode[];
  incidents: Incident[];
}

const POLL_MS = 15_000;
const ENDPOINT = '/api/v1/monitoring/incident-command';

function severityBadge(sev: Incident['severity']): string {
  switch (sev) {
    case 'SEV-1':
      return 'bg-red-500/20 text-red-400 border-red-500/50';
    case 'SEV-2':
      return 'bg-orange-500/20 text-orange-400 border-orange-500/50';
    default:
      return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/50';
  }
}

function stateBadge(state: ServiceState): { label: string; cls: string } {
  switch (state) {
    case 'active':
      return { label: 'activo', cls: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30' };
    case 'asleep':
      return { label: 'dormido', cls: 'bg-slate-500/10 text-slate-400 border-slate-500/30' };
    case 'standby':
      return { label: 'standby', cls: 'bg-sky-500/10 text-sky-300 border-sky-500/30' };
    case 'waking':
      return { label: 'despertando', cls: 'bg-amber-500/10 text-amber-300 border-amber-500/30' };
    case 'down':
      return { label: 'caído', cls: 'bg-red-500/10 text-red-300 border-red-500/30' };
    default:
      return { label: state, cls: 'bg-slate-500/10 text-slate-400 border-slate-500/30' };
  }
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString();
}

export default function IncidentDashboard() {
  const [data, setData] = useState<IncidentCommandData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedIncident, setExpandedIncident] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [posting, setPosting] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<Date | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await authenticatedFetch(ENDPOINT);
      if (!res.ok) {
        setError(`HTTP ${res.status}`);
        return;
      }
      setData(await res.json());
      setError(null);
      setLastSync(new Date());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error de red');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const interval = setInterval(load, POLL_MS);
    return () => clearInterval(interval);
  }, [load]);

  const handlePostUpdate = async (incident: Incident) => {
    // El subject es la parte después de "svc:"/"evt:"/"rec:" — el backend
    // matchea updates por incident_subject contra nombres de sidecar/servicio.
    const subject = incident.id.replace(/^(svc|evt|rec):/, '');
    const note = (drafts[incident.id] ?? '').trim();
    if (!note || posting) return;
    setPosting(incident.id);
    try {
      const res = await authenticatedFetch(`${ENDPOINT}/update`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ incident_subject: subject, note }),
      });
      if (res.ok) {
        setDrafts((d) => ({ ...d, [incident.id]: '' }));
        await load();
      } else {
        setError(`No se pudo publicar el update (HTTP ${res.status})`);
      }
    } finally {
      setPosting(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-[#0B0F19] flex items-center justify-center">
        <RefreshCw className="w-8 h-8 animate-spin text-emerald-400" />
      </div>
    );
  }

  const summary = data?.summary;
  const incidents = data?.incidents ?? [];
  const services = data?.services ?? [];

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 p-6 font-sans">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-center justify-between border-b border-slate-800 pb-4 mb-6 gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Activity className="text-emerald-400 w-6 h-6" />
            Incident Command
          </h1>
          <p className="text-slate-400 text-sm">
            Estado real del stack: servicios del Compass + event stream de salud
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400 bg-slate-900 px-3 py-2 rounded-lg border border-slate-800">
          <Radio className="w-3.5 h-3.5 text-emerald-400" />
          <span>
            Polling cada {POLL_MS / 1000}s
            {lastSync ? ` · Última sync: ${lastSync.toLocaleTimeString()}` : ''}
            {summary && !summary.redis_connected ? ' · Redis desconectado' : ''}
          </span>
        </div>
      </header>

      {error && (
        <div className="mb-6 flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          <AlertTriangle className="w-4 h-4" />
          {error} — reintentando en el próximo ciclo
        </div>
      )}
      {data?.snapshot_error && (
        <div className="mb-6 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
          <AlertTriangle className="w-4 h-4" />
          Compass snapshot con error: {data.snapshot_error}
        </div>
      )}

      {/* Top KPI Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-xl">
          <div className="text-slate-400 text-sm font-medium mb-1">Servicios activos</div>
          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-bold text-emerald-400">{summary?.services_up ?? '—'}</span>
            <span className="text-xs text-slate-400">de {summary?.services_total ?? '—'}</span>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-5 rounded-xl">
          <div className="text-slate-400 text-sm font-medium mb-1">Servicios caídos</div>
          <div className="flex items-baseline gap-3">
            <span
              className={`text-3xl font-bold ${(summary?.services_down ?? 0) > 0 ? 'text-red-400' : 'text-slate-100'}`}
            >
              {summary?.services_down ?? '—'}
            </span>
            <span className="text-xs text-slate-400">asleep/standby no cuentan</span>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-5 rounded-xl">
          <div className="text-slate-400 text-sm font-medium mb-1">Incidentes abiertos</div>
          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-bold text-slate-100">{summary?.incidents_open ?? '—'}</span>
            <span className="text-xs text-slate-400">
              {summary?.events_scanned ?? 0} eventos escaneados
            </span>
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Incidents & Timelines */}
        <div className="lg:col-span-2 space-y-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-red-400" />
            Incidentes
          </h2>

          {incidents.length === 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-slate-400 text-sm">
              Sin incidentes — todos los servicios activos y sin eventos unhealthy pendientes.
            </div>
          )}

          {incidents.map((inc) => {
            const isExpanded = expandedIncident === inc.id;
            const subject = inc.id.replace(/^(svc|evt|rec):/, '');
            return (
              <div key={inc.id} className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
                {/* Incident Summary Header */}
                <div
                  onClick={() => setExpandedIncident(isExpanded ? null : inc.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setExpandedIncident(isExpanded ? null : inc.id);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  className="p-5 cursor-pointer hover:bg-slate-800/50 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className={`text-xs font-bold px-2.5 py-0.5 rounded border ${severityBadge(inc.severity)}`}>
                        {inc.severity}
                      </span>
                      <span className="text-xs font-mono text-slate-400">{inc.id}</span>
                      <span
                        className={`text-xs px-2 py-0.5 rounded ${
                          inc.status === 'Resolved'
                            ? 'bg-emerald-500/10 text-emerald-300'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {inc.status}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-100">{inc.title}</h3>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 text-sm text-slate-400">
                    <div className="flex items-center gap-1.5">
                      <span>{inc.owner}</span>
                      <span className="text-xs">· {fmtTime(inc.startedAt)}</span>
                    </div>
                    {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                  </div>
                </div>

                {/* Expandable Timeline Section */}
                {isExpanded && (
                  <div className="border-t border-slate-800 bg-slate-950/50 p-5">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-4">
                      Timeline
                    </h4>

                    {/* Add Update Input — persiste en Redis via POST */}
                    <div className="flex gap-2 mb-6">
                      <input
                        type="text"
                        value={drafts[inc.id] ?? ''}
                        onChange={(e) => setDrafts((d) => ({ ...d, [inc.id]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handlePostUpdate(inc);
                        }}
                        placeholder={`Update para ${subject}...`}
                        className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
                      />
                      <button
                        onClick={() => handlePostUpdate(inc)}
                        disabled={posting === inc.id || !(drafts[inc.id] ?? '').trim()}
                        className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-lg transition flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {posting === inc.id ? '…' : 'Publicar'}
                      </button>
                    </div>

                    {/* Vertical Timeline */}
                    <div className="relative border-l-2 border-slate-800 ml-3 space-y-5">
                      {inc.timeline.length === 0 && (
                        <p className="pl-6 text-sm text-slate-500">Sin eventos registrados.</p>
                      )}
                      {[...inc.timeline].reverse().map((event, idx) => (
                        <div key={`${event.time}-${idx}`} className="relative pl-6">
                          <span className="absolute -left-[5px] top-1.5 w-2 h-2 rounded-full bg-emerald-500 border-2 border-slate-950" />
                          <div className="text-xs text-slate-500 font-mono mb-0.5">
                            {fmtTime(event.time)} · {event.author}
                          </div>
                          <p className="text-sm text-slate-300">{event.note}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Right Column: Services fleet */}
        <div className="space-y-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Server className="w-5 h-5 text-emerald-400" />
            Servicios del stack
          </h2>

          <div className="bg-slate-900 border border-slate-800 rounded-xl divide-y divide-slate-800">
            {services.map((s) => {
              const badge = stateBadge(s.state);
              return (
                <div key={s.service} className="p-4 flex items-start gap-3">
                  {s.state === 'down' ? (
                    <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  ) : s.state === 'active' ? (
                    <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <GitCommit className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-slate-100 truncate">{s.service}</span>
                      <span className="text-xs font-mono text-slate-500">:{s.port}</span>
                      <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {s.role}
                      {s.latency_ms != null ? ` · ${s.latency_ms}ms` : ''}
                      {s.note ? ` · ${s.note}` : ''}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
