'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { authenticatedFetch } from '@/lib/api';
import { ForecastPanel } from '@/components/tasacion/ForecastPanel';

interface OrgOption {
  id: string;
  name: string;
}

interface SportsItem {
  id: string;
  title?: string;
  name?: string;
  category?: string | null;
  status: 'activo' | 'pausado' | 'finalizado';
  value?: number | null;
  revenue?: number | null;
  engagement?: number | null;
  created_at?: string;
}

interface Challenge {
  id: string;
  title?: string;
  reward?: number;
  status?: string;
  demo?: boolean;
}

interface LeaderboardEntry {
  rank?: number;
  user_id?: string;
  name?: string;
  points?: number;
}

type TabId = 'overview' | 'events' | 'challenges-fleet' | 'monetization';

export function SportsHubDashboard() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [orgs, setOrgs] = useState<OrgOption[]>([]);
  const [organizationId, setOrganizationId] = useState('');
  const [stats, setStats] = useState<{ total?: number; active?: number }>({});
  const [items, setItems] = useState<SportsItem[]>([]);
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [fleetCount, setFleetCount] = useState<number>(0);
  const [quoteResult, setQuoteResult] = useState<Record<string, unknown> | null>(null);
  const [screensCount, setScreensCount] = useState('5');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('torneo');
  const [status, setStatus] = useState<SportsItem['status']>('activo');
  const [value, setValue] = useState('');

  const loadOrganizations = useCallback(async () => {
    try {
      const res = await authenticatedFetch('/api/v1/organizations');
      if (!res.ok) return;
      const data = await res.json();
      const list: OrgOption[] = Array.isArray(data) ? data : data?.organizations || [];
      setOrgs(list);
      if (list.length > 0) setOrganizationId((prev) => prev || list[0].id);
    } catch {
      // Non-fatal
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashRes, itemsRes, chRes, lbRes] = await Promise.all([
        authenticatedFetch('/api/v1/sports/dashboard'),
        authenticatedFetch('/api/v1/sports/items'),
        authenticatedFetch('/api/v1/sponsored-challenges'),
        authenticatedFetch('/api/v1/leaderboard'),
      ]);

      if (dashRes.ok) {
        const d = await dashRes.json();
        setStats(d?.stats || d || {});
      }
      if (itemsRes.ok) {
        const it = await itemsRes.json();
        setItems(Array.isArray(it) ? it : it?.items || []);
      } else {
        setError(`Error cargando eventos deportivos (${itemsRes.status}).`);
      }
      if (chRes.ok) {
        const ch = await chRes.json();
        setChallenges(Array.isArray(ch) ? ch : ch?.challenges || []);
      }
      if (lbRes.ok) {
        const lb = await lbRes.json();
        setLeaderboard(Array.isArray(lb) ? lb : lb?.leaderboard || []);
      }

      if (organizationId) {
        const fRes = await authenticatedFetch(`/api/v1/smart-tv/org/${organizationId}/fleet`);
        if (fRes.ok) {
          const f = await fRes.json();
          const list = Array.isArray(f) ? f : f?.devices || f?.fleet || [];
          setFleetCount(list.length);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando Sports.');
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  useEffect(() => {
    void loadOrganizations();
  }, [loadOrganizations]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setNotice(null);
    const url = editingId ? `/api/v1/sports/items/${editingId}` : '/api/v1/sports/items';
    const res = await authenticatedFetch(url, {
      method: editingId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: title.trim(),
        category,
        status,
        value: value ? Number(value) : undefined,
      }),
    });
    if (res.ok) {
      setNotice(editingId ? 'Evento actualizado.' : 'Evento creado.');
      setEditingId(null);
      setTitle('');
      setValue('');
      await loadData();
    } else {
      setError(`Error guardando evento (${res.status}).`);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await authenticatedFetch(`/api/v1/sports/items/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setNotice('Evento eliminado.');
      await loadData();
    }
  };

  const handleQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await authenticatedFetch('/api/v1/smart-tv/billing/quote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ industry: 'dooh', screens: Number(screensCount) || 1 }),
    });
    if (res.ok) {
      setQuoteResult(await res.json());
    } else {
      setError(`Error cotizando DOOH (${res.status}).`);
    }
  };

  const tabs: { id: TabId; label: string }[] = [
    { id: 'overview', label: 'Resumen' },
    { id: 'events', label: 'Eventos & Torneos' },
    { id: 'challenges-fleet', label: 'Desafíos & Pantallas' },
    { id: 'monetization', label: 'Cotizador DOOH' },
  ];

  return (
    <div className="space-y-6 p-4 md:p-6">
      <header className="flex flex-col gap-4 border-b border-white/[0.08] pb-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Hub Deportes & Eventos</h1>
          <p className="text-sm text-slate-400">
            Gestión de torneos, desafíos patrocinados, ranking de comunidad y pantallas DOOH.
          </p>
        </div>
        {orgs.length > 0 && (
          <div className="flex items-center gap-2">
            <label htmlFor="sp-org" className="text-xs font-medium text-slate-400">
              Organización
            </label>
            <select
              id="sp-org"
              value={organizationId}
              onChange={(e) => setOrganizationId(e.target.value)}
              className="rounded-lg border border-white/[0.12] bg-[#151B2E] px-3 py-1.5 text-sm text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
            >
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </header>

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

      <div
        role="tablist"
        aria-label="Secciones de Deportes"
        className="flex flex-wrap gap-2 border-b border-white/[0.08]"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            id={`tab-${t.id}`}
            aria-selected={activeTab === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setActiveTab(t.id)}
            className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 ${
              activeTab === t.id
                ? 'border-emerald-400 text-emerald-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <section
          id="panel-overview"
          role="tabpanel"
          aria-labelledby="tab-overview"
          className="space-y-6"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <p className="text-xs font-medium text-slate-500">Eventos registrados</p>
              <p className="mt-1 text-2xl font-bold text-white">{stats.total ?? items.length}</p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <p className="text-xs font-medium text-slate-500">Desafíos activos</p>
              <p className="mt-1 text-2xl font-bold text-emerald-400">{challenges.length}</p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
              <p className="text-xs font-medium text-slate-500">Pantallas Smart TV</p>
              <p className="mt-1 text-2xl font-bold text-white">{fleetCount}</p>
            </div>
          </div>

          <ForecastPanel
            domain="Sports"
            title="Proyección Deportiva (Sports)"
            features={{ asistencia: 500, eventos_mes: 4, patrocinio: 1 }}
            orgId={organizationId || undefined}
          />
        </section>
      )}

      {activeTab === 'events' && (
        <section
          id="panel-events"
          role="tabpanel"
          aria-labelledby="tab-events"
          className="space-y-6"
        >
          <form
            onSubmit={handleSave}
            className="grid grid-cols-1 gap-4 rounded-xl border border-white/[0.08] bg-[#151B2E] p-4 md:grid-cols-5"
          >
            <div>
              <label htmlFor="sp-title" className="block text-xs font-medium text-slate-300">
                Evento / Torneo
              </label>
              <input
                id="sp-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200"
              />
            </div>
            <div>
              <label htmlFor="sp-cat" className="block text-xs font-medium text-slate-300">
                Categoría
              </label>
              <select
                id="sp-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200"
              >
                <option value="torneo">Torneo</option>
                <option value="liga">Liga</option>
                <option value="entrenamiento">Entrenamiento</option>
              </select>
            </div>
            <div>
              <label htmlFor="sp-status" className="block text-xs font-medium text-slate-300">
                Estado
              </label>
              <select
                id="sp-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as SportsItem['status'])}
                className="mt-1 w-full rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200"
              >
                <option value="activo">Activo</option>
                <option value="pausado">Pausado</option>
                <option value="finalizado">Finalizado</option>
              </select>
            </div>
            <div>
              <label htmlFor="sp-val" className="block text-xs font-medium text-slate-300">
                Premio / Aforo
              </label>
              <input
                id="sp-val"
                type="number"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="mt-1 w-full rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200"
              />
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
              >
                {editingId ? 'Actualizar' : 'Crear'}
              </button>
            </div>
          </form>

          <div
            className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#151B2E]"
            tabIndex={0}
          >
            <table className="min-w-full divide-y divide-white/[0.06] text-sm">
              <caption className="sr-only">Eventos deportivos</caption>
              <thead className="bg-white/[0.04] text-left text-xs font-semibold text-slate-400">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Título
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Categoría
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Estado
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6" aria-busy="true">
                      <div className="flex items-center justify-center gap-2" aria-label="Cargando">
                        <span className="h-2 w-28 animate-pulse rounded bg-white/[0.08]" />
                        <span className="h-2 w-20 animate-pulse rounded bg-white/[0.08] [animation-delay:120ms]" />
                        <span className="h-2 w-24 animate-pulse rounded bg-white/[0.08] [animation-delay:240ms]" />
                      </div>
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                      Sin eventos.
                    </td>
                  </tr>
                ) : (
                  items.map((i) => (
                    <tr key={i.id} className="transition-colors hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-medium text-white">
                        {i.title ?? i.name ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-400">{i.category || '—'}</td>
                      <td className="px-4 py-3 text-slate-400">{i.status}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            aria-label={`Editar ${i.title ?? i.name ?? ''}`}
                            onClick={() => {
                              setEditingId(i.id);
                              setTitle(i.title ?? i.name ?? '');
                              setCategory(i.category || 'torneo');
                              setStatus(i.status);
                              setValue(
                                (i.value ?? i.revenue ?? i.engagement)
                                  ? String(i.value ?? i.revenue ?? i.engagement)
                                  : ''
                              );
                            }}
                            className="rounded text-xs font-medium text-emerald-400 transition-colors hover:text-emerald-300 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            aria-label={`Eliminar ${i.title ?? i.name ?? ''}`}
                            onClick={() => handleDelete(i.id)}
                            className="rounded text-xs font-medium text-red-400 transition-colors hover:text-red-300 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/50"
                          >
                            Eliminar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'challenges-fleet' && (
        <section
          id="panel-challenges-fleet"
          role="tabpanel"
          aria-labelledby="tab-challenges-fleet"
          className="grid grid-cols-1 gap-6 md:grid-cols-2"
        >
          <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
            <h2 className="text-sm font-semibold text-slate-300">
              Desafíos Patrocinados ({challenges.length})
            </h2>
            <ul className="mt-2 divide-y divide-white/[0.06] text-sm">
              {challenges.length === 0 ? (
                <li className="py-2 text-slate-500">Sin desafíos activos.</li>
              ) : (
                challenges.map((c) => (
                  <li key={c.id} className="flex justify-between py-2">
                    <span>
                      {c.title || c.id}
                      {c.demo ? (
                        <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                          demo
                        </span>
                      ) : null}
                    </span>
                    <span className="text-xs text-slate-500">{c.status || 'activo'}</span>
                  </li>
                ))
              )}
            </ul>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4">
            <h2 className="text-sm font-semibold text-slate-300">
              Leaderboard ({leaderboard.length})
            </h2>
            <ul className="mt-2 divide-y divide-white/[0.06] text-sm">
              {leaderboard.length === 0 ? (
                <li className="py-2 text-slate-500">Sin entradas de ranking.</li>
              ) : (
                leaderboard.slice(0, 10).map((l, idx) => (
                  <li key={l.user_id || idx} className="flex justify-between py-2">
                    <span>
                      #{l.rank || idx + 1} {l.name || l.user_id}
                    </span>
                    <span className="font-mono text-xs">{l.points ?? 0} pts</span>
                  </li>
                ))
              )}
            </ul>
          </div>
        </section>
      )}

      {activeTab === 'monetization' && (
        <section
          id="panel-monetization"
          role="tabpanel"
          aria-labelledby="tab-monetization"
          className="space-y-4"
        >
          <form
            onSubmit={handleQuote}
            className="rounded-xl border border-white/[0.08] bg-[#151B2E] p-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">
                Cotizador Pantallas DOOH / Estadios
              </h2>
              <Link href="/pricing" className="text-sm text-emerald-400 hover:underline">
                Ver planes
              </Link>
            </div>
            <div className="mt-3 flex gap-2">
              <label htmlFor="sp-screens" className="sr-only">
                Cantidad de pantallas
              </label>
              <input
                id="sp-screens"
                type="number"
                min={1}
                value={screensCount}
                onChange={(e) => setScreensCount(e.target.value)}
                className="w-32 rounded-lg border border-white/[0.12] bg-[#0D1117] px-3 py-2 text-sm text-slate-200"
              />
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
              >
                Cotizar
              </button>
            </div>
            {quoteResult && (
              <pre className="mt-3 rounded bg-white/[0.04] p-3 text-xs text-slate-300">
                {JSON.stringify(quoteResult, null, 2)}
              </pre>
            )}
          </form>
        </section>
      )}
    </div>
  );
}
