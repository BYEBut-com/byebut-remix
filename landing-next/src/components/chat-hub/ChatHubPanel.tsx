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

interface HubInsights {
  generated_at: string;
  notifications: HubNotification[];
  suggestions: { id: string; text: string; prompt?: string; route?: string }[];
  sources: Record<string, { at?: string; age_hours: number | null; stale: boolean }>;
}

interface HubStats {
  feedback: {
    total: number;
    up: number;
    down: number;
    ratio: number | null;
    by_source: Record<string, { up: number; down: number }>;
    recent: { ts: string; rating: string; source?: string; message_excerpt?: string }[];
  };
}

const SEV_STYLE: Record<string, string> = {
  critical: 'border-red-500/60 bg-red-500/10 text-red-300',
  warning: 'border-amber-500/60 bg-amber-500/10 text-amber-300',
  info: 'border-blue-500/60 bg-blue-500/10 text-blue-300',
};

export function ChatHubPanel() {
  const [insights, setInsights] = useState<HubInsights | null>(null);
  const [stats, setStats] = useState<HubStats | null>(null);
  const [error, setError] = useState<string | null>(null);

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
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);

  const fb = stats?.feedback;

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
                    <span className={v.stale ? 'text-amber-400' : 'text-emerald-400'}>
                      {v.age_hours === null ? 'sin fecha' : `${v.age_hours}h`}
                      {v.stale ? ' · stale' : ''}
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
                  (requiere sesión admin).
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-500">Cargando…</p>
          )}
        </section>
      </div>

      {/* Sugerencias */}
      {insights && insights.suggestions.length > 0 && (
        <section className="mt-6 rounded-lg border border-white/10 bg-white/[0.03] p-4">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-400">
            Pensamientos proactivos
          </h2>
          <div className="flex flex-wrap gap-2">
            {insights.suggestions.map((s) => (
              <a
                key={s.id}
                href={s.route || '/chat-hybrid'}
                className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/10"
              >
                💡 {s.text}
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
