'use client';

import { useCallback, useEffect, useState } from 'react';

interface HubNotification {
  id: string;
  kind: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  route?: string;
  source_at?: string;
}

interface HubSuggestion {
  id: string;
  text: string;
  prompt?: string;
  route?: string;
  action?: 'consult' | 'mission' | 'navigate' | 'diagnose' | 'evidence';
  source?: string;
  requires_approval?: boolean;
  success_criterion?: string;
}

interface HubInsights {
  generated_at: string;
  notifications: HubNotification[];
  suggestions: HubSuggestion[];
  sources: Record<
    string,
    { at?: string; age_hours: number | null; stale: boolean; missing?: boolean }
  >;
}

interface HubStats {
  feedback: {
    total: number;
    up: number;
    down: number;
    ratio: number | null;
    by_source: Record<string, { up: number; down: number }>;
    recent: {
      ts: string;
      rating: string;
      source?: string;
      message_excerpt?: string;
      comment?: string;
    }[];
  };
  filters?: {
    source: string | null;
    rating: string | null;
    from: string | null;
    to: string | null;
  };
}

interface QueueItem {
  id: string;
  status: 'proposed' | 'approved' | 'rejected' | 'done';
  classification: string;
  source?: string;
  message_excerpt?: string;
  comment?: string;
  occurrences: number;
  last_seen: string;
  proposed_action: string;
  success_criterion: string;
}

interface ImprovementQueue {
  total: number;
  open: number;
  items: QueueItem[];
}

const SEV_STYLE: Record<string, string> = {
  critical: 'border-red-500/60 bg-red-500/10 text-red-300',
  warning: 'border-amber-500/60 bg-amber-500/10 text-amber-300',
  info: 'border-blue-500/60 bg-blue-500/10 text-blue-300',
};

const ACTION_LABEL: Record<string, string> = {
  consult: 'consultar',
  mission: 'misión',
  navigate: 'abrir',
  diagnose: 'diagnóstico',
  evidence: 'evidencia',
};

const ACTION_ICON: Record<string, string> = {
  consult: '💬',
  mission: '🚀',
  navigate: '🔗',
  diagnose: '🩺',
  evidence: '🔍',
};

const QUEUE_STATUS_STYLE: Record<string, string> = {
  proposed: 'border-amber-500/50 text-amber-300',
  approved: 'border-emerald-500/50 text-emerald-300',
  rejected: 'border-slate-500/40 text-slate-400',
  done: 'border-blue-500/40 text-blue-300',
};

