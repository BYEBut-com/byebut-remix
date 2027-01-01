'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  Command,
  Compass,
  CornerDownLeft,
  Layers,
  Search,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import {
  CHRONOS_CAPABILITY_REGISTRY,
  CHRONOS_VERSION,
  VERTICAL_ATMOSPHERES,
  closeTopLayerDialog,
  onOmniCommandOpen,
  openOmniCommand,
  type ChronosCapability,
} from '@/lib/chronos-engine';

interface LiveOraclePulse {
  samples: number;
  brier_score: number;
  ece: number;
  is_drifting: boolean;
}

const CATEGORIES: ReadonlyArray<ChronosCapability['category'] | 'Todas'> = [
  'Todas',
  'Herramienta',
  'Vertical',
  'Onboarding',
  'IA & API',
  'Superficie',
];

function scoreMatch(item: ChronosCapability, query: string): number {
  if (!query) return 1;
  const q = query.toLowerCase().trim();
  const title = item.title.toLowerCase();
  const desc = item.description.toLowerCase();
  const href = item.href.toLowerCase();
  if (title === q) return 100;
  if (title.startsWith(q)) return 80;
  if (title.includes(q)) return 60;
  if (item.keywords.some((k) => k === q)) return 55;
  if (item.keywords.some((k) => k.includes(q))) return 40;
  if (desc.includes(q) || href.includes(q)) return 25;
  return 0;
}

/**
 * Botón disparador compacto reutilizable para UnfoldingHeader y DashboardShell.
 */
export function ChronosCommandTrigger({
  className = '',
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => openOmniCommand()}
      aria-label="Abrir comando rápido Chronos (Ctrl+K o ⌘K)"
      className={`group inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-emerald-400/40 hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${className}`}
    >
      <Search className="h-3.5 w-3.5 text-slate-400 transition-colors group-hover:text-emerald-400" />
      {!compact && <span className="hidden lg:inline">Explorar…</span>}
      <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded border border-white/15 bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
        <Command className="h-2.5 w-2.5" aria-hidden="true" />K
      </kbd>
    </button>
  );
}

/**
 * Portal Omni-Command Neural (⌘K / Ctrl+K) basado en <dialog> nativo top-layer.
 * Permite navegar todas las verticales, herramientas, onboardings y manifiestos
 * de IA desde teclado, mostrando además el pulso real del Oráculo en vivo.
 */
