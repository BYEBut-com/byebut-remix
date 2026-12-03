'use client';

/**
 * MotionBrush — Neural Media Studio Fase 2
 *
 * Permite al usuario "pintar" regiones sobre un frame de imagen/video
 * y asignarles una dirección de movimiento e intensidad.
 * El resultado es un array de MotionRegion[] que se adjunta al clip
 * en el timeline y se envía al Rust sidecar para generar el movimiento.
 *
 * Interacción:
 *   - Click + drag sobre el canvas → pinta nueva región con el
 *     brushRadius, direction e intensity configurados.
 *   - Click sobre región existente → la selecciona para editarla.
 *   - Botón "Limpiar" → borra todas las regiones.
 *   - Botón "Aplicar" → llama onApply() con las regiones.
 */

import React, { useRef, useState, useCallback, useEffect } from 'react';
import {
  Wand2,
  Trash2,
  Check,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  RotateCw,
  Sliders,
  X,
} from 'lucide-react';
import type {
  MotionBrushState,
  MotionDirection,
  MotionRegion,
  TrackClip,
  TimelineTrack,
} from './timeline-types';

// ─── Constants ───────────────────────────────────────────────────────────────

const CANVAS_W = 640;
const CANVAS_H = 360;

const DIRECTION_OPTIONS: { value: MotionDirection; label: string; Icon: React.ElementType }[] = [
  { value: 'up', label: 'Arriba', Icon: ArrowUp },
  { value: 'down', label: 'Abajo', Icon: ArrowDown },
  { value: 'left', label: 'Izquierda', Icon: ArrowLeft },
  { value: 'right', label: 'Derecha', Icon: ArrowRight },
  { value: 'zoom-in', label: 'Zoom In', Icon: ZoomIn },
  { value: 'zoom-out', label: 'Zoom Out', Icon: ZoomOut },
  { value: 'rotate-cw', label: 'Rotar →', Icon: RotateCw },
  { value: 'rotate-ccw', label: 'Rotar ←', Icon: RotateCcw },
];

const DIRECTION_COLORS: Record<MotionDirection, string> = {
  up: 'rgba(34,211,238,0.45)', // cyan
  down: 'rgba(52,211,153,0.45)', // emerald
  left: 'rgba(167,139,250,0.45)', // violet
  right: 'rgba(251,146,60,0.45)', // orange
  'zoom-in': 'rgba(250,204,21,0.45)', // yellow
  'zoom-out': 'rgba(236,72,153,0.45)', // pink
  'rotate-cw': 'rgba(99,102,241,0.45)', // indigo
  'rotate-ccw': 'rgba(239,68,68,0.45)', // rose
};

const DIRECTION_ARROWS: Record<MotionDirection, string> = {
  up: '↑',
  down: '↓',
  left: '←',
  right: '→',
  'zoom-in': '⊕',
  'zoom-out': '⊖',
  'rotate-cw': '↻',
  'rotate-ccw': '↺',
};

function makeRegionId() {
  return `rgn-${Date.now()}-${crypto.randomUUID().replace(/-/g, '').slice(0, 3)}`;
}

// ─── Canvas renderer ────────────────────────────────────────────────────────

