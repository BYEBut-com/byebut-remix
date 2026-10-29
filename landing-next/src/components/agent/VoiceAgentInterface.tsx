'use client';

/**
 * VoiceAgentInterface Component
 *
 * Real-time conversational voice interface for Andrés with interactive decision confirmation,
 * live audio visualizer, speech synthesis, and Server-Sent Events (SSE) notification streaming.
 */

import React, { useState, useEffect, useRef } from 'react';
import { voiceService, SpeechRecognitionResultPayload } from '@/lib/voiceService';
import { VoiceWaveVisualizer } from '@/components/agent/VoiceWaveVisualizer';

interface DecisionCard {
  decision_id: string;
  transcript: string;
  target_agent: string;
  agent_response: string;
  confirmation_required: boolean;
  risk_score: number;
}

interface VoiceNotification {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
  timestamp: string;
}

export function VoiceAgentInterface() {
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [agentResponse, setAgentResponse] = useState(
    'Hola Andrés, estoy listo para escuchar tus instrucciones.'
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [pendingDecision, setPendingDecision] = useState<DecisionCard | null>(null);
  const [notifications, setNotifications] = useState<VoiceNotification[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  // Connect to SSE stream on mount
  useEffect(() => {
    const sseUrl = '/api/v1/voice/events';
    const eventSource = new EventSource(sseUrl);

    eventSource.addEventListener('connected', (e: any) => {
      console.log('[VoiceUI] Connected to SSE:', e.data);
    });

    eventSource.addEventListener('decision_proposed', (e: any) => {
      try {
        const data = JSON.parse(e.data);
        setPendingDecision({
          decision_id: data.decision_id,
          transcript: data.transcript,
          target_agent: data.target_agent,
          agent_response: data.agent_response,
          confirmation_required: data.confirmation_required,
          risk_score: data.risk_score,
        });
        setAgentResponse(data.agent_response);
        speakResponse(data.agent_response);
      } catch (err) {
        console.error('[VoiceUI] Failed to parse decision event:', err);
      }
    });

    eventSource.addEventListener('task_started', (e: any) => {
      const data = JSON.parse(e.data);
      addNotification(
        'info',
        'Ejecución Iniciada',
        `Subagente ${data.agent_name} ejecutando ${data.task_type}`
      );
    });

    eventSource.addEventListener('task_completed', (e: any) => {
      const data = JSON.parse(e.data);
      const msg =
        data.agent_summary || `Subagente ${data.agent_name} completó la tarea exitosamente.`;
      addNotification('success', 'Tarea Completada', msg);
      setAgentResponse(msg);
      speakResponse(msg);
      setPendingDecision(null);
    });

    eventSource.addEventListener('task_error', (e: any) => {
      const data = JSON.parse(e.data);
      addNotification('error', 'Error en Ejecución', data.error || 'Falla durante la tarea');
    });

    return () => {
      eventSource.close();
    };
  }, []);

  const addNotification = (type: VoiceNotification['type'], title: string, message: string) => {
    const item: VoiceNotification = {
      id: Math.random().toString(36).substring(7),
      type,
      title,
      message,
      timestamp: new Date().toLocaleTimeString(),
    };
    setNotifications((prev) => [item, ...prev.slice(0, 4)]);
  };

  const speakResponse = (text: string) => {
    setIsSpeaking(true);
    voiceService.speak(text, () => {
      setIsSpeaking(false);
    });
  };

  const toggleRecording = () => {
    if (isRecording) {
      voiceService.stopListening();
      setIsRecording(false);
      if (transcript.trim()) {
        sendVoiceCommand(transcript);
      }
    } else {
      setTranscript('');
      setIsRecording(true);
      voiceService.startListening(
        (result: SpeechRecognitionResultPayload) => {
          setTranscript(result.transcript);
          // If user says "sí", "proceder", "confirmar", auto-confirm
          if (pendingDecision && result.isFinal) {
            const lower = result.transcript.toLowerCase();
            if (
              lower.includes('sí') ||
              lower.includes('proced') ||
              lower.includes('confirm') ||
              lower.includes('dale')
            ) {
              handleConfirm(true);
              return;
            }
            if (lower.includes('no') || lower.includes('cancel') || lower.includes('deten')) {
              handleConfirm(false);
              return;
            }
          }
          if (result.isFinal) {
            voiceService.stopListening();
            setIsRecording(false);
            sendVoiceCommand(result.transcript);
          }
        },
        (error: string) => {
          console.warn('[VoiceUI] Transcription error:', error);
          setIsRecording(false);
        }
      );
    }
  };

  const sendVoiceCommand = async (text: string) => {
    setIsProcessing(true);
    try {
      const res = await fetch('/api/v1/voice/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: text }),
      });
      const data = await res.json();
      if (data.success) {
        setAgentResponse(data.agent_response);
        speakResponse(data.agent_response);
        if (data.confirmation_required) {
          setPendingDecision({
            decision_id: data.decision_id,
            transcript: text,
            target_agent: data.target_agent,
            agent_response: data.agent_response,
            confirmation_required: true,
            risk_score: data.risk_score,
          });
        }
      }
    } catch (err) {
      console.error('[VoiceUI] Error sending command:', err);
      addNotification('error', 'Error de Conexión', 'No se pudo comunicar con el orquestador.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleConfirm = async (approved: boolean) => {
    if (!pendingDecision) return;
    try {
      const res = await fetch('/api/v1/voice/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision_id: pendingDecision.decision_id, approved }),
      });
      const data = await res.json();
      if (data.success) {
        setAgentResponse(data.agent_response);
        speakResponse(data.agent_response);
        if (!approved) {
          setPendingDecision(null);
        }
      }
    } catch (err) {
      console.error('[VoiceUI] Error confirming decision:', err);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-3 max-w-md w-full">
      {/* Notifications Drawer */}
      {notifications.length > 0 && (
        <div className="w-full flex flex-col gap-2">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`p-3 rounded-xl backdrop-blur-md border text-xs shadow-lg transition-all animate-in fade-in slide-in-from-bottom-2 ${
                n.type === 'success'
                  ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-200'
                  : n.type === 'error'
                    ? 'bg-rose-950/80 border-rose-500/40 text-rose-200'
                    : 'bg-slate-900/90 border-slate-700/60 text-slate-200'
              }`}
            >
              <div className="flex justify-between font-semibold mb-0.5">
                <span>{n.title}</span>
                <span className="opacity-60 text-[10px]">{n.timestamp}</span>
              </div>
              <p className="opacity-90">{n.message}</p>
            </div>
          ))}
        </div>
      )}

      {/* Interactive Confirmation Gate Card */}
      {pendingDecision && (
        <div className="w-full p-4 rounded-2xl bg-amber-950/90 border border-amber-500/50 shadow-2xl backdrop-blur-xl text-amber-100 flex flex-col gap-3 animate-in fade-in zoom-in-95">
          <div className="flex items-center justify-between text-xs font-semibold text-amber-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
              Validación Requerida
            </span>
            <span className="bg-amber-900/60 px-2 py-0.5 rounded-full border border-amber-500/30">
              Riesgo: {Math.round(pendingDecision.risk_score * 100)}%
            </span>
          </div>
          <p className="text-sm font-medium leading-relaxed">{pendingDecision.agent_response}</p>
          <div className="flex items-center gap-2 mt-1">
            <button
              onClick={() => handleConfirm(true)}
              className="flex-1 py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-md transition-colors"
            >
              ✓ Sí, Procede
            </button>
            <button
              onClick={() => handleConfirm(false)}
              className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium text-xs transition-colors"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Main Voice Agent Floating Widget */}
      <div className="p-4 rounded-3xl bg-slate-950/90 border border-slate-800/80 shadow-2xl backdrop-blur-2xl flex flex-col gap-3 w-full">
        {/* Agent Speech / Transcript Display */}
        <div className="text-xs leading-relaxed text-slate-300 min-h-[36px] max-h-24 overflow-y-auto px-1">
          {isRecording ? (
            <span className="text-emerald-400 italic font-mono">
              {transcript || 'Escuchando tu voz Andrés…'}
            </span>
          ) : isProcessing ? (
            <span className="text-amber-400 animate-pulse">Orquestando con agentes autónomos…</span>
          ) : (
            <p className={isSpeaking ? 'text-emerald-300 font-medium' : ''}>{agentResponse}</p>
          )}
        </div>

        {/* Audio Waveform & Mic Controls */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-800/60">
          <div className="h-6 flex items-center px-2">
            <VoiceWaveVisualizer
              isActive={isRecording || isSpeaking}
              color={isRecording ? '#10B981' : '#38BDF8'}
              bars={18}
            />
          </div>

          <button
            onClick={toggleRecording}
            aria-label={isRecording ? 'Detener grabación' : 'Hablar con el orquestador'}
            className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all shadow-lg ${
              isRecording
                ? 'bg-rose-500 text-white shadow-rose-500/30 scale-105 animate-pulse'
                : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/20'
            }`}
          >
            {isRecording ? (
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <rect x="6" y="6" width="12" height="12" rx="2" />
              </svg>
            ) : (
              <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
                <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
export default VoiceAgentInterface;
