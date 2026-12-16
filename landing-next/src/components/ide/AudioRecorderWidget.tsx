'use client';

import { useState, useEffect, useCallback } from 'react';

interface RecordingSession {
  id: string;
  started_at: string;
  sample_rate: number;
  channels: number;
  file_path: string;
}

type RecorderState = 'idle' | 'recording' | 'stopping';

const MEDIA_SIDECAR_URL = process.env.NEXT_PUBLIC_MEDIA_SIDECAR_URL || 'http://127.0.0.1:8083';
const SIDECAR_API_KEY = process.env.NEXT_PUBLIC_SIDECAR_API_KEY || '';

export default function AudioRecorderWidget() {
  const [state, setState] = useState<RecorderState>('idle');
  const [session, setSession] = useState<RecordingSession | null>(null);
  const [recordings, setRecordings] = useState<RecordingSession[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);

  const fetchRecordings = useCallback(async () => {
    try {
      const res = await fetch(`${MEDIA_SIDECAR_URL}/api/v1/audio/record/list`, {
        headers: SIDECAR_API_KEY ? { 'x-sidecar-key': SIDECAR_API_KEY } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setRecordings(data);
      }
    } catch (e) {
      console.error('Failed to fetch recordings:', e);
    }
  }, []);

  useEffect(() => {
    fetchRecordings();
  }, [fetchRecordings]);

  useEffect(() => {
    if (state === 'recording' && session) {
      const interval = setInterval(() => {
        setElapsed((prev) => prev + 1);
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [state, session]);

  const startRecording = async () => {
    setError(null);
    try {
      const res = await fetch(`${MEDIA_SIDECAR_URL}/api/v1/audio/record/start`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(SIDECAR_API_KEY && { 'x-sidecar-key': SIDECAR_API_KEY }),
        },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        const err = await res.text();
        throw new Error(`HTTP ${res.status}: ${err}`);
      }
      const data = await res.json();
      setSession(data);
      setState('recording');
      setElapsed(0);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to start recording');
    }
  };

  const stopRecording = async () => {
    if (!session) return;
    setState('stopping');
    setError(null);
    try {
      const res = await fetch(`${MEDIA_SIDECAR_URL}/api/v1/audio/record/stop/${session.id}`, {
        method: 'POST',
        headers: SIDECAR_API_KEY ? { 'x-sidecar-key': SIDECAR_API_KEY } : {},
      });
      if (!res.ok) {
        const err = await res.text();
        throw new Error(`HTTP ${res.status}: ${err}`);
      }
      const data = await res.json();
      setSession(data);
      setState('idle');
      await fetchRecordings();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to stop recording');
      setState('recording');
    }
  };

  const downloadRecording = (id: string) => {
    window.open(`${MEDIA_SIDECAR_URL}/api/v1/audio/record/${id}`, '_blank');
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="h-full overflow-y-auto bg-[#0B0F19] text-slate-100">
      <div className="p-4 border-b border-slate-800/80 bg-slate-950/60">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] uppercase tracking-[0.18em] text-sky-400">
              Audio Recorder
            </div>
            <h2 className="mt-1 text-lg font-semibold text-white">Grabador local de audio</h2>
          </div>
          <div
            className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
              state === 'recording'
                ? 'border-red-500/30 bg-red-500/10 text-red-300'
                : state === 'stopping'
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
            }`}
          >
            {state === 'recording' ? 'Grabando' : state === 'stopping' ? 'Deteniendo' : 'Listo'}
          </div>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* Controls */}
        <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
          <div className="flex items-center gap-4">
            {state === 'idle' ? (
              <button
                onClick={startRecording}
                className="flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 transition-colors"
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
                  <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
                </svg>
                Grabar
              </button>
            ) : (
              <button
                onClick={stopRecording}
                disabled={state === 'stopping'}
                className="flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 transition-colors disabled:opacity-50"
              >
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M6 6h12v12H6z" />
                </svg>
                {state === 'stopping' ? 'Deteniendo...' : 'Detener'}
              </button>
            )}

            {state === 'recording' && (
              <div className="flex items-center gap-2 text-sm text-slate-400">
                <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                {formatTime(elapsed)}
              </div>
            )}
          </div>

          {session && (
            <div className="mt-3 text-xs text-slate-500">
              {session.sample_rate} Hz • {session.channels} canal{session.channels > 1 ? 'es' : ''}
            </div>
          )}
        </div>

        {/* Error */}
        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {/* Recordings list */}
        <div className="rounded-lg border border-slate-800 bg-slate-900/50">
          <div className="border-b border-slate-800 px-4 py-3">
            <h3 className="text-sm font-medium text-slate-300">Grabaciones activas</h3>
          </div>
          <div className="divide-y divide-slate-800">
            {recordings.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-slate-500">
                No hay grabaciones activas
              </div>
            ) : (
              recordings.map((rec) => (
                <div key={rec.id} className="px-4 py-3 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-medium text-slate-200">
                      {new Date(rec.started_at).toLocaleTimeString()}
                    </div>
                    <div className="text-xs text-slate-500">
                      {rec.sample_rate} Hz • {rec.channels} canal{rec.channels > 1 ? 'es' : ''}
                    </div>
                  </div>
                  <button
                    onClick={() => downloadRecording(rec.id)}
                    className="text-xs text-sky-400 hover:text-sky-300 transition-colors"
                  >
                    Descargar
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Info */}
        <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
          <h3 className="text-sm font-medium text-slate-300 mb-2">Info</h3>
          <p className="text-xs text-slate-500">
            Grabación local zero-egress. Los archivos WAV se guardan en{' '}
            <code className="text-slate-400">rust-media-sidecar/recordings/</code>. No se envían a
            ningún servicio externo.
          </p>
        </div>
      </div>
    </div>
  );
}
