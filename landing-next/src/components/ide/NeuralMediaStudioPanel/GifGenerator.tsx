'use client';

import { useState, useRef, useEffect } from 'react';

interface GifGeneratorProps {
  onGifGenerated?: (gifData: string) => void;
  className?: string;
}

interface GifGenerationState {
  isRecording: boolean;
  isProcessing: boolean;
  duration: number;
  fps: number;
  width: number;
  height: number;
  quality: 'low' | 'medium' | 'high';
  effect: string;
  frames: string[];
  result: string | null;
  error: string | null;
}

export function GifGenerator({ onGifGenerated, className = '' }: GifGeneratorProps) {
  const [state, setState] = useState<GifGenerationState>({
    isRecording: false,
    isProcessing: false,
    duration: 5,
    fps: 10,
    width: 640,
    height: 480,
    quality: 'medium',
    effect: 'none',
    frames: [],
    result: null,
    error: null,
  });

  const wsRef = useRef<WebSocket | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // Conectar WebSocket para screen capture (sidecar monolito :8080).
    // NEXT_PUBLIC_RUST_SIDECAR_URL suele venir como http(s):// — WebSocket
    // exige ws(s)://, así que normalizamos el esquema.
    const sidecarHttp =
      process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080';
    const wsBase = sidecarHttp.replace(/^http/, 'ws');
    const ws = new WebSocket(`${wsBase}/api/v1/screen/stream`);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('Screen capture WebSocket connected');
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'gif_recording_stopped' && state.isRecording) {
        setState((prev) => ({
          ...prev,
          frames: data.frames,
          isRecording: false,
        }));
      }
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
      setState((prev) => ({ ...prev, error: 'Error de conexión WebSocket' }));
    };

    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, []);

  const startRecording = () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setState((prev) => ({ ...prev, error: 'WebSocket no conectado' }));
      return;
    }

    wsRef.current.send(
      JSON.stringify({
        action: 'start_gif_recording',
        fps: state.fps,
      })
    );

    setState((prev) => ({
      ...prev,
      isRecording: true,
      frames: [],
      error: null,
    }));

    // Timer para duración
    timerRef.current = setInterval(() => {
      setState((prev) => {
        const newDuration = prev.duration + 1;
        if (newDuration >= 30) {
          stopRecording();
          return prev;
        }
        return { ...prev, duration: newDuration };
      });
    }, 1000);
  };

  const stopRecording = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ action: 'stop_gif_recording' }));
    }

    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    setState((prev) => ({ ...prev, isRecording: false }));
  };

  const generateGif = async () => {
    if (state.frames.length === 0) {
      setState((prev) => ({ ...prev, error: 'No hay frames para generar GIF' }));
      return;
    }

    setState((prev) => ({ ...prev, isProcessing: true, error: null }));

    try {
      const response = await fetch('/api/v1/gif/generate-from-frames', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          frames: state.frames,
          duration_seconds: state.duration,
          fps: state.fps,
          width: state.width,
          height: state.height,
          quality: state.quality,
          include_captions: false,
          effects: state.effect !== 'none' ? [state.effect] : [],
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Error al generar GIF');
      }

      const gifBase64 = `data:image/gif;base64,${btoa(
        String.fromCharCode(...new Uint8Array(data.result.gif_bytes))
      )}`;

      setState((prev) => ({
        ...prev,
        result: gifBase64,
        isProcessing: false,
      }));

      if (onGifGenerated) {
        onGifGenerated(gifBase64);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Error desconocido';
      setState((prev) => ({ ...prev, error: errorMessage, isProcessing: false }));
    }
  };

  const downloadGif = () => {
    if (!state.result) return;

    const link = document.createElement('a');
    link.href = state.result;
    link.download = `explanation-${Date.now()}.gif`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className={`space-y-6 ${className}`}>
      <div className="rounded-lg bg-slate-900 p-6">
        <h3 className="text-lg font-semibold text-slate-100 mb-4">GIF Explicativo</h3>

        {/* Settings */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 mb-6">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">
              Duración (segundos)
            </label>
            <input
              type="number"
              min="1"
              max="30"
              value={state.duration}
              onChange={(e) =>
                setState((prev) => ({ ...prev, duration: parseInt(e.target.value) || 5 }))
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-slate-100"
              disabled={state.isRecording}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">FPS</label>
            <select
              value={state.fps}
              onChange={(e) => setState((prev) => ({ ...prev, fps: parseInt(e.target.value) }))}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-slate-100"
              disabled={state.isRecording}
            >
              <option value={5}>5 FPS</option>
              <option value={10}>10 FPS</option>
              <option value={15}>15 FPS</option>
              <option value={20}>20 FPS</option>
              <option value={30}>30 FPS</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Calidad</label>
            <select
              value={state.quality}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  quality: e.target.value as 'low' | 'medium' | 'high',
                }))
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-slate-100"
              disabled={state.isRecording}
            >
              <option value="low">Baja (más compresión)</option>
              <option value="medium">Media</option>
              <option value="high">Alta (mejor calidad)</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Efecto</label>
            <select
              value={state.effect}
              onChange={(e) => setState((prev) => ({ ...prev, effect: e.target.value }))}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-slate-100"
              disabled={state.isRecording}
            >
              <option value="none">Ninguno</option>
              <option value="grayscale">Escala de grises</option>
              <option value="sepia">Sepia</option>
              <option value="blur">Blur</option>
              <option value="invert">Invertir colores</option>
            </select>
          </div>
        </div>

        {/* Recording Controls */}
        <div className="flex items-center gap-4 mb-6">
          <button
            onClick={state.isRecording ? stopRecording : startRecording}
            disabled={state.isProcessing}
            className={`
              flex-1 rounded-lg px-6 py-3 font-medium text-white transition-colors
              ${state.isRecording ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'}
              ${state.isProcessing ? 'opacity-50 cursor-not-allowed' : ''}
            `}
          >
            {state.isRecording ? (
              <span className="flex items-center justify-center gap-2">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                <span>Detener Grabación</span>
              </span>
            ) : (
              'Iniciar Grabación de Pantalla'
            )}
          </button>

          {state.isRecording && (
            <span className="text-sm font-mono text-red-400">
              {Math.floor(state.duration / 60)
                .toString()
                .padStart(2, '0')}
              :{(state.duration % 60).toString().padStart(2, '0')}
            </span>
          )}
        </div>

        {/* Generate Button */}
        <button
          onClick={generateGif}
          disabled={state.frames.length === 0 || state.isProcessing}
          className={`
            w-full rounded-lg px-6 py-3 font-medium text-white transition-colors
            ${
              state.frames.length === 0 || state.isProcessing
                ? 'bg-slate-700 cursor-not-allowed'
                : 'bg-green-600 hover:bg-green-700'
            }
          `}
        >
          {state.isProcessing ? (
            <span className="flex items-center justify-center gap-2">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              <span>Generando GIF...</span>
            </span>
          ) : (
            `Generar GIF (${state.frames.length} frames)`
          )}
        </button>

        {/* Error */}
        {state.error && (
          <div className="mt-4 rounded-lg bg-red-900/20 px-4 py-3 text-sm text-red-400">
            {state.error}
          </div>
        )}
      </div>

      {/* Result Preview */}
      {state.result && (
        <div className="rounded-lg bg-slate-900 p-6">
          <h3 className="text-lg font-semibold text-slate-100 mb-4">GIF Generado</h3>
          <div className="aspect-video w-full overflow-hidden rounded-lg border border-slate-700 bg-slate-800 mb-4">
            <img src={state.result} alt="Generated GIF" className="h-full w-full object-contain" />
          </div>
          <button
            onClick={downloadGif}
            className="w-full rounded-lg px-6 py-3 font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors"
          >
            Descargar GIF
          </button>
        </div>
      )}
    </div>
  );
}

export default GifGenerator;