function drawRegions(
  ctx: CanvasRenderingContext2D,
  regions: MotionRegion[],
  selectedId: string | null,
  cw: number,
  ch: number
) {
  regions.forEach((r) => {
    const x = r.x * cw;
    const y = r.y * ch;
    const w = r.width * cw;
    const h = r.height * ch;

    ctx.fillStyle = DIRECTION_COLORS[r.direction];
    ctx.fillRect(x, y, w, h);

    // Border
    ctx.strokeStyle = selectedId === r.id ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = selectedId === r.id ? 2 : 1;
    ctx.strokeRect(x, y, w, h);

    // Arrow / label
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = `bold ${Math.max(14, Math.min(w, h) * 0.4)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(DIRECTION_ARROWS[r.direction], x + w / 2, y + h / 2);

    // Intensity label
    ctx.font = '10px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText(`${Math.round(r.intensity * 100)}%`, x + w / 2, y + h - 8);
  });
}

// ─── Main component ─────────────────────────────────────────────────────────

export interface MotionBrushProps {
  /** Clip being painted (for display purposes) */
  clip: TrackClip;
  track: TimelineTrack;
  /** Existing regions (from clip.motionBrushMask) */
  initialRegions?: MotionRegion[];
  /** Source image to paint on (base64 data URL or empty string for placeholder) */
  sourceBase64?: string | null;
  /** Called when user confirms the painted regions */
  onApply: (regions: MotionRegion[]) => void;
  /** Called when user cancels */
  onClose: () => void;
}

export function MotionBrush({
  clip,
  track,
  initialRegions = [],
  sourceBase64 = null,
  onApply,
  onClose,
}: MotionBrushProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [state, setState] = useState<MotionBrushState>({
    active: true,
    brushRadius: 0.15,
    direction: 'right',
    intensity: 0.75,
    regions: initialRegions,
    sourceBase64: sourceBase64 ?? null,
  });

  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);
  const [isPainting, setIsPainting] = useState(false);
  const paintStartRef = useRef<{ nx: number; ny: number } | null>(null);
  const [imgLoaded, setImgLoaded] = useState(false);

  // ── Load source image ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!sourceBase64) {
      setImgLoaded(false);
      return;
    }
    const img = new window.Image();
    img.onload = () => {
      imgRef.current = img;
      setImgLoaded(true);
    };
    img.onerror = () => setImgLoaded(false);
    img.src = sourceBase64;
  }, [sourceBase64]);

  // ── Redraw canvas ─────────────────────────────────────────────────────────
  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

    if (imgRef.current && imgLoaded) {
      ctx.drawImage(imgRef.current, 0, 0, CANVAS_W, CANVAS_H);
    } else {
      // Placeholder gradient
      const grad = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(1, '#1e293b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.fillStyle = 'rgba(100,116,139,0.3)';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Sin imagen fuente — pintando sobre frame vacío', CANVAS_W / 2, CANVAS_H / 2);
    }

    // Darken overlay for regions visibility
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    drawRegions(ctx, state.regions, selectedRegionId, CANVAS_W, CANVAS_H);
  }, [state.regions, selectedRegionId, imgLoaded]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  // ── Mouse event helpers ────────────────────────────────────────────────────
  const getNormalisedPos = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      nx: (e.clientX - rect.left) / rect.width,
      ny: (e.clientY - rect.top) / rect.height,
    };
  };

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const { nx, ny } = getNormalisedPos(e);

      // Check if clicking an existing region
      const hit = [...state.regions].reverse().find((r) => {
        return nx >= r.x && nx <= r.x + r.width && ny >= r.y && ny <= r.y + r.height;
      });
      if (hit) {
        setSelectedRegionId((prev) => (prev === hit.id ? null : hit.id));
        return;
      }

      // Start painting new region
      setIsPainting(true);
      setSelectedRegionId(null);
      paintStartRef.current = { nx, ny };
    },
    [state.regions]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!isPainting || !paintStartRef.current) return;
      const { nx, ny } = getNormalisedPos(e);
      const start = paintStartRef.current;

      // Live preview: update or create a temporary region
      const tempId = '__preview__';
      const x = Math.min(start.nx, nx);
      const y = Math.min(start.ny, ny);
      const w = Math.abs(nx - start.nx);
      const h = Math.abs(ny - start.ny);

      setState((prev) => {
        const without = prev.regions.filter((r) => r.id !== tempId);
        if (w < 0.01 || h < 0.01) return { ...prev, regions: without };
        const preview: MotionRegion = {
          id: tempId,
          x,
          y,
          width: w,
          height: h,
          direction: prev.direction,
          intensity: prev.intensity,
        };
        return { ...prev, regions: [...without, preview] };
      });
    },
    [isPainting]
  );

  const handleMouseUp = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!isPainting || !paintStartRef.current) return;
      setIsPainting(false);
      const { nx, ny } = getNormalisedPos(e);
      const start = paintStartRef.current;
      paintStartRef.current = null;

      const x = Math.min(start.nx, nx);
      const y = Math.min(start.ny, ny);
      const w = Math.abs(nx - start.nx);
      const h = Math.abs(ny - start.ny);

      if (w < 0.02 || h < 0.02) {
        // Too small — discard preview
        setState((prev) => ({
          ...prev,
          regions: prev.regions.filter((r) => r.id !== '__preview__'),
        }));
        return;
      }

      setState((prev) => {
        const newRegion: MotionRegion = {
          id: makeRegionId(),
          x,
          y,
          width: w,
          height: h,
          direction: prev.direction,
          intensity: prev.intensity,
        };
        const without = prev.regions.filter((r) => r.id !== '__preview__');
        return { ...prev, regions: [...without, newRegion] };
      });
    },
    [isPainting]
  );

  const deleteSelectedRegion = useCallback(() => {
    if (!selectedRegionId) return;
    setState((prev) => ({
      ...prev,
      regions: prev.regions.filter((r) => r.id !== selectedRegionId),
    }));
    setSelectedRegionId(null);
  }, [selectedRegionId]);

  const clearAll = useCallback(() => {
    setState((prev) => ({ ...prev, regions: [] }));
    setSelectedRegionId(null);
  }, []);

  const selectedRegion = state.regions.find((r) => r.id === selectedRegionId) ?? null;

  const updateSelectedRegion = useCallback(
    (updates: Partial<MotionRegion>) => {
      setState((prev) => ({
        ...prev,
        regions: prev.regions.map((r) => (r.id === selectedRegionId ? { ...r, ...updates } : r)),
      }));
    },
    [selectedRegionId]
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div
        className="flex flex-col bg-[#0B0F19] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden"
        style={{ width: 'min(95vw, 1100px)', maxHeight: '95vh' }}
      >
        {/* ── Header ───────────────────────────────────────────────────────── */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2">
            <Wand2 className="w-5 h-5 text-violet-400" />
            <div>
              <h2 className="text-sm font-bold text-white">Motion Brush</h2>
              <p className="text-[11px] text-slate-400">
                {track.label} › <span className="text-slate-300">{clip.label}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ── Body ─────────────────────────────────────────────────────────── */}
        <div className="flex flex-1 overflow-hidden min-h-0">
          {/* Canvas area */}
          <div className="flex-1 flex flex-col items-center justify-center p-4 bg-slate-950/40 overflow-auto">
            <p className="text-[11px] text-slate-500 mb-2">
              Dibujá rectángulos sobre el frame para asignar movimiento a cada región
            </p>
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              className="rounded-xl border border-slate-700 cursor-crosshair"
              style={{ maxWidth: '100%', aspectRatio: `${CANVAS_W}/${CANVAS_H}` }}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={() => {
                if (isPainting) {
                  setIsPainting(false);
                  setState((prev) => ({
                    ...prev,
                    regions: prev.regions.filter((r) => r.id !== '__preview__'),
                  }));
                  paintStartRef.current = null;
                }
              }}
            />
            <p className="text-[10px] text-slate-600 mt-2">
              {state.regions.filter((r) => r.id !== '__preview__').length} región(es) pintada(s)
            </p>
          </div>

          {/* Side panel */}
          <div className="w-72 shrink-0 flex flex-col border-l border-slate-800 overflow-y-auto">
            {/* Direction picker */}
            <div className="p-4 border-b border-slate-800">
              <div className="flex items-center gap-1.5 mb-3">
                <ArrowRight className="w-3.5 h-3.5 text-violet-400" />
                <span className="text-xs font-semibold text-slate-300">
                  Dirección del Movimiento
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {DIRECTION_OPTIONS.map(({ value, label, Icon }) => (
                  <button
                    key={value}
                    title={label}
                    onClick={() => {
                      setState((p) => ({ ...p, direction: value }));
                      if (selectedRegion) updateSelectedRegion({ direction: value });
                    }}
                    className={`
                      flex flex-col items-center gap-0.5 p-2 rounded-lg border text-[9px] font-semibold transition-colors
                      ${
                        state.direction === value
                          ? 'bg-violet-700 border-violet-500 text-white'
                          : 'bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                      }
                    `}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Intensity */}
            <div className="p-4 border-b border-slate-800">
              <div className="flex items-center gap-1.5 mb-3">
                <Sliders className="w-3.5 h-3.5 text-violet-400" />
                <span className="text-xs font-semibold text-slate-300">Intensidad</span>
                <span className="ml-auto text-xs font-mono text-violet-400">
                  {Math.round(state.intensity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={state.intensity}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setState((p) => ({ ...p, intensity: v }));
                  if (selectedRegion) updateSelectedRegion({ intensity: v });
                }}
                className="w-full accent-violet-500"
              />
              <div className="flex justify-between text-[9px] text-slate-600 mt-1">
                <span>Suave</span>
                <span>Máx</span>
              </div>
            </div>

            {/* Region list */}
            <div className="p-4 flex-1">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-300">Regiones</span>
                <button
                  onClick={clearAll}
                  disabled={state.regions.filter((r) => r.id !== '__preview__').length === 0}
                  className="text-[10px] text-rose-400 hover:text-rose-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  Limpiar todo
                </button>
              </div>

              <div className="space-y-1.5">
                {state.regions
                  .filter((r) => r.id !== '__preview__')
                  .map((r, i) => (
                    <div
                      key={r.id}
                      onClick={() => setSelectedRegionId((prev) => (prev === r.id ? null : r.id))}
                      className={`
                        flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition-colors
                        ${
                          selectedRegionId === r.id
                            ? 'bg-violet-900/40 border-violet-600'
                            : 'bg-slate-800/60 border-slate-700 hover:border-slate-600'
                        }
                      `}
                    >
                      <div
                        className="w-5 h-5 rounded flex items-center justify-center text-[11px] shrink-0"
                        style={{ background: DIRECTION_COLORS[r.direction] }}
                      >
                        {DIRECTION_ARROWS[r.direction]}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-semibold text-slate-300 truncate">
                          Región {i + 1}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {DIRECTION_OPTIONS.find((d) => d.value === r.direction)?.label} ·{' '}
                          {Math.round(r.intensity * 100)}%
                        </p>
                      </div>
                      <button
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setState((prev) => ({
                            ...prev,
                            regions: prev.regions.filter((x) => x.id !== r.id),
                          }));
                          if (selectedRegionId === r.id) setSelectedRegionId(null);
                        }}
                        className="p-0.5 rounded hover:bg-slate-700 text-slate-500 hover:text-rose-400 shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                {state.regions.filter((r) => r.id !== '__preview__').length === 0 && (
                  <p className="text-[11px] text-slate-600 text-center py-4">
                    Dibujá sobre el canvas para agregar regiones
                  </p>
                )}
              </div>
            </div>

            {/* Selected region quick-edit */}
            {selectedRegion && selectedRegion.id !== '__preview__' && (
              <div className="p-4 border-t border-slate-800 bg-violet-950/20">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-semibold text-violet-300">Editar Región</span>
                  <button
                    onClick={deleteSelectedRegion}
                    className="text-[10px] text-rose-400 hover:text-rose-300 flex items-center gap-0.5"
                  >
                    <Trash2 className="w-3 h-3" /> Eliminar
                  </button>
                </div>
                <div className="space-y-2 text-[11px] text-slate-400">
                  <div className="flex gap-2">
                    <label className="w-12 shrink-0 pt-1" htmlFor="fld-dir">
                      Dir.
                    </label>
                    <select
                      id="fld-dir"
                      value={selectedRegion.direction}
                      onChange={(e) =>
                        updateSelectedRegion({ direction: e.target.value as MotionDirection })
                      }
                      className="flex-1 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-200 text-[11px] focus:outline-none focus:ring-1 focus:ring-violet-500"
                    >
                      {DIRECTION_OPTIONS.map((d) => (
                        <option key={d.value} value={d.value}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="w-12 shrink-0" htmlFor="fld-int">
                      Int.
                    </label>
                    <input
                      id="fld-int"
                      type="range"
                      min={0.05}
                      max={1}
                      step={0.05}
                      value={selectedRegion.intensity}
                      onChange={(e) => updateSelectedRegion({ intensity: Number(e.target.value) })}
                      className="flex-1 accent-violet-500"
                    />
                    <span className="w-8 text-right font-mono text-violet-400">
                      {Math.round(selectedRegion.intensity * 100)}%
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ── Footer ───────────────────────────────────────────────────────── */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-800 shrink-0 bg-slate-900/40">
          <p className="text-[11px] text-slate-500">
            {state.regions.filter((r) => r.id !== '__preview__').length} región(es) — Las regiones
            se enviarán al Rust sidecar para síntesis de movimiento.
          </p>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold transition-colors"
            >
              Cancelar
            </button>
            <button
              onClick={() => onApply(state.regions.filter((r) => r.id !== '__preview__'))}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              Aplicar al Clip
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default MotionBrush;
