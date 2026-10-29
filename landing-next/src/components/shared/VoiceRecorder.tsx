'use client';

import { useState, useRef, useCallback, useEffect } from 'react';

interface VoiceRecorderProps {
  onTranscribe: (text: string) => void;
  disabled?: boolean;
  language?: 'es' | 'en';
  maxDuration?: number; // segundos
  className?: string;
}

interface TranscriptionState {
  isRecording: boolean;
  isProcessing: boolean;
  transcript: string;
  error: string | null;
  duration: number;
}

export function VoiceRecorder({
  onTranscribe,
  disabled = false,
  language = 'es',
  maxDuration = 30,
  className = '',
}: VoiceRecorderProps) {
  const [state, setState] = useState<TranscriptionState>({
    isRecording: false,
    isProcessing: false,
    transcript: '',
    error: null,
    duration: 0,
  });

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Convertir audio a 16kHz mono para Whisper
  const processAudioForWhisper = useCallback(async (audioBlob: Blob): Promise<Float32Array> => {
    const arrayBuffer = await audioBlob.arrayBuffer();
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({
      sampleRate: 16000,
    });

    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);

    // Convertir a mono si es estéreo
    const numberOfChannels = audioBuffer.numberOfChannels;
    const length = audioBuffer.length;
    const samples = new Float32Array(length);

    if (numberOfChannels === 1) {
      samples.set(audioBuffer.getChannelData(0));
    } else {
      // Promediar canales
      for (let i = 0; i < length; i++) {
        let sum = 0;
        for (let channel = 0; channel < numberOfChannels; channel++) {
          sum += audioBuffer.getChannelData(channel)[i];
        }
        samples[i] = sum / numberOfChannels;
      }
    }

    return samples;
  }, []);

  // Transcribir audio usando backend Whisper
  const transcribeAudio = useCallback(
    async (samples: Float32Array) => {
      setState((prev) => ({ ...prev, isProcessing: true, error: null }));

      try {
        const response = await fetch('/api/v1/speech/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            samples: Array.from(samples),
            sample_rate: 16000,
            channels: 1,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Transcripción falló');
        }

        if (data.success && data.text) {
          setState((prev) => ({ ...prev, transcript: data.text, isProcessing: false }));
          onTranscribe(data.text);
        } else {
          throw new Error('No se recibió transcripción');
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Error desconocido';
        setState((prev) => ({ ...prev, error: errorMessage, isProcessing: false }));
      }
    },
    [onTranscribe]
  );

  // Iniciar grabación
  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });

      chunksRef.current = [];

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus',
      });

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const samples = await processAudioForWhisper(audioBlob);
        await transcribeAudio(samples);

        // Detener todos los tracks
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start(100); // Chunks de 100ms
      mediaRecorderRef.current = mediaRecorder;

      // Timer de duración
      timerRef.current = setInterval(() => {
        setState((prev) => {
          const newDuration = prev.duration + 1;
          if (newDuration >= maxDuration) {
            stopRecording();
            return prev;
          }
          return { ...prev, duration: newDuration };
        });
      }, 1000);

      setState((prev) => ({
        ...prev,
        isRecording: true,
        error: null,
        transcript: '',
        duration: 0,
      }));
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Error al acceder al micrófono';
      setState((prev) => ({ ...prev, error: errorMessage }));
    }
  }, [maxDuration, processAudioForWhisper, transcribeAudio]);

  // Detener grabación
  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
    }

    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    setState((prev) => ({ ...prev, isRecording: false }));
  }, []);

  // Cleanup al desmontar
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const durationFormatted = `${Math.floor(state.duration / 60)
    .toString()
    .padStart(2, '0')}:${(state.duration % 60).toString().padStart(2, '0')}`;

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <div className="flex items-center gap-2">
        <button
          onClick={state.isRecording ? stopRecording : startRecording}
          disabled={disabled || state.isProcessing}
          className={`
            relative flex h-10 w-10 items-center justify-center rounded-full transition-all
            ${
              state.isRecording
                ? 'bg-red-500 hover:bg-red-600 text-white animate-pulse'
                : 'bg-blue-500 hover:bg-blue-600 text-white'
            }
            ${disabled || state.isProcessing ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
          `}
          title={state.isRecording ? 'Detener grabación' : 'Iniciar grabación'}
        >
          {state.isProcessing ? (
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
          ) : state.isRecording ? (
            <div className="h-4 w-4 rounded-sm bg-white" />
          ) : (
            <svg
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
              />
            </svg>
          )}
        </button>

        {state.isRecording && (
          <span className="text-sm font-mono text-red-400">{durationFormatted}</span>
        )}

        {state.isProcessing && (
          <span className="text-sm text-slate-400">Procesando audio...</span>
        )}
      </div>

      {state.error && (
        <div className="text-xs text-red-400">{state.error}</div>
      )}

      {state.transcript && (
        <div className="text-xs text-slate-300 italic">
          "{state.transcript}"
        </div>
      )}
    </div>
  );
}
