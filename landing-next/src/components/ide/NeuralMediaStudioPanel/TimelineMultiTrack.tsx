'use client';

/**
 * TimelineMultiTrack — Neural Media Studio Fase 2
 *
 * Editor de línea de tiempo multi-pista drag-and-drop.
 * Soporta pistas de tipo: video, audio, imagen, texto, efecto.
 * Cada clip puede tener regiones de Motion Brush asociadas.
 *
 * Estado 100% en React (client-side). El export final se envía al
 * backend como JSON para que el Rust sidecar componga el video.
 */

import React, {
  useState,
  useRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  forwardRef,
} from 'react';
import {
  Plus,
  Trash2,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ZoomIn,
  ZoomOut,
  Volume2,
  VolumeX,
  Download,
  Wand2,
} from 'lucide-react';
import type { TimelineState, TimelineTrack, TrackClip, TrackKind } from './timeline-types';

// ─── Constants ───────────────────────────────────────────────────────────────

const BASE_PX_PER_SEC = 60; // pixels per second at zoom=1
const TRACK_HEIGHT_PX = 56;
const MIN_CLIP_DURATION = 0.5;

const TRACK_COLORS: Record<TrackKind, string> = {
  video: 'bg-cyan-600',
  audio: 'bg-emerald-600',
  image: 'bg-violet-600',
  text: 'bg-amber-500',
  effect: 'bg-rose-500',
};