export function ChronosOmniCommand() {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ChronosCapability['category'] | 'Todas'>('Todas');
  const [activeIndex, setActiveIndex] = useState(0);
  const [oraclePulse, setOraclePulse] = useState<LiveOraclePulse | null>(null);
  const [pulseLoaded, setPulseLoaded] = useState(false);

  const results = useMemo(() => {
    const filtered = CHRONOS_CAPABILITY_REGISTRY.filter((item) => {
      if (category !== 'Todas' && item.category !== category) return false;
      return scoreMatch(item, query) > 0;
    });
    if (!query.trim()) return filtered;
    return [...filtered].sort((a, b) => scoreMatch(b, query) - scoreMatch(a, query));
  }, [query, category]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, category]);

  const fetchOraclePulse = useCallback(async () => {
    if (pulseLoaded) return;
    setPulseLoaded(true);
    try {
      const res = await fetch('/api/v1/predictions/accuracy', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        has_data?: boolean;
        samples?: number;
        brier_score?: number;
        ece?: number;
        drift?: { is_drifting?: boolean };
      };
      if (
        data.has_data &&
        typeof data.samples === 'number' &&
        typeof data.brier_score === 'number'
      ) {
        setOraclePulse({
          samples: data.samples,
          brier_score: data.brier_score,
          ece: typeof data.ece === 'number' ? data.ece : 0,
          is_drifting: Boolean(data.drift?.is_drifting),
        });
      }
    } catch {
      // Silencioso: si el backend no está disponible, simplemente no se muestra el pulso
    }
  }, [pulseLoaded]);

  const openPortal = useCallback(
    (initialQuery = '') => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      setQuery(initialQuery);
      setCategory('Todas');
      setActiveIndex(0);
      if (!dialog.open) {
        dialog.showModal();
      }
      requestAnimationFrame(() => inputRef.current?.focus());
      void fetchOraclePulse();
    },
    [fetchOraclePulse]
  );

  const closePortal = useCallback(() => {
    void closeTopLayerDialog(dialogRef.current);
  }, []);

  const navigateTo = useCallback(
    (item: ChronosCapability) => {
      closePortal();
      if (item.href.startsWith('/api/') || item.href.endsWith('.txt')) {
        window.open(item.href, '_blank', 'noopener,noreferrer');
        return;
      }
      router.push(item.href);
    },
    [closePortal, router]
  );

  useEffect(() => {
    const unsubscribe = onOmniCommandOpen((q) => openPortal(q));
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const dialog = dialogRef.current;
        if (dialog?.open) {
          closePortal();
        } else {
          openPortal('');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      unsubscribe();
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openPortal, closePortal]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onCancel = (event: Event) => {
      event.preventDefault();
      closePortal();
    };
    dialog.addEventListener('cancel', onCancel);
    return () => dialog.removeEventListener('cancel', onCancel);
  }, [closePortal]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (results.length ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (results.length ? (prev - 1 + results.length) % results.length : 0));
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      navigateTo(results[activeIndex]);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label="Chronos Omni-Command"
      onClick={(e) => {
        if (e.target === dialogRef.current) closePortal();
      }}
      className="chronos-dialog m-auto w-[min(680px,calc(100vw-2rem))] rounded-2xl p-0 text-slate-100"
    >
      <div className="flex flex-col">
        {/* Search input */}
        <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5">
          <Sparkles className="h-4 w-4 shrink-0 text-[var(--chronos-accent)]" aria-hidden="true" />
          <input
            ref={inputRef}
            id="chronos-omni-command-input"
            name="q"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Buscá una vertical, herramienta, onboarding o manifiesto IA…"
            aria-label="Buscar en ByeBut"
            className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={closePortal}
            aria-label="Cerrar comando rápido"
            className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Category filter pills */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-white/10 px-4 py-2.5">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  active
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                    : 'border border-white/10 text-slate-400 hover:border-white/20 hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Results */}
        <div className="max-h-[380px] overflow-y-auto p-2" role="listbox" aria-label="Resultados">
          {results.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-slate-400">
              No hay coincidencias para «{query}». Probá con «agro», «video», «onboarding» o
              «manifest».
            </div>
          ) : (
            results.map((item, idx) => {
              const selected = idx === activeIndex;
              const atm = VERTICAL_ATMOSPHERES[item.vertical] ?? VERTICAL_ATMOSPHERES.default;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => navigateTo(item)}
                  className={`group flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                    selected ? 'bg-white/[0.09] text-white' : 'text-slate-300 hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      aria-hidden="true"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-black/40"
                      style={{ color: atm.accentHex }}
                    >
                      {item.category === 'IA & API' ? (
                        <Wand2 className="h-4 w-4" />
                      ) : item.category === 'Vertical' ? (
                        <Layers className="h-4 w-4" />
                      ) : item.category === 'Onboarding' ? (
                        <Compass className="h-4 w-4" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">{item.title}</span>
                        <span className="shrink-0 rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-slate-400">
                          {item.category}
                        </span>
                      </div>
                      <p className="truncate text-xs text-slate-400">{item.description}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-slate-500">
                    {item.shortcut && (
                      <kbd className="hidden sm:inline rounded border border-white/10 bg-black/40 px-1.5 py-0.5 font-mono text-[10px]">
                        {item.shortcut}
                      </kbd>
                    )}
                    <ArrowRight
                      className={`h-3.5 w-3.5 transition-transform ${selected ? 'translate-x-0.5 text-emerald-400' : ''}`}
                    />
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer: Honest Live Oracle Telemetry + AI Protocol Info */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-black/30 px-4 py-2.5 text-[11px] text-slate-400">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <CornerDownLeft className="h-3 w-3" /> abrir
            </span>
            <span className="inline-flex items-center gap-1">↑↓ navegar</span>
            <span className="inline-flex items-center gap-1">Esc cerrar</span>
          </div>
          <div className="flex items-center gap-3">
            {oraclePulse ? (
              <span className="inline-flex items-center gap-1.5 tabular-nums text-emerald-300/90">
                <Activity className="h-3 w-3" aria-hidden="true" />
                Oráculo: {oraclePulse.samples.toLocaleString('es-UY')} muestras · Brier{' '}
                {oraclePulse.brier_score.toFixed(3)}
              </span>
            ) : (
              <span className="font-mono text-[10px] text-slate-500">{CHRONOS_VERSION}</span>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
