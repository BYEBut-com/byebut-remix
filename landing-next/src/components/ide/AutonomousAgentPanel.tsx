'use client';

/**
 * AutonomousAgentPanel Component
 *
 * Interfaz del agente autónomo en el IDE con:
 * - Audio: micrófono pequeño + ecualizador + timer (0-60s continuo)
 * - Screen capture: captura de pantalla
 * - Input area: barra cuadrada con botón +, micrófono, botones de acción
 * - Orquestación: integración con skill byebut-excellence (DIANA, SPARK, OMNI-TEST, NEXUS, CHRONOS, GUARDIAN)
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { VoiceWaveVisualizer } from '../agent/VoiceWaveVisualizer';
import { routeTask, executeTask, getAgentInfo, type TaskContext } from '@/lib/agentRouter';

// ─── Types ────────────────────────────────────────────────────────────────────

type AgentMode = 'ask' | 'execute' | 'plan' | 'bypass' | 'code';

interface Message {
  id: string;
  role: 'user' | 'agent';
  content: string;
  timestamp: Date;
  agent?: string; // DIANA, SPARK, etc.
  metadata?: {
    latency?: number;
    tokens?: number;
  };
}

interface AudioState {
  isRecording: boolean;
  isProcessing: boolean;
  timer: number; // 0-60 segundos
  transcript: string;
}

// ─── Main Component ─────────────────────────────────────────────────────────────

export function AutonomousAgentPanel() {
  // Messages
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Audio state
  const [audioState, setAudioState] = useState<AudioState>({
    isRecording: false,
    isProcessing: false,
    timer: 0,
    transcript: '',
  });

  // Mode selection
  const [mode, setMode] = useState<AgentMode>('ask');

  // Menu state
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // Refs
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const recognitionRef = useRef<any>(null);
  const transcriptRef = useRef('');

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Timer audio (corre continuamente 0-60s)
  useEffect(() => {
    if (audioState.isRecording) {
      timerRef.current = setInterval(() => {
        setAudioState((prev) => ({
          ...prev,
          timer: (prev.timer + 1) % 61, // 0-60, loop
        }));
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [audioState.isRecording]);

  // Close menu on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Toggle audio recording (Web Speech API — transcripcion real en el browser)
  const toggleAudio = useCallback(() => {
    const postAgentMessage = (content: string) => {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'agent',
          content,
          timestamp: new Date(),
        },
      ]);
    };

    if (audioState.isRecording) {
      // Stop recording
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      setAudioState((prev) => ({
        ...prev,
        isRecording: false,
        isProcessing: true,
      }));

      const transcript = transcriptRef.current.trim();
      transcriptRef.current = '';
      if (transcript) {
        sendMessage(transcript);
      }

      // Reset after processing
      setTimeout(() => {
        setAudioState((prev) => ({
          ...prev,
          isProcessing: false,
          timer: 0,
          transcript: '',
        }));
      }, 1000);
    } else {
      const SpeechRecognitionCtor =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      if (!SpeechRecognitionCtor) {
        postAgentMessage(
          'Transcripcion por voz no disponible: este navegador no soporta Web Speech API.'
        );
        return;
      }

      const recognition = new SpeechRecognitionCtor();
      recognition.lang = 'es-AR';
      recognition.continuous = true;
      recognition.interimResults = false;
      transcriptRef.current = '';

      recognition.onresult = (event: any) => {
        let text = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            text += event.results[i][0].transcript;
          }
        }
        if (!text) return;
        transcriptRef.current += (transcriptRef.current ? ' ' : '') + text.trim();
        setAudioState((prev) => ({
          ...prev,
          transcript: transcriptRef.current,
        }));
      };

      recognition.onerror = (event: any) => {
        if (event.error !== 'aborted' && event.error !== 'no-speech') {
          postAgentMessage(`Error de transcripcion por voz: ${event.error}`);
        }
      };

      recognitionRef.current = recognition;
      setAudioState((prev) => ({
        ...prev,
        isRecording: true,
        transcript: '',
        timer: 0,
      }));

      try {
        recognition.start();
      } catch {
        recognitionRef.current = null;
        setAudioState((prev) => ({ ...prev, isRecording: false }));
        postAgentMessage('No se pudo iniciar el reconocimiento de voz.');
      }
    }
  }, [audioState.isRecording]);

  // Send message
  const sendMessage = useCallback(
    async (text: string) => {
      if (!text.trim() || isLoading) return;

      const userMsg: Message = {
        id: crypto.randomUUID(),
        role: 'user',
        content: text.trim(),
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setIsLoading(true);

      try {
        // Route task to appropriate agent
        const context: TaskContext = {
          task_type: 'general', // Will be auto-detected
          context: 'IDE chat context',
          user_instruction: text.trim(),
        };

        const routing = routeTask(context);
        const agentInfo = getAgentInfo(routing.primary_agent);

        // Execute task via agent
        const result = await executeTask(routing, context);

        const agentMsg: Message = {
          id: crypto.randomUUID(),
          role: 'agent',
          content: result.success ? result.response : `Error ejecutando tarea: ${result.response}`,
          timestamp: new Date(),
          agent: result.agent,
          metadata: result.metadata,
        };

        setMessages((prev) => [...prev, agentMsg]);
      } catch (err) {
        const errorMsg: Message = {
          id: crypto.randomUUID(),
          role: 'agent',
          content: `Error: ${err instanceof Error ? err.message : 'Error desconocido'}`,
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev, errorMsg]);
      } finally {
        setIsLoading(false);
      }
    },
    [isLoading]
  );

  // Handle input keydown
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  // Handle screen capture: getDisplayMedia -> canvas -> POST /api/ide/capture
  const handleScreenCapture = useCallback(async () => {
    const postAgentMessage = (content: string) => {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'agent',
          content,
          timestamp: new Date(),
        },
      ]);
    };

    if (!navigator.mediaDevices?.getDisplayMedia) {
      postAgentMessage(
        'Screen capture no disponible: este navegador no soporta getDisplayMedia (se requiere contexto seguro HTTPS o localhost).'
      );
      return;
    }

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 5 },
      });
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      postAgentMessage(
        name === 'NotAllowedError'
          ? 'Captura cancelada: no se selecciono ninguna pantalla o ventana.'
          : `Error al iniciar captura: ${err instanceof Error ? err.message : 'desconocido'}`
      );
      return;
    }

    try {
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();

      // Esperar un frame valido antes de capturar
      if (video.videoWidth === 0 || video.videoHeight === 0) {
        await new Promise((resolve) => setTimeout(resolve, 150));
      }

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 1920;
      canvas.height = video.videoHeight || 1080;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D no disponible');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('No se pudo generar la imagen');

      const res = await fetch('/api/ide/capture', {
        method: 'POST',
        headers: { 'Content-Type': 'image/png' },
        body: blob,
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      postAgentMessage(
        `Captura de pantalla guardada en \`${data.path}\` (${Math.round(
          (data.sizeBytes || 0) / 1024
        )} KB). Podes pedirme que la inspeccione o usarla como contexto.`
      );
    } catch (err) {
      postAgentMessage(
        `Error en screen capture: ${err instanceof Error ? err.message : 'desconocido'}`
      );
    } finally {
      stream?.getTracks().forEach((track) => track.stop());
    }
  }, []);

  // Handle file upload: input[type=file] -> POST /api/ide/upload (multipart)
  const handleFileUpload = useCallback(() => {
    const postAgentMessage = (content: string) => {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'agent',
          content,
          timestamp: new Date(),
        },
      ]);
    };

    const input = document.createElement('input');
    input.type = 'file';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;

      try {
        const form = new FormData();
        form.append('file', file);

        const res = await fetch('/api/ide/upload', {
          method: 'POST',
          body: form,
        });
        const data = await res.json();

        if (!res.ok || !data.success) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }

        postAgentMessage(
          `Archivo \`${data.originalName}\` subido a \`${data.path}\` (${Math.round(
            (data.sizeBytes || 0) / 1024
          )} KB). Podes pedirme que lo inspeccione o usarlo como contexto.`
        );
      } catch (err) {
        postAgentMessage(
          `Error en file upload: ${err instanceof Error ? err.message : 'desconocido'}`
        );
      }
    };
    input.click();
  }, []);

  // Mode buttons configuration
  const modeButtons: { mode: AgentMode; label: string; icon: string }[] = [
    { mode: 'ask', label: 'Ask', icon: '💬' },
    { mode: 'execute', label: 'Execute', icon: '⚡' },
    { mode: 'plan', label: 'Plan', icon: '📋' },
    { mode: 'bypass', label: 'Bypass', icon: '🔓' },
    { mode: 'code', label: 'Code', icon: '💻' },
  ];

  return (
    <div className="flex flex-col h-full bg-[#0B0F19] text-slate-100">
      {/* ── Header ── */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/5 flex-shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-violet-500 animate-pulse" />
          <span className="text-sm font-semibold text-slate-200">Autonomous Agent</span>
          <span className="text-[10px] bg-violet-500/20 text-violet-400 border border-violet-500/30 rounded-full px-2 py-0.5">
            byebut-excellence
          </span>
        </div>
        <div className="text-[10px] text-slate-500">
          DIANA • SPARK • OMNI-TEST • NEXUS • CHRONOS • GUARDIAN
        </div>
      </div>

      {/* ── Messages Area ── */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* Empty state */}
        {messages.length === 0 && (
          <div className="text-center space-y-3 py-8">
            <div className="text-4xl">🤖</div>
            <h2 className="text-lg font-semibold text-slate-200">Agente Autónomo</h2>
            <p className="text-sm text-slate-400 max-w-xs mx-auto">
              Orquestación inteligente a agentes especializados. Hablá, escribí o capturá pantalla.
            </p>
          </div>
        )}

        {/* Message list */}
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={[
                'max-w-[85%] rounded-2xl px-4 py-3 space-y-2',
                msg.role === 'user'
                  ? 'bg-violet-600/80 text-white rounded-br-sm'
                  : 'bg-white/5 border border-white/8 text-slate-200 rounded-bl-sm',
              ].join(' ')}
            >
              {/* Agent badge */}
              {msg.agent && (
                <div className="flex items-center gap-2">
                  <span className="text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-full px-2 py-0.5">
                    {msg.agent}
                  </span>
                  {msg.metadata?.latency && (
                    <span className="text-[10px] text-slate-500">{msg.metadata.latency}ms</span>
                  )}
                </div>
              )}

              {/* Message content */}
              <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
            </div>
          </div>
        ))}

        {/* Loading indicator */}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-white/5 border border-white/8 rounded-2xl rounded-bl-sm px-4 py-3">
              <div className="flex items-center gap-2">
                <div className="flex gap-1">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="w-1.5 h-1.5 rounded-full bg-violet-500 animate-bounce"
                      style={{ animationDelay: `${i * 0.15}s` }}
                    />
                  ))}
                </div>
                <span className="text-xs text-slate-400">Orquestando con agentes...</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Input Area ── */}
      <div className="shrink-0 px-4 py-3 border-t border-white/5 bg-[#0D1117]">
        {/* Mode selector */}
        <div className="flex items-center gap-2 mb-3">
          {modeButtons.map((btn) => (
            <button
              key={btn.mode}
              onClick={() => setMode(btn.mode)}
              className={[
                'text-xs px-3 py-1.5 rounded-lg transition-all duration-200',
                mode === btn.mode
                  ? 'bg-violet-600/80 text-white border border-violet-500/50'
                  : 'bg-white/5 text-slate-400 hover:bg-white/10 border border-white/10',
              ].join(' ')}
              title={btn.label}
            >
              {btn.icon} {btn.label}
            </button>
          ))}
        </div>

        {/* Input bar */}
        <div className="flex items-center gap-2">
          {/* + button with menu */}
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-slate-400 hover:text-white transition-all"
              title="Más opciones"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>

            {/* Dropdown menu */}
            {isMenuOpen && (
              <div className="absolute bottom-full left-0 mb-2 w-48 bg-slate-900 border border-white/10 rounded-lg shadow-xl overflow-hidden z-50">
                <button
                  onClick={() => {
                    handleScreenCapture();
                    setIsMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-sm text-slate-300 hover:bg-white/5 flex items-center gap-2"
                >
                  <span>📷</span> Capturar pantalla
                </button>
                <button
                  onClick={() => {
                    handleFileUpload();
                    setIsMenuOpen(false);
                  }}
                  className="w-full px-3 py-2 text-left text-sm text-slate-300 hover:bg-white/5 flex items-center gap-2"
                >
                  <span>📎</span> Subir archivo
                </button>
                <button
                  onClick={() => setIsMenuOpen(false)}
                  className="w-full px-3 py-2 text-left text-sm text-slate-300 hover:bg-white/5 flex items-center gap-2"
                >
                  <span>🖼️</span> Insertar imagen
                </button>
                <button
                  onClick={() => setIsMenuOpen(false)}
                  className="w-full px-3 py-2 text-left text-sm text-slate-300 hover:bg-white/5 flex items-center gap-2"
                >
                  <span>🔗</span> Enviar URL
                </button>
              </div>
            )}
          </div>

          {/* Textarea (square-ish) */}
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Escribí comando..."
            disabled={isLoading}
            className="flex-1 h-10 bg-slate-800/50 border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder-slate-500 resize-none outline-none focus:border-violet-500/50 transition-colors"
            style={{ minHeight: '40px', maxHeight: '120px' }}
          />

          {/* Audio controls */}
          <div className="flex items-center gap-2">
            {/* Timer display */}
            {audioState.isRecording && (
              <div className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded px-2 py-1">
                {String(audioState.timer).padStart(2, '0')}s
              </div>
            )}

            {/* Waveform */}
            <div className="w-16">
              <VoiceWaveVisualizer
                isActive={audioState.isRecording}
                color={audioState.isRecording ? '#10B981' : '#6B7280'}
                bars={12}
              />
            </div>

            {/* Mic button (small SVG, not emoji) */}
            <button
              onClick={toggleAudio}
              disabled={isLoading || audioState.isProcessing}
              className={`w-9 h-9 rounded-lg flex items-center justify-center transition-all ${
                audioState.isRecording
                  ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                  : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30'
              }`}
              title={audioState.isRecording ? 'Detener grabación' : 'Grabar audio'}
            >
              {audioState.isRecording ? (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="6" width="12" height="12" rx="2" />
                </svg>
              ) : (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
                  <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* Footer */}
        <p className="text-[10px] text-slate-600 text-center mt-2">
          byebut-excellence • Orquestación inteligente a DIANA, SPARK, OMNI-TEST, NEXUS, CHRONOS,
          GUARDIAN
        </p>
      </div>
    </div>
  );
}