const TRACK_KIND_LABELS: Record<TrackKind, string> = {
  video: 'Video',
  audio: 'Audio',
  image: 'Imagen',
  text: 'Texto',
  effect: 'Efecto',
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeClipId() {
  return `clip-${Date.now()}-${crypto.randomUUID().replace(/-/g, '').slice(0, 4)}`;
}

function makeTrackId() {
  return `track-${Date.now()}-${crypto.randomUUID().replace(/-/g, '').slice(0, 4)}`;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.round((sec % 1) * 10);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms}`;
}

// ─── Estado inicial ───────────────────────────────────────────────────────────

/** Estado inicial real: sin clips de ejemplo — el usuario agrega media de la biblioteca. */
const EMPTY_TIMELINE: TimelineState = {
  durationSec: 30,
  playheadSec: 0,
  zoom: 1,
  selectedClipId: null,
  tracks: [],
};

// ─── Sub-components ───────────────────────────────────────────────────────────

interface TrackHeaderProps {
  track: TimelineTrack;
  onToggleLock: () => void;
  onToggleVisible: () => void;
  onDelete: () => void;
  onAddClip: () => void;
}

function TrackHeader({
  track,
  onToggleLock,
  onToggleVisible,
  onDelete,
  onAddClip,
}: TrackHeaderProps) {
  return (
    <div
      className="flex items-center gap-1.5 px-3 border-b border-slate-800 shrink-0"
      style={{ height: TRACK_HEIGHT_PX, width: 180 }}
    >
      {/* Color dot */}
      <div className={`w-2.5 h-2.5 rounded-full ${track.color} shrink-0`} />

      {/* Label */}
      <span className="text-[11px] font-semibold text-slate-200 truncate flex-1">
        {track.label}
      </span>

      {/* Controls */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          title={track.locked ? 'Desbloquear' : 'Bloquear'}
          onClick={onToggleLock}
          className="p-0.5 rounded hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors"
        >
          {track.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
        </button>
        <button
          title={track.visible ? 'Ocultar' : 'Mostrar'}
          onClick={onToggleVisible}
          className="p-0.5 rounded hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors"
        >
          {track.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
        </button>
        <button
          title="Agregar clip"
          onClick={onAddClip}
          className="p-0.5 rounded hover:bg-slate-700 text-slate-400 hover:text-emerald-400 transition-colors"
        >
          <Plus className="w-3 h-3" />
        </button>
        <button
          title="Eliminar pista"
          onClick={onDelete}
          className="p-0.5 rounded hover:bg-slate-700 text-slate-400 hover:text-rose-400 transition-colors"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}

interface ClipBlockProps {
  clip: TrackClip;
  track: TimelineTrack;
  pxPerSec: number;
  isSelected: boolean;
  onSelect: () => void;
  onDragEnd: (newStartSec: number) => void;
  onResizeEnd: (newDurationSec: number) => void;
  onDelete: () => void;
}

function ClipBlock({
  clip,
  track,
  pxPerSec,
  isSelected,
  onSelect,
  onDragEnd,
  onResizeEnd,
  onDelete,
}: ClipBlockProps) {
  const dragRef = useRef<{ startX: number; startSec: number } | null>(null);
  const resizeRef = useRef<{ startX: number; startDuration: number } | null>(null);

  const left = clip.startSec * pxPerSec;
  const width = Math.max(clip.durationSec * pxPerSec, 20);

  // ── Drag (move clip horizontally) ──────────────────────────────────────────
  const handleDragMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (track.locked) return;
      e.stopPropagation();
      onSelect();
      dragRef.current = { startX: e.clientX, startSec: clip.startSec };

      const onMove = (me: MouseEvent) => {
        if (!dragRef.current) return;
        const deltaSec = (me.clientX - dragRef.current.startX) / pxPerSec;
        const newStart = Math.max(0, dragRef.current.startSec + deltaSec);
        onDragEnd(newStart);
      };
      const onUp = () => {
        dragRef.current = null;
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [track.locked, clip.startSec, pxPerSec, onSelect, onDragEnd]
  );

  // ── Resize (right edge) ────────────────────────────────────────────────────
  const handleResizeMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (track.locked) return;
      e.stopPropagation();
      resizeRef.current = { startX: e.clientX, startDuration: clip.durationSec };

      const onMove = (me: MouseEvent) => {
        if (!resizeRef.current) return;
        const deltaSec = (me.clientX - resizeRef.current.startX) / pxPerSec;
        const newDur = Math.max(MIN_CLIP_DURATION, resizeRef.current.startDuration + deltaSec);
        onResizeEnd(newDur);
      };
      const onUp = () => {
        resizeRef.current = null;
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [track.locked, clip.durationSec, pxPerSec, onResizeEnd]
  );

  const hasMotionBrush = (clip.motionBrushMask?.length ?? 0) > 0;

  return (
    <div
      className={`
        absolute top-1 bottom-1 rounded-md cursor-grab active:cursor-grabbing
        select-none overflow-hidden border
        ${track.color} bg-opacity-80
        ${isSelected ? 'ring-2 ring-white/70 border-white/50' : 'border-transparent'}
        ${track.visible ? 'opacity-100' : 'opacity-30'}
        transition-opacity
      `}
      style={{ left, width }}
      onMouseDown={handleDragMouseDown}
      onClick={onSelect}
    >
      {/* Clip label */}
      <div className="flex items-center justify-between px-2 py-1 h-full">
        <span className="text-[10px] font-semibold text-white truncate flex-1">{clip.label}</span>
        <div className="flex items-center gap-1 shrink-0">
          {hasMotionBrush && (
            <span title="Motion Brush aplicado">
              <Wand2 className="w-2.5 h-2.5 text-yellow-300" />
            </span>
          )}
          {isSelected && (
            <button
              title="Eliminar clip"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              className="p-0.5 rounded hover:bg-black/30 text-white/70 hover:text-white"
            >
              <Trash2 className="w-2.5 h-2.5" />
            </button>
          )}
        </div>
      </div>

      {/* Resize handle (right edge) */}
      <div
        className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/20"
        onMouseDown={handleResizeMouseDown}
      />
    </div>
  );
}

// ─── Ruler ─────────────────────────────────────────────────────────────────

function TimelineRuler({ durationSec, pxPerSec }: { durationSec: number; pxPerSec: number }) {
  const tickInterval = pxPerSec >= 120 ? 1 : pxPerSec >= 60 ? 2 : pxPerSec >= 30 ? 5 : 10;
  const ticks: number[] = [];
  for (let t = 0; t <= durationSec; t += tickInterval) ticks.push(t);

  return (
    <div
      className="relative h-6 border-b border-slate-700 bg-slate-950/60 shrink-0"
      style={{ width: durationSec * pxPerSec }}
    >
      {ticks.map((t) => (
        <div
          key={t}
          className="absolute top-0 flex flex-col items-center"
          style={{ left: t * pxPerSec }}
        >
          <div className="w-px h-2.5 bg-slate-600" />
          <span className="text-[9px] text-slate-500 mt-0.5 select-none">{formatTime(t)}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Main component ────────────────────────────────────────────────────────

export interface TimelineMultiTrackProps {
  /** Called with updated timeline JSON when user clicks Export */
  onExport?: (timeline: TimelineState) => void;
  /** Called when user wants to open Motion Brush for a clip */
  onOpenMotionBrush?: (clip: TrackClip, track: TimelineTrack) => void;
  /** Estado inicial (proyecto cargado). Para recargar usar `key` remount. */
  initialTimeline?: TimelineState;
  /** Notifica cada cambio del estado (para guardar/renderizar sin exportar). */
  onTimelineChange?: (timeline: TimelineState) => void;
}

/** Asset de la biblioteca listo para convertirse en clip. */
export interface LibraryAssetRef {
  id: string;
  kind: 'image' | 'video' | 'audio' | 'thumbnail' | 'other';
  name: string;
  /** Signed URL para preview del clip. */
  url?: string;
  durationSec?: number;
}

export interface TimelineMultiTrackHandle {
  /** Agrega un clip de media en el playhead (crea la pista si no existe). */
  addMediaClip: (asset: LibraryAssetRef) => void;
  /** Agrega un clip de texto en el playhead. */
  addTextClip: (text: string) => void;
}

const TRACK_KIND_FOR_ASSET: Record<LibraryAssetRef['kind'], TrackKind | null> = {
  image: 'image',
  video: 'video',
  audio: 'audio',
  thumbnail: 'image',
  other: null,
};

export const TimelineMultiTrack = forwardRef<TimelineMultiTrackHandle, TimelineMultiTrackProps>(
  function TimelineMultiTrack(
    { onExport, onOpenMotionBrush, initialTimeline, onTimelineChange },
    ref
  ) {
    const [timeline, setTimeline] = useState<TimelineState>(initialTimeline ?? EMPTY_TIMELINE);
    const [playing, setPlaying] = useState(false);
    const playIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const scrollRef = useRef<HTMLDivElement>(null);

    const pxPerSec = BASE_PX_PER_SEC * timeline.zoom;

    // ── Playback ───────────────────────────────────────────────────────────────
    const togglePlay = useCallback(() => {
      if (playing) {
        if (playIntervalRef.current) clearInterval(playIntervalRef.current);
        setPlaying(false);
      } else {
        setPlaying(true);
        playIntervalRef.current = setInterval(() => {
          setTimeline((prev) => {
            const next = prev.playheadSec + 0.1;
            if (next >= prev.durationSec) {
              clearInterval(playIntervalRef.current!);
              setPlaying(false);
              return { ...prev, playheadSec: 0 };
            }
            return { ...prev, playheadSec: next };
          });
        }, 100);
      }
    }, [playing]);

    const seekTo = useCallback((sec: number) => {
      setTimeline((prev) => ({ ...prev, playheadSec: clamp(sec, 0, prev.durationSec) }));
    }, []);

    // ── Notificar cambios al padre (save/render sin export manual) ────────────
    const onTimelineChangeRef = useRef(onTimelineChange);
    onTimelineChangeRef.current = onTimelineChange;
    useEffect(() => {
      onTimelineChangeRef.current?.(timeline);
    }, [timeline]);

    // ── API imperativa: agregar clips desde la biblioteca / texto ─────────────
    const addClipAtPlayhead = useCallback(
      (kind: TrackKind, build: (startSec: number, durationSec: number) => Partial<TrackClip>) => {
        setTimeline((prev) => {
          const startSec = clamp(
            prev.playheadSec,
            0,
            Math.max(0, prev.durationSec - MIN_CLIP_DURATION)
          );
          const maxDur = Math.max(MIN_CLIP_DURATION, prev.durationSec - startSec);
          const patch = build(startSec, maxDur);

          let tracks = prev.tracks;
          let track = tracks.find((t) => t.kind === kind && !t.locked);
          if (!track) {
            track = {
              id: makeTrackId(),
              label: `${TRACK_KIND_LABELS[kind]} ${tracks.filter((t) => t.kind === kind).length + 1}`,
              kind,
              color: TRACK_COLORS[kind],
              locked: false,
              visible: true,
              clips: [],
            };
            tracks = [...tracks, track];
          }
          const newClip: TrackClip = {
            id: makeClipId(),
            label: patch.label || TRACK_KIND_LABELS[kind],
            startSec,
            durationSec: Number(patch.durationSec) || 4,
            ...patch,
          };
          newClip.durationSec = clamp(newClip.durationSec, MIN_CLIP_DURATION, maxDur);
          return {
            ...prev,
            tracks: tracks.map((t) =>
              t.id === track!.id ? { ...t, clips: [...t.clips, newClip] } : t
            ),
            selectedClipId: newClip.id,
          };
        });
      },
      []
    );

    useImperativeHandle(ref, () => ({
      addMediaClip: (asset: LibraryAssetRef) => {
        const kind = TRACK_KIND_FOR_ASSET[asset.kind];
        if (!kind) return;
        const name = asset.name || 'Asset';
        addClipAtPlayhead(kind, (_start, maxDur) => ({
          label: name,
          assetId: asset.id,
          mediaUrl: asset.url,
          durationSec: clamp(asset.durationSec ?? 4, MIN_CLIP_DURATION, maxDur),
          ...(kind === 'audio' || kind === 'video' ? { volume: 1 } : {}),
        }));
      },
      addTextClip: (text: string) => {
        addClipAtPlayhead('text', () => ({
          label: text.slice(0, 24) || 'Texto',
          text,
          durationSec: 3,
        }));
      },
    }));

    // ── Track mutations ────────────────────────────────────────────────────────
    const addTrack = useCallback((kind: TrackKind) => {
      setTimeline((prev) => ({
        ...prev,
        tracks: [
          ...prev.tracks,
          {
            id: makeTrackId(),
            label: `${TRACK_KIND_LABELS[kind]} ${prev.tracks.filter((t) => t.kind === kind).length + 1}`,
            kind,
            color: TRACK_COLORS[kind],
            locked: false,
            visible: true,
            clips: [],
          },
        ],
      }));
    }, []);

    const deleteTrack = useCallback((trackId: string) => {
      setTimeline((prev) => ({ ...prev, tracks: prev.tracks.filter((t) => t.id !== trackId) }));
    }, []);

    const toggleTrackLock = useCallback((trackId: string) => {
      setTimeline((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) => (t.id === trackId ? { ...t, locked: !t.locked } : t)),
      }));
    }, []);

    const toggleTrackVisible = useCallback((trackId: string) => {
      setTimeline((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) => (t.id === trackId ? { ...t, visible: !t.visible } : t)),
      }));
    }, []);

    const addClipToTrack = useCallback((trackId: string) => {
      setTimeline((prev) => {
        const track = prev.tracks.find((t) => t.id === trackId);
        if (!track || track.locked) return prev;
        // Place new clip after last clip in track
        const lastEnd = track.clips.reduce(
          (max, c) => Math.max(max, c.startSec + c.durationSec),
          0
        );
        const startSec = Math.min(lastEnd, prev.durationSec - 2);
        const newClip: TrackClip = {
          id: makeClipId(),
          label: `Clip ${track.clips.length + 1}`,
          startSec,
          durationSec: Math.min(4, prev.durationSec - startSec),
        };
        return {
          ...prev,
          tracks: prev.tracks.map((t) =>
            t.id === trackId ? { ...t, clips: [...t.clips, newClip] } : t
          ),
          selectedClipId: newClip.id,
        };
      });
    }, []);

    const deleteClip = useCallback((trackId: string, clipId: string) => {
      setTimeline((prev) => ({
        ...prev,
        selectedClipId: prev.selectedClipId === clipId ? null : prev.selectedClipId,
        tracks: prev.tracks.map((t) =>
          t.id === trackId ? { ...t, clips: t.clips.filter((c) => c.id !== clipId) } : t
        ),
      }));
    }, []);

    const updateClipStart = useCallback((trackId: string, clipId: string, startSec: number) => {
      setTimeline((prev) => ({
        ...prev,
        tracks: prev.tracks.map((t) =>
          t.id === trackId
            ? { ...t, clips: t.clips.map((c) => (c.id === clipId ? { ...c, startSec } : c)) }
            : t
        ),
      }));
    }, []);

    const updateClipDuration = useCallback(
      (trackId: string, clipId: string, durationSec: number) => {
        setTimeline((prev) => ({
          ...prev,
          tracks: prev.tracks.map((t) =>
            t.id === trackId
              ? { ...t, clips: t.clips.map((c) => (c.id === clipId ? { ...c, durationSec } : c)) }
              : t
          ),
        }));
      },
      []
    );

    const selectClip = useCallback((clipId: string) => {
      setTimeline((prev) => ({ ...prev, selectedClipId: clipId }));
    }, []);

    // ── Ruler click → seek ────────────────────────────────────────────────────
    const handleRulerClick = useCallback(
      (e: React.MouseEvent<HTMLDivElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const relX = e.clientX - rect.left + (scrollRef.current?.scrollLeft ?? 0);
        seekTo(relX / pxPerSec);
      },
      [pxPerSec, seekTo]
    );

    // ── Selected clip info ─────────────────────────────────────────────────────
    const selectedClipInfo = timeline.selectedClipId
      ? (() => {
          for (const t of timeline.tracks) {
            const c = t.clips.find((cl) => cl.id === timeline.selectedClipId);
            if (c) return { track: t, clip: c };
          }
          return null;
        })()
      : null;

    return (
      <div className="flex flex-col h-full bg-[#0B0F19] text-slate-200 select-none">
        {/* ── Toolbar ──────────────────────────────────────────────────────────── */}
        <div className="flex items-center gap-2 px-4 py-2 border-b border-slate-800 shrink-0 flex-wrap">
          {/* Playback controls */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => seekTo(0)}
              title="Al inicio"
              className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              onClick={togglePlay}
              title={playing ? 'Pausa' : 'Reproducir'}
              className="p-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white transition-colors"
            >
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              onClick={() => seekTo(timeline.durationSec)}
              title="Al final"
              className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          {/* Timecode */}
          <span className="font-mono text-xs text-cyan-400 bg-slate-900 px-2 py-1 rounded">
            {formatTime(timeline.playheadSec)} / {formatTime(timeline.durationSec)}
          </span>

          {/* Zoom */}
          <div className="flex items-center gap-1 ml-2">
            <button
              title="Zoom out"
              onClick={() => setTimeline((p) => ({ ...p, zoom: clamp(p.zoom / 1.5, 0.25, 8) }))}
              className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-[11px] text-slate-400 w-10 text-center">
              {Math.round(timeline.zoom * 100)}%
            </span>
            <button
              title="Zoom in"
              onClick={() => setTimeline((p) => ({ ...p, zoom: clamp(p.zoom * 1.5, 0.25, 8) }))}
              className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          {/* Duration input */}
          <div className="flex items-center gap-1 ml-2">
            <span className="text-[11px] text-slate-500">Duración:</span>
            <input
              type="number"
              min={5}
              max={300}
              value={timeline.durationSec}
              onChange={(e) => setTimeline((p) => ({ ...p, durationSec: Number(e.target.value) }))}
              className="w-16 text-xs bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500"
            />
            <span className="text-[11px] text-slate-500">s</span>
          </div>

          {/* Add Track dropdown */}
          <AddTrackMenu onAdd={addTrack} />

          {/* Motion Brush button (enabled if clip selected) */}
          <button
            title="Abrir Motion Brush para el clip seleccionado"
            disabled={!selectedClipInfo}
            onClick={() => {
              if (selectedClipInfo && onOpenMotionBrush) {
                onOpenMotionBrush(selectedClipInfo.clip, selectedClipInfo.track);
              }
            }}
            className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-700 hover:bg-violet-600 text-white text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <Wand2 className="w-3.5 h-3.5" />
            Motion Brush
          </button>

          {/* Export */}
          <button
            title="Exportar timeline como JSON"
            onClick={() => onExport?.(timeline)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar
          </button>
        </div>

        {/* ── Main editor area ──────────────────────────────────────────────────── */}
        <div className="flex flex-1 overflow-hidden">
          {/* Track headers (fixed left column) */}
          <div
            className="flex flex-col shrink-0 border-r border-slate-800 overflow-y-auto"
            style={{ width: 180 }}
          >
            {/* Ruler spacer */}
            <div className="h-6 border-b border-slate-700 bg-slate-950/60 shrink-0" />
            {timeline.tracks.map((track) => (
              <TrackHeader
                key={track.id}
                track={track}
                onToggleLock={() => toggleTrackLock(track.id)}
                onToggleVisible={() => toggleTrackVisible(track.id)}
                onDelete={() => deleteTrack(track.id)}
                onAddClip={() => addClipToTrack(track.id)}
              />
            ))}
          </div>

          {/* Scrollable timeline canvas */}
          <div ref={scrollRef} className="flex-1 overflow-auto">
            <div style={{ width: timeline.durationSec * pxPerSec, minWidth: '100%' }}>
              {/* Ruler */}
              <div onClick={handleRulerClick} className="cursor-crosshair relative">
                <TimelineRuler durationSec={timeline.durationSec} pxPerSec={pxPerSec} />
                {/* Playhead on ruler */}
                <div
                  className="absolute top-0 bottom-0 w-px bg-cyan-400 pointer-events-none"
                  style={{ left: timeline.playheadSec * pxPerSec }}
                />
              </div>

              {/* Tracks */}
              {timeline.tracks.map((track) => (
                <div
                  key={track.id}
                  className="relative border-b border-slate-800/70 bg-slate-900/20"
                  style={{ height: TRACK_HEIGHT_PX, width: timeline.durationSec * pxPerSec }}
                  onClick={() => setTimeline((p) => ({ ...p, selectedClipId: null }))}
                >
                  {/* Track grid lines every 5s */}
                  {Array.from(
                    { length: Math.floor(timeline.durationSec / 5) + 1 },
                    (_, i) => i * 5
                  ).map((t) => (
                    <div
                      key={t}
                      className="absolute top-0 bottom-0 w-px bg-slate-800/40"
                      style={{ left: t * pxPerSec }}
                    />
                  ))}

                  {/* Clips */}
                  {track.clips.map((clip) => (
                    <ClipBlock
                      key={clip.id}
                      clip={clip}
                      track={track}
                      pxPerSec={pxPerSec}
                      isSelected={timeline.selectedClipId === clip.id}
                      onSelect={() => selectClip(clip.id)}
                      onDragEnd={(s) => updateClipStart(track.id, clip.id, s)}
                      onResizeEnd={(d) => updateClipDuration(track.id, clip.id, d)}
                      onDelete={() => deleteClip(track.id, clip.id)}
                    />
                  ))}

                  {/* Playhead line */}
                  <div
                    className="absolute top-0 bottom-0 w-px bg-cyan-400/70 pointer-events-none"
                    style={{ left: timeline.playheadSec * pxPerSec }}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Clip Inspector ────────────────────────────────────────────────────── */}
        {selectedClipInfo && (
          <ClipInspector
            clip={selectedClipInfo.clip}
            track={selectedClipInfo.track}
            onOpenMotionBrush={() =>
              onOpenMotionBrush?.(selectedClipInfo.clip, selectedClipInfo.track)
            }
            onChange={(updates) => {
              setTimeline((prev) => ({
                ...prev,
                tracks: prev.tracks.map((t) =>
                  t.id === selectedClipInfo.track.id
                    ? {
                        ...t,
                        clips: t.clips.map((c) =>
                          c.id === selectedClipInfo.clip.id ? { ...c, ...updates } : c
                        ),
                      }
                    : t
                ),
              }));
            }}
          />
        )}
      </div>
    );
  }
);

// ─── Add Track Menu ────────────────────────────────────────────────────────

function AddTrackMenu({ onAdd }: { onAdd: (kind: TrackKind) => void }) {
  const [open, setOpen] = useState(false);
  const kinds: TrackKind[] = ['video', 'audio', 'image', 'text', 'effect'];

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold transition-colors"
      >
        <Plus className="w-3.5 h-3.5" />
        Agregar Pista
        <ChevronDown className="w-3 h-3 ml-0.5" />
      </button>
      {open && (
        <div className="absolute top-full left-0 mt-1 z-20 bg-slate-800 border border-slate-700 rounded-lg shadow-xl overflow-hidden">
          {kinds.map((k) => (
            <button
              key={k}
              onClick={() => {
                onAdd(k);
                setOpen(false);
              }}
              className="flex items-center gap-2 w-full px-4 py-2 text-xs hover:bg-slate-700 text-slate-200 transition-colors"
            >
              <div className={`w-2 h-2 rounded-full ${TRACK_COLORS[k]}`} />
              {TRACK_KIND_LABELS[k]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Clip Inspector ────────────────────────────────────────────────────────

interface ClipInspectorProps {
  clip: TrackClip;
  track: TimelineTrack;
  onChange: (updates: Partial<TrackClip>) => void;
  onOpenMotionBrush: () => void;
}

function ClipInspector({ clip, track, onChange, onOpenMotionBrush }: ClipInspectorProps) {
  return (
    <div className="border-t border-slate-800 bg-slate-950/80 px-4 py-3 shrink-0">
      <div className="flex items-center gap-4 flex-wrap">
        {/* Track badge */}
        <div className="flex items-center gap-1.5">
          <div className={`w-2 h-2 rounded-full ${track.color}`} />
          <span className="text-[11px] text-slate-400 uppercase font-mono">{track.kind}</span>
        </div>

        {/* Label */}
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-slate-500">Nombre:</span>
          <input
            value={clip.label}
            onChange={(e) => onChange({ label: e.target.value })}
            className="text-xs bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 w-32"
          />
        </div>

        {/* Texto (pistas text) */}
        {track.kind === 'text' && (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-500">Texto:</span>
            <input
              value={clip.text ?? ''}
              onChange={(e) => onChange({ text: e.target.value })}
              placeholder="Texto a renderizar"
              className="text-xs bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 w-48"
            />
          </div>
        )}

        {/* Start */}
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-slate-500">Inicio:</span>
          <input
            type="number"
            min={0}
            step={0.1}
            value={clip.startSec.toFixed(1)}
            onChange={(e) => onChange({ startSec: Math.max(0, Number(e.target.value)) })}
            className="text-xs bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 w-20"
          />
          <span className="text-[11px] text-slate-500">s</span>
        </div>

        {/* Duration */}
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-slate-500">Duración:</span>
          <input
            type="number"
            min={0.5}
            step={0.1}
            value={clip.durationSec.toFixed(1)}
            onChange={(e) => onChange({ durationSec: Math.max(0.5, Number(e.target.value)) })}
            className="text-xs bg-slate-900 border border-slate-700 rounded px-2 py-0.5 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 w-20"
          />
          <span className="text-[11px] text-slate-500">s</span>
        </div>

        {/* Volume (audio / video tracks) */}
        {(track.kind === 'audio' || track.kind === 'video') && (
          <div className="flex items-center gap-1.5">
            {(clip.volume ?? 1) > 0 ? (
              <Volume2 className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
            )}
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={clip.volume ?? 1}
              onChange={(e) => onChange({ volume: Number(e.target.value) })}
              className="w-24 accent-cyan-500"
            />
            <span className="text-[11px] text-slate-400 w-8">
              {Math.round((clip.volume ?? 1) * 100)}%
            </span>
          </div>
        )}

        {/* Opacity (pistas visuales) */}
        {(track.kind === 'video' || track.kind === 'image') && (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-500">Opacidad:</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={clip.opacity ?? 1}
              onChange={(e) => onChange({ opacity: Number(e.target.value) })}
              className="w-20 accent-cyan-500"
            />
            <span className="text-[11px] text-slate-400 w-8">
              {Math.round((clip.opacity ?? 1) * 100)}%
            </span>
          </div>
        )}

        {/* Fades (video/image/audio) */}
        {(track.kind === 'video' || track.kind === 'image' || track.kind === 'audio') && (
          <>
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-slate-500">Fade in:</span>
              <input
                type="number"
                min={0}
                max={10}
                step={0.1}
                value={clip.fadeInSec ?? 0}
                onChange={(e) => onChange({ fadeInSec: Math.max(0, Number(e.target.value)) })}
                className="text-xs bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 w-14"
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-slate-500">Fade out:</span>
              <input
                type="number"
                min={0}
                max={10}
                step={0.1}
                value={clip.fadeOutSec ?? 0}
                onChange={(e) => onChange({ fadeOutSec: Math.max(0, Number(e.target.value)) })}
                className="text-xs bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 w-14"
              />
            </div>
          </>
        )}

        {/* Transición de entrada (pistas visuales) */}
        {(track.kind === 'video' || track.kind === 'image') && (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-500">Transición:</span>
            <select
              value={clip.transitionIn ?? 'none'}
              onChange={(e) =>
                onChange({ transitionIn: e.target.value as TrackClip['transitionIn'] })
              }
              className="text-xs bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-slate-200 focus:outline-none"
            >
              <option value="none">Ninguna</option>
              <option value="fade">Fade</option>
              <option value="slide-left">Slide ←</option>
              <option value="slide-right">Slide →</option>
              <option value="slide-up">Slide ↑</option>
              <option value="slide-down">Slide ↓</option>
            </select>
            {(clip.transitionIn ?? 'none') !== 'none' && (
              <input
                type="number"
                min={0.1}
                max={10}
                step={0.1}
                value={clip.transitionSec ?? 0.5}
                onChange={(e) => onChange({ transitionSec: Math.max(0.1, Number(e.target.value)) })}
                title="Duración transición (s)"
                className="text-xs bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 w-14"
              />
            )}
          </div>
        )}

        {/* Estilo de texto (pistas text) */}
        {track.kind === 'text' && (
          <>
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-slate-500">Tamaño:</span>
              <input
                type="number"
                min={8}
                max={400}
                step={4}
                value={clip.fontSize ?? 56}
                onChange={(e) => onChange({ fontSize: Math.max(8, Number(e.target.value)) })}
                className="text-xs bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-slate-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 w-16"
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[11px] text-slate-500">Posición:</span>
              <select
                value={clip.textPosition ?? 'top'}
                onChange={(e) =>
                  onChange({ textPosition: e.target.value as TrackClip['textPosition'] })
                }
                className="text-xs bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-slate-200 focus:outline-none"
              >
                <option value="top">Arriba</option>
                <option value="center">Centro</option>
                <option value="bottom">Abajo</option>
              </select>
            </div>
          </>
        )}

        {/* Motion Brush badge / button */}
        <button
          onClick={onOpenMotionBrush}
          className="ml-auto flex items-center gap-1.5 px-3 py-1 rounded-lg bg-violet-700/80 hover:bg-violet-600 text-white text-xs font-semibold transition-colors"
        >
          <Wand2 className="w-3 h-3" />
          {(clip.motionBrushMask?.length ?? 0) > 0
            ? `Motion Brush (${clip.motionBrushMask!.length} región${clip.motionBrushMask!.length !== 1 ? 'es' : ''})`
            : 'Pintar Motion Brush'}
        </button>
      </div>
    </div>
  );
}

export default TimelineMultiTrack;
