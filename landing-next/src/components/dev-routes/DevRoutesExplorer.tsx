'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, Search } from 'lucide-react';

export interface DiscoveredRoute {
  route: string;
  file: string;
  group: string;
  isDynamic: boolean;
  themeSignals: string[];
}

interface DevRoutesExplorerProps {
  routes: DiscoveredRoute[];
}

const GROUPS = [
  'Todas',
  'Públicas',
  'Dashboards',
  'Onboarding',
  'Legal',
  'Auth',
  'Admin interno',
  'IDE',
] as const;

export function DevRoutesExplorer({ routes }: DevRoutesExplorerProps) {
  const [query, setQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState<string>('Todas');
  const [onlyNonEditorial, setOnlyNonEditorial] = useState(false);

  const counts = useMemo(() => {
    const map: Record<string, number> = { Todas: routes.length };
    for (const r of routes) {
      map[r.group] = (map[r.group] ?? 0) + 1;
    }
    return map;
  }, [routes]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return routes.filter((r) => {
      if (activeGroup !== 'Todas' && r.group !== activeGroup) return false;
      if (onlyNonEditorial && r.themeSignals.includes('editorial')) return false;
      if (!q) return true;
      return r.route.toLowerCase().includes(q) || r.file.toLowerCase().includes(q);
    });
  }, [routes, query, activeGroup, onlyNonEditorial]);

  return (
    <div
      className="min-h-screen p-6 md:p-10"
      style={{
        backgroundColor: 'var(--le-obsidian, #0f0e0d)',
        color: 'var(--le-obsidian-text, #f6f3ec)',
        fontFamily: 'var(--le-font-sans)',
      }}
    >
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#2a2622] pb-6">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-[#b8f53c]">
              Solo desarrollo · Mapa real desde disco
            </p>
            <h1
              className="text-3xl md:text-4xl font-semibold mt-1"
              style={{ fontFamily: 'var(--le-font-editorial)' }}
            >
              Índice de rutas ({routes.length})
            </h1>
            <p className="text-sm text-[#b0a89c] mt-1">
              Navegá cualquier pantalla sin saturar la landing principal.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono">
            <Link
              href="/"
              className="px-3 py-1.5 rounded border border-[#2a2622] bg-[#171513] hover:border-[#b8f53c] transition-colors"
            >
              ← Landing
            </Link>
            <Link
              href="/dev-audit"
              className="px-3 py-1.5 rounded border border-[#e8451e]/60 bg-[#e8451e]/10 text-[#f6f3ec] hover:bg-[#e8451e]/20 transition-colors"
            >
              Dev Cockpit (/dev-audit) →
            </Link>
          </div>
        </header>

        {/* Controles */}
        <section className="flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#b0a89c] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar ruta o archivo (ej. pricing, energy, wallet)..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#2a2622] bg-[#171513] text-sm text-[#f6f3ec] placeholder:text-[#b0a89c]/60 focus:outline-none focus:border-[#b8f53c]"
              />
            </div>
            <button
              type="button"
              onClick={() => setOnlyNonEditorial((v) => !v)}
              className={`px-3 py-2 rounded-lg border text-xs font-mono transition-colors ${
                onlyNonEditorial
                  ? 'border-[#e8451e] bg-[#e8451e]/15 text-[#f6f3ec]'
                  : 'border-[#2a2622] bg-[#171513] text-[#b0a89c] hover:text-[#f6f3ec]'
              }`}
            >
              {onlyNonEditorial
                ? 'Mostrando: sin tokens editoriales'
                : 'Filtrar: sin tokens editoriales'}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {GROUPS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setActiveGroup(g)}
                className={`px-3 py-1.5 rounded-full border text-xs font-mono transition-colors ${
                  activeGroup === g
                    ? 'border-[#b8f53c] bg-[#b8f53c] text-[#0f0e0d] font-medium'
                    : 'border-[#2a2622] bg-[#171513] text-[#b0a89c] hover:text-[#f6f3ec]'
                }`}
              >
                {g} ({counts[g] ?? 0})
              </button>
            ))}
          </div>
        </section>

        {/* Lista */}
        <section className="rounded-xl border border-[#2a2622] bg-[#171513] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#2a2622] text-xs font-mono text-[#b0a89c] flex justify-between">
            <span>{filtered.length} rutas visibles</span>
            <span>Señales de estilo detectadas en page.tsx</span>
          </div>
          <div className="divide-y divide-[#2a2622] max-h-[68vh] overflow-y-auto">
            {filtered.map((item) => (
              <div
                key={item.file}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#0f0e0d]/50 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    {item.isDynamic ? (
                      <span className="font-mono text-sm text-[#f6f3ec]">{item.route}</span>
                    ) : (
                      <Link
                        href={item.route}
                        className="font-mono text-sm text-[#f6f3ec] hover:text-[#b8f53c] inline-flex items-center gap-1.5 transition-colors"
                      >
                        {item.route}
                        <ExternalLink className="w-3 h-3 opacity-60" />
                      </Link>
                    )}
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-[#2a2622] text-[#b0a89c]">
                      {item.group}
                    </span>
                    {item.isDynamic && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#2a2622] text-[#b0a89c]">
                        dinámica
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-mono text-[#b0a89c]/70 truncate mt-0.5">
                    {item.file}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1 shrink-0">
                  {item.themeSignals.length === 0 ? (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#0f0e0d] text-[#b0a89c]">
                      heredado
                    </span>
                  ) : (
                    item.themeSignals.map((sig) => (
                      <span
                        key={sig}
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                          sig === 'editorial'
                            ? 'bg-[#b8f53c]/20 text-[#b8f53c]'
                            : sig === 'emerald'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-[#0f0e0d] text-[#b0a89c] border border-[#2a2622]'
                        }`}
                      >
                        {sig}
                      </span>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
