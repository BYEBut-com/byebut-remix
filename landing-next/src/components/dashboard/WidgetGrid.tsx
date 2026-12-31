'use client';

import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Plus, GripVertical } from 'lucide-react';
import { Button } from '@/components/ui';
import { WidgetContainer } from './WidgetContainer';
import { DeviceStatusWidget } from './widgets/DeviceStatusWidget';
import { ScreenTimeWidget } from './widgets/ScreenTimeWidget';
import { CarbonFootprintWidget } from './widgets/CarbonFootprintWidget';
import { useAuth } from '@/contexts/AuthContext';
import { authenticatedFetch } from '@/lib/api';
import { resolveAccountType } from '@/lib/account-type';

// ── Types ────────────────────────────────────────────────────────────────────

export type WidgetType =
  'device_status' | 'screen_time' | 'carbon_footprint' | 'leaderboard' | 'challenges';

export interface Widget {
  id: string;
  type: WidgetType;
  enabled: boolean;
  position: number;
}

const WIDGET_LABELS: Record<WidgetType, string> = {
  device_status: 'Estado de dispositivos',
  screen_time: 'Tiempo de pantalla',
  carbon_footprint: 'Huella de carbono',
  leaderboard: 'Clasificación',
  challenges: 'Desafíos',
};

/** Tipos agregables hoy — leaderboard/challenges existen en el tipo pero el
 *  backend de datos todavía no los alimenta (renderizaban "Coming soon"). */
const AVAILABLE_TYPES: WidgetType[] = ['device_status', 'screen_time', 'carbon_footprint'];

const STORAGE_KEY = 'byebut.dashboard.widgets.v1';

// ── Persistence (localStorage — el layout es preferencia del dispositivo,
//    no del servidor; sobrevive reloads y funciona sin account_id) ────────────

function sanitizeWidgets(list: unknown): Widget[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter(
      (w): w is Widget =>
        !!w &&
        typeof (w as Widget).id === 'string' &&
        typeof (w as Widget).type === 'string' &&
        AVAILABLE_TYPES.includes((w as Widget).type)
    )
    .map((w, i) => ({ ...w, enabled: w.enabled !== false, position: i }));
}

function loadSavedWidgets(): Widget[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const widgets = sanitizeWidgets(JSON.parse(raw));
    return widgets.length > 0 ? widgets : null;
  } catch {
    return null;
  }
}

