'use client';

import { useState, useRef, type DragEvent } from 'react';
import { Plus, GripVertical } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { WidgetContainer } from './WidgetContainer';
import { DeviceStatusWidget } from './widgets/DeviceStatusWidget';
import { ScreenTimeWidget } from './widgets/ScreenTimeWidget';
import { CarbonFootprintWidget } from './widgets/CarbonFootprintWidget';

// ── Types ────────────────────────────────────────────────────────────────────

export type WidgetType =
  | 'device_status'
  | 'screen_time'
  | 'carbon_footprint'
  | 'leaderboard'
  | 'challenges';

export interface Widget {
  id: string;
  type: WidgetType;
  enabled: boolean;
  position: number;
}

const WIDGET_LABELS: Record<WidgetType, string> = {
  device_status: 'Device Status',
  screen_time: 'Screen Time',
  carbon_footprint: 'Carbon Footprint',
  leaderboard: 'Leaderboard',
  challenges: 'Challenges',
};

const ALL_TYPES: WidgetType[] = [
  'device_status',
  'screen_time',
  'carbon_footprint',
  'leaderboard',
  'challenges',
];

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

export function WidgetGrid({
  initialWidgets = [],
  onLayoutChange,
  accountId,
}: WidgetGridProps) {
  const [widgets, setWidgets] = useState<Widget[]>(initialWidgets);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [showAddPanel, setShowAddPanel] = useState(false);
  const dragSourceId = useRef<string | null>(null);

  function update(next: Widget[]) {
    setWidgets(next);
    onLayoutChange?.(next);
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
    [reordered[srcIdx], reordered[tgtIdx]] = [
      reordered[tgtIdx],
      reordered[srcIdx],
    ];
    const reassigned = reordered.map((w, i) => ({ ...w, position: i }));

    dragSourceId.current = null;
    setDragOverId(null);
    update(reassigned);
  }

  function onDragEnd() {
    dragSourceId.current = null;
    setDragOverId(null);
  }

  // ── Add / remove ──────────────────────────────────────────────────────────

  function addWidget(type: WidgetType) {
    const id = `${type}-${Date.now()}`;
    const next: Widget[] = [
      ...widgets,
      { id, type, enabled: true, position: widgets.length },
    ];
    setShowAddPanel(false);
    update(next);
  }

  function removeWidget(id: string) {
    const filtered = widgets
      .filter((w) => w.id !== id)
      .sort((a, b) => a.position - b.position)
      .map((w, i) => ({ ...w, position: i }));
    update(filtered);
  }

  const availableToAdd = ALL_TYPES.filter(
    (t) => !widgets.some((w) => w.type === t && w.enabled),
  );

  return (
    <div className="space-y-4">
      {/* Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {sorted(widgets)
          .filter((w) => w.enabled)
          .map((widget) => (
            <div
              key={widget.id}
              draggable
              onDragStart={(e) => onDragStart(e, widget.id)}
              onDragOver={(e) => onDragOver(e, widget.id)}
              onDrop={(e) => onDrop(e, widget.id)}
              onDragEnd={onDragEnd}
              className={[
                'rounded-lg transition-all',
                dragOverId === widget.id
                  ? 'ring-2 ring-primary ring-offset-2'
                  : '',
              ].join(' ')}
            >
              <div className="flex items-start gap-1">
                {/* drag handle */}
                <div
                  aria-hidden="true"
                  className="mt-3 cursor-grab text-muted-foreground hover:text-foreground"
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
                    {widget.type === 'screen_time' && (
                      <ScreenTimeWidget accountId={accountId} />
                    )}
                    {widget.type === 'carbon_footprint' && (
                      <CarbonFootprintWidget accountId={accountId} />
                    )}
                    {(widget.type === 'leaderboard' ||
                      widget.type === 'challenges') && (
                      <div className="flex items-center justify-center min-h-[80px] rounded-md border border-dashed">
                        <p className="text-xs text-muted-foreground text-center px-4">
                          Coming soon
                        </p>
                      </div>
                    )}
                  </WidgetContainer>
                </div>
              </div>
            </div>
          ))}
      </div>

      {/* Add widget control */}
      <div className="relative">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowAddPanel((v) => !v)}
          aria-expanded={showAddPanel}
          aria-controls="add-widget-panel"
        >
          <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
          Add Widget
        </Button>

        {showAddPanel && (
          <div
            id="add-widget-panel"
            role="dialog"
            aria-label="Add a widget"
            className="absolute left-0 top-full mt-2 z-20 w-64 rounded-lg border bg-background shadow-lg p-3 space-y-1"
          >
            {availableToAdd.length === 0 ? (
              <p className="text-sm text-muted-foreground px-2 py-1">
                All widgets are already added.
              </p>
            ) : (
              availableToAdd.map((type) => (
                <button
                  key={type}
                  type="button"
                  className="w-full text-left rounded-md px-3 py-2 text-sm hover:bg-accent transition-colors"
                  onClick={() => addWidget(type)}
                >
                  {WIDGET_LABELS[type]}
                </button>
              ))
            )}
            <div className="border-t mt-2 pt-2">
              <button
                type="button"
                className="w-full text-left rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-accent transition-colors"
                onClick={() => setShowAddPanel(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
