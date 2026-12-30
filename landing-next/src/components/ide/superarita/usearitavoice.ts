'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * useAritaVoice — control por voz del gemelo digital.
 *
 * Graba audio del micrófono, lo decodifica, lo resamplea a mono 16kHz
 * y envía las muestras PCM float32 a POST /api/v1/speech/transcribe
 * (Express :3102 → rust-sidecar Whisper). El rewrite /api/v1/* → backend
 * ya existe en next.config.mjs, no hace falta proxy extra.
 */

interface AritaVoiceState {
  isListening: boolean;
  isTranscribing: boolean;
  transcript: string;
  error: string | null;
}

interface AritaVoiceOptions {
  onTranscript?: (text: string) => void;
  /** Duración máxima de grabación en ms (default 15s). */
  maxDurationMs?: number;
}

const TARGET_SAMPLE_RATE = 16000;

export function useAritaVoice(options: AritaVoiceOptions = {}) {
  const { onTranscript, maxDurationMs = 15_000 } = options;
  const [state, setState] = useState<AritaVoiceState>({
    isListening: false,
    isTranscribing: false,
    transcript: '',
    error: null,
  });

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  const cleanup = useCallback(() => {
    if (stopTimerRef.current) {
      clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        /* ya detenido */
      }
    }
    mediaRecorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    chunksRef.current = [];
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const processAudio = useCallback(async (audioBlob: Blob) => {
    setState((prev) => ({ ...prev, isTranscribing: true, error: null }));
    try {
      const arrayBuffer = await audioBlob.arrayBuffer();
      const decodeCtx = new AudioContext();
      let audioBuffer: AudioBuffer;
      try {
        audioBuffer = await decodeCtx.decodeAudioData(arrayBuffer);
      } finally {
        void decodeCtx.close().catch(() => {});
      }

      const mono16k = convertToMono16k(audioBuffer, TARGET_SAMPLE_RATE);
      if (mono16k.length === 0) throw new Error('Audio vacío');

      const res = await fetch('/api/v1/speech/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          samples: Array.from(mono16k),
          sample_rate: TARGET_SAMPLE_RATE,
          channels: 1,
        }),
      });
      if (!res.ok) throw new Error(`STT HTTP ${res.status}`);

      const data = (await res.json()) as { text?: string; success?: boolean; error?: string };
      if (data.success === false) throw new Error(data.error || 'Transcripción fallida');
      const text = (data.text ?? '').trim();

      setState((prev) => ({ ...prev, transcript: text, isTranscribing: false }));
      if (text && onTranscriptRef.current) onTranscriptRef.current(text);
    } catch (err) {
      setState((prev) => ({
        ...prev,
        isTranscribing: false,
        error: err instanceof Error ? err.message : 'Error al transcribir',
      }));
    }
  }, []);

  const startListening = useCallback(async () => {
    if (state.isListening || state.isTranscribing) return;
    setState((prev) => ({ ...prev, error: null, transcript: '' }));
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const type = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        if (blob.size > 0) void processAudio(blob);
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      };

      recorder.start();
      setState((prev) => ({ ...prev, isListening: true }));
      stopTimerRef.current = setTimeout(() => {
        if (mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
        setState((prev) => ({ ...prev, isListening: false }));
      }, maxDurationMs);
    } catch (err) {
      const e = err as DOMException;
      const denied = e.name === 'NotAllowedError' || e.name === 'PermissionDeniedError';
      setState((prev) => ({
        ...prev,
        error: denied
          ? 'Micrófono bloqueado — permití el acceso en el navegador'
          : `Micrófono no disponible: ${e.message || e.name}`,
      }));
      cleanup();
    }
  }, [state.isListening, state.isTranscribing, processAudio, maxDurationMs, cleanup]);

  const stopListening = useCallback(() => {
    if (stopTimerRef.current) {
      clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    setState((prev) => ({ ...prev, isListening: false }));
  }, []);

  const toggle = useCallback(() => {
    if (state.isListening) stopListening();
    else void startListening();
  }, [state.isListening, startListening, stopListening]);

  return {
    isListening: state.isListening,
    isTranscribing: state.isTranscribing,
    transcript: state.transcript,
    error: state.error,
    toggle,
    startListening,
    stopListening,
  };
}

/** Mono + resample lineal a targetRate (Float32). */
function convertToMono16k(buffer: AudioBuffer, targetRate: number): Float32Array {
  const srcRate = buffer.sampleRate;
  const len = buffer.length;
  if (len === 0) return new Float32Array(0);

  let mono: Float32Array;
  if (buffer.numberOfChannels === 1) {
    mono = buffer.getChannelData(0);
  } else {
    mono = new Float32Array(len);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const ch = buffer.getChannelData(c);
      for (let i = 0; i < len; i++) mono[i] += ch[i];
    }
    const inv = 1 / buffer.numberOfChannels;
    for (let i = 0; i < len; i++) mono[i] *= inv;
  }

  if (srcRate === targetRate) return mono;
  const ratio = srcRate / targetRate;
  const outLen = Math.max(1, Math.floor(len / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, len - 1);
    const f = pos - i0;
    out[i] = mono[i0] * (1 - f) + mono[i1] * f;
  }
  return out;
}