function saveWidgets(widgets: Widget[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(widgets));
  } catch {
    /* storage lleno o bloqueado — el layout vive solo en memoria */
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function sorted(widgets: Widget[]): Widget[] {
  return [...widgets].sort((a, b) => a.position - b.position);
}

// ── Component ────────────────────────────────────────────────────────────────

interface WidgetGridProps {
  initialWidgets?: Widget[];
  onLayoutChange?: (widgets: Widget[]) => void;
  accountId?: string;
}

export function WidgetGrid({ initialWidgets = [], onLayoutChange, accountId }: WidgetGridProps) {
  const [widgets, setWidgets] = useState<Widget[]>(initialWidgets);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [showAddPanel, setShowAddPanel] = useState(false);
  const dragSourceId = useRef<string | null>(null);
  const { user } = useAuth();
  const accountType = resolveAccountType(user?.user_metadata);

  // ── Persistencia server-side (/api/v1/dashboard/config/widgets) ──────────
  // localStorage sigue siendo la capa instantánea; el servidor sincroniza el
  // layout entre dispositivos cuando el usuario tiene cuenta(s) resolubles.
  const serverAccountId = useRef<string | null>(accountId ?? null);
  const dirtyRef = useRef(false); // el usuario ya modificó el layout localmente
  const pendingSyncRef = useRef<Widget[] | null>(null);

  function persistLayout(next: Widget[], aidOverride?: string) {
    const aid = aidOverride ?? serverAccountId.current;
    if (!aid) {
      pendingSyncRef.current = next;
      return;
    }
    pendingSyncRef.current = null;
    authenticatedFetch('/api/v1/dashboard/config/widgets', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ account_id: aid, layout: next }),
    }).catch(() => {
      /* el layout ya quedó persistido en localStorage */
    });
  }

  // Hidratar desde localStorage una vez montado — el layout guardado pisa
  // al default solo si existe y tiene widgets válidos.
  useEffect(() => {
    const saved = loadSavedWidgets();
    if (saved && saved.length > 0) {
      setWidgets(saved);
    }
  }, []);

  // Resolver cuenta + traer el layout del servidor. Si el servidor tiene
  // widgets guardados y el usuario no tocó nada todavía, el server gana
  // (es la fuente de verdad cross-device); si el usuario ya modificó,
  // se respeta lo local y se sube como pending sync.
  useEffect(() => {
    let cancelled = false;

    async function resolveAndLoad() {
      let aid = accountId ?? serverAccountId.current;
      if (!aid) {
        try {
          const res = await authenticatedFetch('/api/v1/dashboard/accounts');
          if (!res.ok) return;
          const data = await res.json().catch(() => null);
          const accounts: Array<{ id?: string; account_type?: string }> = Array.isArray(
            data?.accounts
          )
            ? data.accounts
            : [];
          if (accounts.length === 0) return;
          const preferred = accountType
            ? accounts.find((a) => a?.account_type === accountType)
            : undefined;
          aid = (preferred ?? accounts[0])?.id ?? null;
        } catch {
          return; // sin sesión/backend — queda localStorage
        }
      }
      if (typeof aid !== 'string' || !aid || cancelled) return;
      serverAccountId.current = aid;

      try {
        const res = await authenticatedFetch(
          `/api/v1/dashboard/config?account_id=${encodeURIComponent(aid)}`
        );
        if (res.ok && !cancelled) {
          const data = await res.json().catch(() => null);
          const serverWidgets = sanitizeWidgets(data?.widgets);
          if (serverWidgets.length > 0 && !dirtyRef.current) {
            setWidgets(serverWidgets);
            saveWidgets(serverWidgets);
          }
        }
      } catch {
        /* noop — el layout local ya está aplicado */
      }

      if (pendingSyncRef.current && !cancelled) {
        const pending = pendingSyncRef.current;
        pendingSyncRef.current = null;
        persistLayout(pending, aid);
      }
    }

    resolveAndLoad();
    return () => {
      cancelled = true;
    };
  }, [accountId, accountType]);

  function update(next: Widget[]) {
    const normalized = next.map((w, i) => ({ ...w, position: i }));
    dirtyRef.current = true;
    setWidgets(normalized);
    saveWidgets(normalized);
    persistLayout(normalized);
    onLayoutChange?.(normalized);
  }

  // ── Drag handlers ─────────────────────────────────────────────────────────

  function onDragStart(e: DragEvent<HTMLDivElement>, id: string) {
    dragSourceId.current = id;
    e.dataTransfer.effectAllowed = 'move';
  }

  function onDragOver(e: DragEvent<HTMLDivElement>, id: string) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (id !== dragSourceId.current) setDragOverId(id);
  }

  function onDrop(e: DragEvent<HTMLDivElement>, targetId: string) {
    e.preventDefault();
    const srcId = dragSourceId.current;
    if (!srcId || srcId === targetId) {
      setDragOverId(null);
      return;
    }
    const list = sorted(widgets);
    const srcIdx = list.findIndex((w) => w.id === srcId);
    const tgtIdx = list.findIndex((w) => w.id === targetId);
    if (srcIdx === -1 || tgtIdx === -1) {
      setDragOverId(null);
      return;
    }

    // Swap positions
    const reordered = [...list];
    [reordered[srcIdx], reordered[tgtIdx]] = [reordered[tgtIdx], reordered[srcIdx]];

    dragSourceId.current = null;
    setDragOverId(null);
    update(reordered);
  }

  function onDragEnd() {
    dragSourceId.current = null;
    setDragOverId(null);
  }

  // ── Add / remove ──────────────────────────────────────────────────────────

  function addWidget(type: WidgetType) {
    const id = `${type}-${Date.now()}`;
    update([...widgets, { id, type, enabled: true, position: widgets.length }]);
    setShowAddPanel(false);
  }

  function removeWidget(id: string) {
    update(widgets.filter((w) => w.id !== id));
  }

  function resetLayout() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* noop */
    }
    const defaults = initialWidgets.map((w, i) => ({ ...w, position: i }));
    dirtyRef.current = true;
    setWidgets(defaults);
    persistLayout(defaults);
    onLayoutChange?.(defaults);
  }

  const availableToAdd = AVAILABLE_TYPES.filter(
    (t) => !widgets.some((w) => w.type === t && w.enabled)
  );

  const visible = sorted(widgets).filter((w) => w.enabled);

  return (
    <div className="space-y-4">
      {/* Grid */}
      {visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--bb-border-subtle,#1F2937)] bg-[var(--bb-bg-surface,#111827)]/60 px-6 py-10 text-center">
          <p className="text-sm text-slate-400 mb-1">No hay widgets activos.</p>
          <p className="text-xs text-slate-500">
            Agregá uno desde el botón de abajo o restaurá el diseño por defecto.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((widget) => (
            <div
              key={widget.id}
              draggable
              onDragStart={(e) => onDragStart(e, widget.id)}
              onDragOver={(e) => onDragOver(e, widget.id)}
              onDrop={(e) => onDrop(e, widget.id)}
              onDragEnd={onDragEnd}
              className={[
                'rounded-lg transition-all duration-[180ms] motion-reduce:transition-none',
                dragOverId === widget.id
                  ? 'ring-2 ring-[#059669] ring-offset-2 ring-offset-[var(--bb-bg-canvas,#090D16)]'
                  : '',
              ].join(' ')}
            >
              <div className="flex items-start gap-1">
                {/* drag handle */}
                <div
                  aria-hidden="true"
                  title="Arrastrá para reordenar"
                  className="mt-3 cursor-grab text-slate-500 hover:text-slate-300 active:cursor-grabbing"
                >
                  <GripVertical className="h-5 w-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <WidgetContainer
                    id={widget.id}
                    title={WIDGET_LABELS[widget.type]}
                    onRemove={removeWidget}
                  >
                    {widget.type === 'device_status' && (
                      <DeviceStatusWidget accountId={accountId} />
                    )}
                    {widget.type === 'screen_time' && <ScreenTimeWidget accountId={accountId} />}
                    {widget.type === 'carbon_footprint' && (
                      <CarbonFootprintWidget accountId={accountId} />
                    )}
                    {(widget.type === 'leaderboard' || widget.type === 'challenges') && (
                      <div className="flex items-center justify-center min-h-[80px] rounded-md border border-dashed border-white/[0.1]">
                        <p className="text-xs text-slate-500 text-center px-4">
                          Próximamente — este widget todavía no tiene fuente de datos.
                        </p>
                      </div>
                    )}
                  </WidgetContainer>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add widget control */}
      <div className="relative flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowAddPanel((v) => !v)}
          aria-expanded={showAddPanel}
          aria-controls="add-widget-panel"
        >
          <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
          Agregar widget
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={resetLayout}
          title="Volver al diseño por defecto"
        >
          Restablecer
        </Button>

        {showAddPanel && (
          <div
            id="add-widget-panel"
            role="dialog"
            aria-label="Agregar un widget"
            className="absolute left-0 top-full mt-2 z-20 w-64 rounded-lg border border-[var(--bb-border-subtle,#1F2937)] bg-[var(--bb-bg-surface,#111827)] shadow-lg p-3 space-y-1"
          >
            {availableToAdd.length === 0 ? (
              <p className="text-sm text-slate-400 px-2 py-1">
                Ya agregaste todos los widgets disponibles.
              </p>
            ) : (
              availableToAdd.map((type) => (
                <button
                  key={type}
                  type="button"
                  className="w-full text-left rounded-md px-3 py-2 text-sm text-slate-200 hover:bg-white/[0.06] transition-colors"
                  onClick={() => addWidget(type)}
                >
                  {WIDGET_LABELS[type]}
                </button>
              ))
            )}
            <div className="border-t border-white/[0.08] mt-2 pt-2">
              <button
                type="button"
                className="w-full text-left rounded-md px-3 py-2 text-sm text-slate-400 hover:bg-white/[0.06] transition-colors"
                onClick={() => setShowAddPanel(false)}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
