'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Paintbrush,
  Layers,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  Film,
  Sparkles,
  Sliders,
  Maximize2,
  Eye,
  Lock,
} from 'lucide-react';

export interface TrackClip {
  id: string;
  name: string;
  start: number; // segundos
  duration: number; // segundos
  color: string;
}

export interface MotionPoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export function SovereignTimelineAndMotionBrush() {
  // Timeline State
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0); // segundos
  const totalDuration = 15; // 15s max timeline

  const [videoClips, setVideoClips] = useState<TrackClip[]>([
    { id: 'v1', name: 'Intro: Cyberpunk Neon', start: 0, duration: 5, color: 'bg-emerald-500' },
    { id: 'v2', name: 'Scene 2: Particle Wave', start: 5, duration: 6, color: 'bg-emerald-500' },
  ]);

  const [audioClips, setAudioClips] = useState<TrackClip[]>([
    {
      id: 'a1',
      name: 'ADSR Sine Harmonics (44.1kHz)',
      start: 0,
      duration: 11,
      color: 'bg-emerald-600',
    },
  ]);

  const [fxClips, setFxClips] = useState<TrackClip[]>([
    {
      id: 'fx1',
      name: 'Voronoi + FBM Noise Field',
      start: 0,
      duration: 11,
      color: 'bg-emerald-500',
    },
  ]);

  // Motion Brush State
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [motionVectors, setMotionVectors] = useState<MotionPoint[]>([]);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  // Scrubber timer
  useEffect(() => {
    let animId: number;
    if (isPlaying) {
      const startWallTime = performance.now() - currentTime * 1000;
      const tick = () => {
        const elapsed = (performance.now() - startWallTime) / 1000;
        if (elapsed >= totalDuration) {
          setCurrentTime(totalDuration);
          setIsPlaying(false);
        } else {
          setCurrentTime(elapsed);
          animId = requestAnimationFrame(tick);
        }
      };
      animId = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(animId);
  }, [isPlaying]);

  // Canvas Motion Brush Handlers
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    setIsDrawing(true);
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    lastPointRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !lastPointRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const vx = x - lastPointRef.current.x;
    const vy = y - lastPointRef.current.y;

    // Dibujar trazo con dirección
    ctx.strokeStyle = '#06B6D4';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(x, y);
    ctx.stroke();

    // Guardar vector de movimiento para el motor de partículas de Rust
    setMotionVectors((prev) => [...prev.slice(-100), { x, y, vx, vy }]);
    lastPointRef.current = { x, y };
  };

  const handleMouseUp = () => {
    setIsDrawing(false);
    lastPointRef.current = null;
  };

  const clearMotionBrush = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setMotionVectors([]);
  };

  return (
    <div className="space-y-6 pt-4 border-t border-zinc-800">
      {/* ── Motion Brush & Particle Vector Control ──────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="p-5 rounded-2xl bg-zinc-900/60 border border-zinc-800 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-white font-bold text-sm">
              <Paintbrush className="w-4 h-4 text-emerald-400" />
              Motion Brush (Rust Particles)
            </div>
            <button
              onClick={clearMotionBrush}
              className="text-[11px] text-zinc-400 hover:text-white px-2 py-1 rounded bg-zinc-800/80"
            >
              Limpiar
            </button>
          </div>

          <p className="text-xs text-zinc-400">
            Dibuja sobre el canvas para guiar los vectores de velocidad <code>(vx, vy)</code> de las
            partículas del renderizador BSRE.
          </p>

          <div className="p-3 bg-zinc-950/80 rounded-xl border border-zinc-800/80 space-y-2 text-xs">
            <div className="flex justify-between text-zinc-300">
              <span>Vectores guiados:</span>
              <span className="font-mono text-emerald-400 font-bold">
                {motionVectors.length} puntos
              </span>
            </div>
            <div className="flex justify-between text-zinc-300">
              <span>Efecto en pipeline:</span>
              <span className="text-emerald-400 font-semibold">Live Coupling Activo</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 p-5 rounded-2xl bg-zinc-900/60 border border-zinc-800">
          <div className="flex items-center justify-between mb-3 text-xs text-zinc-400">
            <span>Canvas de Control de Flujo Vectorial</span>
            <span className="text-[11px] font-mono text-emerald-400">
              Pinta trazos con el cursor
            </span>
          </div>
          <div className="w-full h-44 bg-zinc-950 rounded-xl border border-zinc-800 relative overflow-hidden flex items-center justify-center">
            <canvas
              ref={canvasRef}
              width={640}
              height={176}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
              className="w-full h-full cursor-crosshair"
            />
            {motionVectors.length === 0 && (
              <div className="absolute pointer-events-none text-zinc-600 text-xs">
                Haz clic y arrastra para definir vectores de aceleración
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Multi-Track Timeline ────────────────────────────────── */}
      <div className="p-6 rounded-xl bg-zinc-900/80 border border-zinc-800/80 space-y-4">
        {/* Timeline Header & Controls */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="p-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-500 text-white transition-colors"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              onClick={() => {
                setIsPlaying(false);
                setCurrentTime(0);
              }}
              className="p-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono text-emerald-400 font-bold bg-zinc-950 px-3 py-1.5 rounded-xl border border-zinc-800">
              {currentTime.toFixed(2)}s / {totalDuration.toFixed(2)}s
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <Layers className="w-4 h-4 text-emerald-400" />
            <span>3 Pistas Sincronizadas</span>
          </div>
        </div>

        {/* Tracks Container */}
        <div className="space-y-2 pt-2 relative">
          {/* Scrubber Playhead Line */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-emerald-500 z-20 pointer-events-none transition-all duration-75"
            style={{ left: `calc(120px + ${(currentTime / totalDuration) * (100 - 15)}%)` }}
          >
            <div className="w-2.5 h-2.5 -ml-1 bg-emerald-500 rounded-full shadow-md shadow-cyan-400/50" />
          </div>

          {/* Track 1: Video */}
          <div className="flex items-center gap-3">
            <div className="w-28 flex items-center gap-2 text-xs text-zinc-300 font-semibold shrink-0">
              <Film className="w-3.5 h-3.5 text-emerald-400" />
              <span>Video (MP4)</span>
            </div>
            <div className="flex-1 h-10 bg-zinc-950 rounded-xl border border-zinc-800/80 relative overflow-hidden flex items-center px-1">
              {videoClips.map((clip) => (
                <div
                  key={clip.id}
                  className={`h-7 rounded-lg ${clip.color} text-white text-[11px] font-medium px-2.5 flex items-center truncate shadow-sm`}
                  style={{ width: `${(clip.duration / totalDuration) * 100}%` }}
                >
                  {clip.name}
                </div>
              ))}
            </div>
          </div>

          {/* Track 2: Audio */}
          <div className="flex items-center gap-3">
            <div className="w-28 flex items-center gap-2 text-xs text-zinc-300 font-semibold shrink-0">
              <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Audio (WAV)</span>
            </div>
            <div className="flex-1 h-10 bg-zinc-950 rounded-xl border border-zinc-800/80 relative overflow-hidden flex items-center px-1">
              {audioClips.map((clip) => (
                <div
                  key={clip.id}
                  className={`h-7 rounded-lg ${clip.color} text-white text-[11px] font-medium px-2.5 flex items-center truncate shadow-sm`}
                  style={{ width: `${(clip.duration / totalDuration) * 100}%` }}
                >
                  {clip.name}
                </div>
              ))}
            </div>
          </div>

          {/* Track 3: Procedural FX */}
          <div className="flex items-center gap-3">
            <div className="w-28 flex items-center gap-2 text-xs text-zinc-300 font-semibold shrink-0">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>FX (Voronoi)</span>
            </div>
            <div className="flex-1 h-10 bg-zinc-950 rounded-xl border border-zinc-800/80 relative overflow-hidden flex items-center px-1">
              {fxClips.map((clip) => (
                <div
                  key={clip.id}
                  className={`h-7 rounded-lg ${clip.color} text-white text-[11px] font-medium px-2.5 flex items-center truncate shadow-sm`}
                  style={{ width: `${(clip.duration / totalDuration) * 100}%` }}
                >
                  {clip.name}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
export default SovereignTimelineAndMotionBrush;