export function ChatHubPanel() {
  const [insights, setInsights] = useState<HubInsights | null>(null);
  const [stats, setStats] = useState<HubStats | null>(null);
  const [queue, setQueue] = useState<ImprovementQueue | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fSource, setFSource] = useState('');
  const [fRating, setFRating] = useState('');
  const [fFrom, setFFrom] = useState('');
  const [fTo, setFTo] = useState('');

  const load = useCallback(async () => {
    try {
      const [i, s] = await Promise.all([
        fetch('/api/v1/chat-hub/insights', { cache: 'no-store' }).then((r) => {
          if (!r.ok) throw new Error(`insights HTTP ${r.status}`);
          return r.json();
        }),
        fetch('/api/v1/chat-hub/stats', { cache: 'no-store' }).then((r) => {
          if (!r.ok) throw new Error(`stats HTTP ${r.status}`);
          return r.json();
        }),
      ]);
      setInsights(i);
      setStats(s);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error cargando chat-hub');
    }
    // La cola es admin-only: si da 403 simplemente no se muestra.
    fetch('/api/v1/chat-hub/improvement-queue', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((q) => setQueue(q))
      .catch(() => setQueue(null));
  }, []);

  const loadStatsFiltered = useCallback(async () => {
    const params = new URLSearchParams();
    if (fSource) params.set('source', fSource);
    if (fRating) params.set('rating', fRating);
    if (fFrom) params.set('from', new Date(fFrom).toISOString());
    if (fTo) params.set('to', new Date(fTo).toISOString());
    const qs = params.toString();
    try {
      const s = await fetch(`/api/v1/chat-hub/stats${qs ? `?${qs}` : ''}`, {
        cache: 'no-store',
      }).then((r) => {
        if (!r.ok) throw new Error(`stats HTTP ${r.status}`);
        return r.json();
      });
      setStats(s);
    } catch {
      /* mantener stats anteriores */
    }
  }, [fSource, fRating, fFrom, fTo]);

  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);

  const setQueueStatus = async (id: string, status: string) => {
    await fetch(`/api/v1/chat-hub/improvement-queue/${id}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }).catch(() => {});
    load();
  };

  const fb = stats?.feedback;
  const sourceKeys = fb ? Object.keys(fb.by_source).sort() : [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Chat Hub</h1>
          <p className="text-sm text-slate-400">
            Centro de notificaciones y feedback del chat híbrido — lo que el chat te avisa antes de
            que lo notes.
          </p>
        </div>
        <a
          href="/chat-hybrid"
          className="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-500"
        >
          Abrir chat →
        </a>
      </div>

      {error && (
        <div className="mb-4 rounded-md border border-red-500/50 bg-red-500/10 px-4 py-2 text-sm text-red-300">
          {error} — ¿está levantado Express (:3102) con el mount /api/v1/chat-hub?
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Notificaciones */}
        <section className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-400">
            Notificaciones ({insights?.notifications.length ?? '…'})
          </h2>
          <div className="space-y-2">
            {(insights?.notifications || []).map((n) => (
              <div key={n.id} className={`rounded-md border px-3 py-2 ${SEV_STYLE[n.severity]}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">{n.title}</span>
                  <span className="rounded bg-black/30 px-1.5 py-0.5 text-[10px] uppercase">
                    {n.kind}
                  </span>
                </div>
                <p className="mt-1 text-xs opacity-80">{n.detail}</p>
                {n.route && (
                  <a href={n.route} className="mt-1 inline-block text-xs underline opacity-70">
                    {n.route}
                  </a>
                )}
              </div>
            ))}
            {insights && insights.notifications.length === 0 && (
              <p className="text-sm text-slate-500">Sin notificaciones — todos los gates verdes.</p>
            )}
          </div>

          {insights?.sources && (
            <div className="mt-4 border-t border-white/10 pt-3">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Frescura de fuentes
              </h3>
              <div className="grid grid-cols-2 gap-1 text-xs">
                {Object.entries(insights.sources).map(([k, v]) => (
                  <div key={k} className="flex justify-between text-slate-400">
                    <span>{k}</span>
                    <span
                      className={
                        v.missing ? 'text-red-400' : v.stale ? 'text-amber-400' : 'text-emerald-400'
                      }
                      title={v.at || 'sin timestamp'}
                    >
                      {v.missing
                        ? 'missing'
                        : v.age_hours === null
                          ? 'sin fecha'
                          : `${v.age_hours}h`}
                      {v.stale && !v.missing ? ' · stale' : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Feedback stats */}
        <section className="rounded-lg border border-white/10 bg-white/[0.03] p-4">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-400">
            Stats de respuestas
          </h2>

          {/* Filtros */}
          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
            <select
              value={fSource}
              onChange={(e) => setFSource(e.target.value)}
              className="rounded border border-white/15 bg-black/40 px-2 py-1 text-slate-300"
            >
              <option value="">todas las fuentes</option>
              {sourceKeys.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select
              value={fRating}
              onChange={(e) => setFRating(e.target.value)}
              className="rounded border border-white/15 bg-black/40 px-2 py-1 text-slate-300"
            >
              <option value="">todo rating</option>
              <option value="up">👍 up</option>
              <option value="down">👎 down</option>
            </select>
            <input
              type="datetime-local"
              value={fFrom}
              onChange={(e) => setFFrom(e.target.value)}
              className="rounded border border-white/15 bg-black/40 px-2 py-1 text-slate-300"
              title="desde"
            />
            <input
              type="datetime-local"
              value={fTo}
              onChange={(e) => setFTo(e.target.value)}
              className="rounded border border-white/15 bg-black/40 px-2 py-1 text-slate-300"
              title="hasta"
            />
            <button
              onClick={loadStatsFiltered}
              className="rounded border border-white/15 bg-white/5 px-2 py-1 text-slate-300 hover:bg-white/10"
            >
              Filtrar
            </button>
            {(fSource || fRating || fFrom || fTo) && (
              <button
                onClick={() => {
                  setFSource('');
                  setFRating('');
                  setFFrom('');
                  setFTo('');
                  load();
                }}
                className="text-slate-500 underline"
              >
                limpiar
              </button>
            )}
          </div>

          {fb ? (
            <>
              <div className="mb-4 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-md bg-white/5 p-3">
                  <div className="text-2xl font-bold text-white">{fb.total}</div>
                  <div className="text-xs text-slate-500">votos</div>
                </div>
                <div className="rounded-md bg-emerald-500/10 p-3">
                  <div className="text-2xl font-bold text-emerald-400">{fb.up}</div>
                  <div className="text-xs text-slate-500">👍</div>
                </div>
                <div className="rounded-md bg-red-500/10 p-3">
                  <div className="text-2xl font-bold text-red-400">{fb.down}</div>
                  <div className="text-xs text-slate-500">👎</div>
                </div>
              </div>
              {fb.ratio !== null && (
                <p className="mb-3 text-xs text-slate-400">
                  Ratio positivo: <span className="text-emerald-400">{fb.ratio}%</span>
                </p>
              )}
              {Object.keys(fb.by_source).length > 0 && (
                <div className="mb-4">
                  <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Por fuente
                  </h3>
                  {Object.entries(fb.by_source)
                    .sort((a, b) => b[1].up + b[1].down - (a[1].up + a[1].down))
                    .slice(0, 8)
                    .map(([src, v]) => (
                      <div key={src} className="flex justify-between text-xs text-slate-400">
                        <span className="font-mono">{src}</span>
                        <span>
                          <span className="text-emerald-400">{v.up}</span> /{' '}
                          <span className="text-red-400">{v.down}</span>
                        </span>
                      </div>
                    ))}
                </div>
              )}
              {fb.recent.length > 0 && (
                <div>
                  <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Votos recientes
                  </h3>
                  {fb.recent.slice(0, 8).map((r, i) => (
                    <div key={i} className="flex items-start gap-2 py-1 text-xs">
                      <span>{r.rating === 'up' ? '👍' : '👎'}</span>
                      <div className="min-w-0">
                        <div className="truncate text-slate-300">
                          {r.message_excerpt || '(sin extracto)'}
                        </div>
                        <div className="text-slate-600">
                          {r.source || '?'} · {new Date(r.ts).toLocaleString('es-UY')}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {fb.total === 0 && (
                <p className="text-sm text-slate-500">
                  Todavía no hay votos persistidos. Los manitos del chat-hybrid escriben acá
                  (requieren sesión).
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-500">Cargando…</p>
          )}
        </section>
      </div>

      {/* Cola de mejora (feedback negativo → propuesta → aprobación humana) */}
      {queue && queue.items.length > 0 && (
        <section className="mt-6 rounded-lg border border-white/10 bg-white/[0.03] p-4">
          <h2 className="mb-1 text-sm font-semibold uppercase tracking-wider text-slate-400">
            Cola de mejora ({queue.open} abiertas / {queue.total} total)
          </h2>
          <p className="mb-3 text-xs text-slate-500">
            Feedback negativo deduplicado y clasificado. Nada se ejecuta solo: aprobar habilita la
            misión, el swarm la corre.
          </p>
          <div className="space-y-2">
            {queue.items
              .slice()
              .sort((a, b) => b.last_seen.localeCompare(a.last_seen))
              .slice(0, 8)
              .map((item) => (
                <div
                  key={item.id}
                  className={`rounded-md border px-3 py-2 ${QUEUE_STATUS_STYLE[item.status] || 'border-white/15'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm text-slate-200">
                      [{item.classification}]{' '}
                      {item.message_excerpt || item.comment || '(sin texto)'}
                    </span>
                    <span className="rounded bg-black/30 px-1.5 py-0.5 text-[10px] uppercase">
                      {item.status} · {item.occurrences}×
                    </span>
                  </div>
                  <p className="mt-1 text-xs opacity-70">{item.proposed_action}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Éxito: {item.success_criterion}
                  </p>
                  {item.status === 'proposed' && (
                    <div className="mt-2 flex gap-2">
                      <button
                        onClick={() => setQueueStatus(item.id, 'approved')}
                        className="rounded bg-emerald-600/80 px-2 py-1 text-[11px] text-white hover:bg-emerald-500"
                      >
                        Aprobar
                      </button>
                      <button
                        onClick={() => setQueueStatus(item.id, 'rejected')}
                        className="rounded bg-white/10 px-2 py-1 text-[11px] text-slate-300 hover:bg-white/20"
                      >
                        Rechazar
                      </button>
                    </div>
                  )}
                  {item.status === 'approved' && (
                    <button
                      onClick={() => setQueueStatus(item.id, 'done')}
                      className="mt-2 rounded bg-blue-600/70 px-2 py-1 text-[11px] text-white hover:bg-blue-500"
                    >
                      Marcar done
                    </button>
                  )}
                </div>
              ))}
          </div>
        </section>
      )}

      {/* Sugerencias */}
      {insights && insights.suggestions.length > 0 && (
        <section className="mt-6 rounded-lg border border-white/10 bg-white/[0.03] p-4">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-400">
            Pensamientos proactivos
          </h2>
          <div className="flex flex-wrap gap-2">
            {insights.suggestions.map((s) => {
              const action = s.action || 'consult';
              const href = s.prompt
                ? `/chat-hybrid?prompt=${encodeURIComponent(s.prompt)}`
                : s.route || '/chat-hybrid';
              const tooltip = [
                s.source ? `Fuente: ${s.source}` : null,
                s.requires_approval ? 'Requiere aprobación humana' : null,
                s.success_criterion ? `Éxito: ${s.success_criterion}` : null,
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <a
                  key={s.id}
                  href={href}
                  title={tooltip || undefined}
                  className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/10"
                >
                  {ACTION_ICON[action] || '💡'} {s.text}
                  <span className="ml-1.5 rounded bg-black/30 px-1 text-[9px] uppercase text-slate-500">
                    {ACTION_LABEL[action] || action}
                    {s.requires_approval ? ' 🔒' : ''}
                  </span>
                </a>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-slate-600">
            Cada sugerencia declara su acción, fuente y criterio de éxito (hover para detalle). Las
            marcadas 🔒 mutan estado y requieren aprobación humana.
          </p>
        </section>
      )}
    </div>
  );
}
