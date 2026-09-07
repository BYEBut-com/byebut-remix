'use client';

// ─── Web Speech API type declarations (not in all TS lib.dom versions) ────────
declare global {
  interface SpeechRecognitionAlternative {
    readonly transcript: string;
    readonly confidence: number;
  }
  interface SpeechRecognitionResult {
    readonly isFinal: boolean;
    readonly length: number;
    item(index: number): SpeechRecognitionAlternative;
    [index: number]: SpeechRecognitionAlternative;
  }
  interface SpeechRecognitionResultList {
    readonly length: number;
    item(index: number): SpeechRecognitionResult;
    [index: number]: SpeechRecognitionResult;
  }
  interface SpeechRecognitionEvent extends Event {
    readonly resultIndex: number;
    readonly results: SpeechRecognitionResultList;
  }
  interface SpeechRecognitionErrorEvent extends Event {
    readonly error: string;
    readonly message: string;
  }
  interface SpeechRecognition extends EventTarget {
    lang: string;
    interimResults: boolean;
    maxAlternatives: number;
    onstart: ((this: SpeechRecognition, ev: Event) => void) | null;
    onresult: ((this: SpeechRecognition, ev: SpeechRecognitionEvent) => void) | null;
    onend: ((this: SpeechRecognition, ev: Event) => void) | null;
    onerror: ((this: SpeechRecognition, ev: SpeechRecognitionErrorEvent) => void) | null;
    start(): void;
    stop(): void;
    abort(): void;
  }
  interface SpeechRecognitionConstructor {
    new (): SpeechRecognition;
  }
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

import { useState, useRef, useEffect, useCallback } from 'react';
import { VoiceWaveVisualizer } from './VoiceWaveVisualizer';
import { AgentActionCard } from './AgentActionCard';
import { CodeInspectionPanel } from './CodeInspectionPanel';
import { SecuritySentryBadge } from './SecuritySentryBadge';

// ─── Types ────────────────────────────────────────────────────────────────────

interface TokenMetering {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  tokens_saved_by_rust: number;
  tier: string;
  rate_tokens_per_sec: number;
  estimated_cost_usd: number;
  estimated_savings_usd: number;
  savings_percentage: number;
  engine_source: string;
}

interface ActionSuggested {
  action_id: string;
  title: string;
  parameters?: Record<string, unknown>;
}

interface MessageMetadata {
  intent?: string;
  confidence?: number;
  reasoning_trace?: string[];
  token_metering?: TokenMetering;
  action_suggested?: ActionSuggested;
  latency_us?: number;
}

interface AgentMessage {
  id: string;
  role: 'User' | 'Agent' | 'System';
  content: string;
  timestamp: string;
  metadata?: MessageMetadata;
}

type VoiceState = 'idle' | 'requesting_permission' | 'listening' | 'processing' | 'error_permission';

type SpeechRecognitionCtor = SpeechRecognitionConstructor;

// ─── Constants ────────────────────────────────────────────────────────────────

const AGENT_URL = process.env.NEXT_PUBLIC_AGENT_URL ?? 'http://localhost:3002/api/agent/chat';
const AGENT_INSPECT_URL = process.env.NEXT_PUBLIC_AGENT_INSPECT_URL ?? 'http://localhost:3002/api/agent/inspect';
const AGENT_APPLY_FIX_URL = process.env.NEXT_PUBLIC_AGENT_APPLY_FIX_URL ?? 'http://localhost:3002/api/agent/apply-fix';

const QUICK_PROMPTS = [
  { label: '🛡️ Estado Centinela & Kill-Switch', text: 'Verificar estado del Security Sentry y del Kill-Switch de persistencia' },
  { label: '🔍 Inspeccionar código', text: 'Quiero inspeccionar y mejorar el código del proyecto' },
  { label: '🌱 CO2 esta semana', text: '¿Cuánto CO2 ahorramos y cuál es la huella de carbono esta semana?' },
  { label: '🛡️ Toque de queda', text: 'Configurar toque de queda nocturno para los dispositivos de los menores' },
  { label: '🔒 Seguridad digital', text: '¿Hay alguna alerta de ciberacoso o riesgo de seguridad en los dispositivos?' },
  { label: '📱 Estado dispositivos', text: '¿Cuál es el estado de los dispositivos sincronizados?' },
  { label: '💎 Tokens & margen', text: '¿Cuántos tokens ahorramos y cuál es el margen de monetización del motor Rust?' },
  { label: '⚡ Rachas & XP', text: '¿Cuál es la racha familiar y cuántos puntos XP acumulamos hoy?' },
];

// ─── Markdown simple renderer ─────────────────────────────────────────────────
function SimpleMarkdown({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1">
      {lines.map((line, i) => {
        if (line.startsWith('# '))
          return <h1 key={i} className="text-lg font-bold text-white">{line.slice(2)}</h1>;
        if (line.startsWith('## '))
          return <h2 key={i} className="text-base font-semibold text-emerald-400">{line.slice(3)}</h2>;
        if (line.startsWith('### '))
          return <h3 key={i} className="text-sm font-semibold text-emerald-300">{line.slice(4)}</h3>;
        if (line.startsWith('- ') || line.startsWith('* ')) {
          const bold = line.slice(2).replace(/\*\*(.+?)\*\*/g, '<strong class="text-white">$1</strong>');
          return <li key={i} className="ml-4 text-slate-300 text-sm list-disc" dangerouslySetInnerHTML={{ __html: bold }} />;
        }
        if (line.trim() === '') return <br key={i} />;
        const bold = line.replace(/\*\*(.+?)\*\*/g, '<strong class="text-white">$1</strong>');
        return <p key={i} className="text-slate-300 text-sm" dangerouslySetInnerHTML={{ __html: bold }} />;
      })}
    </div>
  );
}

// ─── Token Metering Badge ─────────────────────────────────────────────────────
function TokenBadge({ metering }: { metering: TokenMetering }) {
  return (
    <div className="flex items-center gap-2 mt-2 flex-wrap">
      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-900/40 text-emerald-400 border border-emerald-800/50">
        🦀 {metering.engine_source}
      </span>
      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-slate-800 text-slate-400 border border-slate-700">
        {metering.total_tokens} tokens ahorrados
      </span>
      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-amber-900/30 text-amber-400 border border-amber-800/40">
        ${metering.estimated_savings_usd.toFixed(4)} saved
      </span>
      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-purple-900/30 text-purple-400 border border-purple-800/40">
        {metering.tier} · {metering.rate_tokens_per_sec.toLocaleString()} t/s
      </span>
    </div>
  );
}

// ─── Message Bubble ───────────────────────────────────────────────────────────
function MessageBubble({
  msg,
  onAction,
}: {
  msg: AgentMessage;
  onAction: (actionId: string, params: Record<string, unknown>) => void;
}) {
  const [showTrace, setShowTrace] = useState(false);
  const isUser = msg.role === 'User';
  const latencyMs = msg.metadata?.latency_us ? (msg.metadata.latency_us / 1000).toFixed(2) : null;

  return (
    <div className={`flex gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
      {/* Avatar */}
      <div
        className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold"
        style={{
          background: isUser
            ? 'linear-gradient(135deg, #1A5F1A, #10B981)'
            : 'linear-gradient(135deg, #0D1117, #161B22)',
          border: isUser ? '1px solid #10B98140' : '1px solid #C9A22740',
        }}
      >
        {isUser ? '👤' : '🦀'}
      </div>

      {/* Bubble */}
      <div className={`flex-1 max-w-[80%] ${isUser ? 'items-end' : 'items-start'} flex flex-col gap-1`}>
        <div
          className="rounded-2xl px-4 py-3"
          style={{
            background: isUser
              ? 'linear-gradient(135deg, #1A5F1A40, #10B98120)'
              : '#161B22',
            border: isUser ? '1px solid #10B98130' : '1px solid #30363D',
          }}
        >
          {isUser ? (
            <p className="text-slate-200 text-sm">{msg.content}</p>
          ) : (
            <SimpleMarkdown text={msg.content} />
          )}
        </div>

        {/* Metadata row */}
        {!isUser && msg.metadata && (
          <div className="flex flex-col gap-1 w-full">
            {/* Token metering */}
            {msg.metadata.token_metering && (
              <TokenBadge metering={msg.metadata.token_metering} />
            )}

            {/* Action suggestion */}
            {msg.metadata.action_suggested && (
              <div className="mt-2 max-w-sm">
                <AgentActionCard action={msg.metadata.action_suggested} onExecute={onAction} />
              </div>
            )}

            {/* Reasoning trace toggle */}
            {msg.metadata.reasoning_trace && msg.metadata.reasoning_trace.length > 0 && (
              <button
                onClick={() => setShowTrace(!showTrace)}
                className="text-[10px] text-slate-600 hover:text-slate-400 transition-colors text-left mt-1"
              >
                {showTrace ? '▾' : '▸'} Traza de razonamiento
                {latencyMs && <span className="ml-2 text-slate-700">{latencyMs}ms</span>}
              </button>
            )}
            {showTrace && msg.metadata.reasoning_trace && (
              <div className="mt-1 p-2 rounded-lg bg-slate-900/50 border border-slate-800 text-[10px] font-mono text-slate-500 space-y-0.5">
                {msg.metadata.reasoning_trace.map((t, i) => (
                  <p key={i}>{t}</p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Timestamp */}
        <span className="text-[10px] text-slate-700 px-1">
          {new Date(msg.timestamp).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>
    </div>
  );
}

// ─── Main Console ─────────────────────────────────────────────────────────────
export function ByeButAgentConsole() {
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [isTtsEnabled, setIsTtsEnabled] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechRate, setSpeechRate] = useState(1.0);
  const [userTier, setUserTier] = useState<'consumer' | 'enterprise'>('consumer');
  const [totalSaved, setTotalSaved] = useState(0);

  // Inspection state
  const [inspectionReport, setInspectionReport] = useState<any>(null);
  const [isInspecting, setIsInspecting] = useState(false);
  const [showInspection, setShowInspection] = useState(false);
  const [appliedFixes, setAppliedFixes] = useState<Set<string>>(new Set());
  const [isKillSwitchActive, setIsKillSwitchActive] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Welcome message
  useEffect(() => {
    setMessages([
      {
        id: 'welcome',
        role: 'Agent',
        content:
          '¡Hola! Soy el agente ByeBut, potenciado por el motor Local-First en Rust (sub-milisegundo, zero-egress).\n\nPodés hablarme por voz o escribir. Entiendo español e inglés.\n\n**¿Qué necesitás hacer hoy?**',
        timestamp: new Date().toISOString(),
      },
    ]);
  }, []);

  // Send message
  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isLoading) return;

      const userMsg: AgentMessage = {
        id: `user-${Date.now()}`,
        role: 'User',
        content: trimmed,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setIsLoading(true);

      try {
        const res = await fetch(AGENT_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: trimmed, tier: userTier }),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error ?? `HTTP ${res.status}`);
        }

        const agentMsg: AgentMessage = await res.json();

        // Accumulate token savings for the ledger display
        if (agentMsg.metadata?.token_metering?.tokens_saved_by_rust) {
          setTotalSaved((prev) => prev + agentMsg.metadata!.token_metering!.tokens_saved_by_rust);
        }

        setMessages((prev) => [...prev, agentMsg]);

        // Text-to-speech
        if (isTtsEnabled && agentMsg.content && typeof window !== 'undefined' && window.speechSynthesis) {
          window.speechSynthesis.cancel(); // Stop any pending speech
          const plain = agentMsg.content.replace(/[#*`]/g, '').slice(0, 450);
          const utterance = new SpeechSynthesisUtterance(plain);
          utterance.lang = 'es-AR';
          utterance.rate = speechRate;
          utterance.onstart = () => setIsSpeaking(true);
          utterance.onend = () => setIsSpeaking(false);
          utterance.onerror = () => setIsSpeaking(false);
          window.speechSynthesis.speak(utterance);
        }
      } catch (err: unknown) {
        const errorText = err instanceof Error ? err.message : 'Error desconocido';
        setMessages((prev) => [
          ...prev,
          {
            id: `error-${Date.now()}`,
            role: 'Agent',
            content: `❌ Error al procesar tu mensaje: **${errorText}**\n\nVerificá que el motor Rust (puerto 8080) y el servidor Express (puerto 3002) estén activos.`,
            timestamp: new Date().toISOString(),
          },
        ]);
      } finally {
        setIsLoading(false);
      }
    },
    [isLoading, isTtsEnabled, userTier]
  );

  // Voice input
  const startVoice = useCallback(() => {
    const SR: SpeechRecognitionCtor | null =
      (typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)) || null;

    if (!SR) {
      setVoiceState('error_permission');
      return;
    }

    setVoiceState('requesting_permission');

    const recognition = new SR();
    recognition.lang = 'es-AR';
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    recognition.onstart = () => setVoiceState('listening');

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      setInput(transcript);
    };

    recognition.onend = () => {
      setVoiceState('idle');
      if (inputRef.current?.value.trim()) {
        sendMessage(inputRef.current.value);
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      if (event.error === 'not-allowed' || event.error === 'permission-denied') {
        setVoiceState('error_permission');
      } else {
        setVoiceState('idle');
      }
    };

    recognition.start();
  }, [sendMessage]);

  const stopVoice = useCallback(() => {
    recognitionRef.current?.stop();
    setVoiceState('idle');
  }, []);


  // ── Inspection handlers ──
  const handleInspect = useCallback(
    async (paths: string[] = ['landing-next/src', 'server/routes'], categories?: string[]) => {
      setIsInspecting(true);
      setShowInspection(true);
      setInspectionReport(null);

      try {
        const res = await fetch(AGENT_INSPECT_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ paths, categories }),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error ?? `HTTP ${res.status}`);
        }

        const report = await res.json();
        setInspectionReport(report);
      } catch (err: unknown) {
        const errorText = err instanceof Error ? err.message : 'Error desconocido';
        setMessages((prev) => [
          ...prev,
          {
            id: `error-inspect-${Date.now()}`,
            role: 'Agent',
            content: `❌ Error al inspeccionar código: **${errorText}**\n\nVerificá que el motor Rust (puerto 8080) y el servidor Express (puerto 3002) estén activos.`,
            timestamp: new Date().toISOString(),
          },
        ]);
        setShowInspection(false);
      } finally {
        setIsInspecting(false);
      }
    },
    []
  );

  const handleApplyFix = useCallback(
    async (finding: any) => {
      if (!finding.suggested_fix || !finding.original_code) return;

      try {
        const res = await fetch(AGENT_APPLY_FIX_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            file_path: finding.file_path,
            original: finding.original_code,
            replacement: finding.suggested_fix,
          }),
        });

        if (res.ok) {
          setAppliedFixes((prev) => new Set(prev).add(finding.id));
        } else {
          const err = await res.json().catch(() => ({}));
          console.error('Apply fix failed:', err);
        }
      } catch (err) {
        console.error('Apply fix error:', err);
      }
    },
    []
  );

  const handleApplyAll = useCallback(
    async (findings: any[]) => {
      for (const finding of findings) {
        await handleApplyFix(finding);
      }
    },
    [handleApplyFix]
  );

  const handleAction = useCallback(
    (actionId: string, params: Record<string, unknown>) => {
      if (actionId === 'run_code_inspection') {
        const paths = (params.paths as string[]) ?? ['landing-next/src', 'server/routes'];
        const categories = params.categories as string[] | undefined;
        handleInspect(paths, categories);
        return;
      }
      sendMessage(`Ejecutar acción: ${actionId} con parámetros: ${JSON.stringify(params)}`);
    },
    [sendMessage, handleInspect]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const isListening = voiceState === 'listening';

  return (
    <div
      id="byebut-agent-console"
      className="flex flex-col"
      style={{
        height: 'calc(100vh - 80px)',
        background: 'linear-gradient(160deg, #0D1117 0%, #0a0f1a 60%, #0D1117 100%)',
        borderRadius: '16px',
        border: '1px solid #21262D',
        overflow: 'hidden',
      }}
    >
      {/* ── Header ── */}
      <header
        className="flex items-center justify-between px-5 py-4 flex-shrink-0"
        style={{
          background: 'linear-gradient(90deg, #0D1117, #161B22)',
          borderBottom: '1px solid #21262D',
        }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center text-lg flex-shrink-0"
            style={{
              background: 'linear-gradient(135deg, #1A5F1A, #10B981)',
              boxShadow: '0 0 16px #10B98150',
            }}
          >
            🦀
          </div>
          <div>
            <h1 className="text-white font-semibold text-sm">ByeBut Agent Console</h1>
            <p className="text-slate-500 text-[10px]">Local-First · Rust Engine · Zero Egress</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Security Sentry Guard & Kill-Switch */}
          <SecuritySentryBadge
            onStatusChange={(isArmed) => setIsKillSwitchActive(!isArmed)}
          />

          {/* Token savings counter */}
          {totalSaved > 0 && (
            <div
              className="px-3 py-1 rounded-full text-[10px] font-mono"
              style={{ background: '#C9A22720', border: '1px solid #C9A22740', color: '#C9A227' }}
            >
              💎 {totalSaved.toLocaleString()} tokens ahorrados
            </div>
          )}

          {/* Tier selector */}
          <select
            id="agent-tier-select"
            value={userTier}
            onChange={(e) => setUserTier(e.target.value as 'consumer' | 'enterprise')}
            className="text-[10px] px-2 py-1 rounded-lg font-mono cursor-pointer"
            style={{ background: '#161B22', border: '1px solid #30363D', color: '#8B949E' }}
          >
            <option value="consumer">Consumer · 1.500 t/s</option>
            <option value="enterprise">Enterprise · 2.500 t/s</option>
          </select>

          {/* Speech Rate Selector */}
          {isTtsEnabled && (
            <select
              id="speech-rate-select"
              value={speechRate}
              onChange={(e) => setSpeechRate(parseFloat(e.target.value))}
              title="Velocidad de lectura de voz"
              className="text-[10px] px-2 py-1 rounded-lg font-mono cursor-pointer"
              style={{ background: '#161B22', border: '1px solid #30363D', color: '#10B981' }}
            >
              <option value="0.9">0.9x</option>
              <option value="1.0">1.0x (Normal)</option>
              <option value="1.2">1.2x (Rápido)</option>
              <option value="1.5">1.5x (Ultra)</option>
            </select>
          )}

          {/* Stop TTS Button (visible whenever speaking or TTS enabled) */}
          {isSpeaking && (
            <button
              id="stop-tts-btn"
              onClick={() => {
                if (typeof window !== 'undefined' && window.speechSynthesis) {
                  window.speechSynthesis.cancel();
                  setIsSpeaking(false);
                }
              }}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 animate-pulse transition-all"
              style={{
                background: '#DC262625',
                border: '1px solid #DC262690',
                color: '#EF4444',
              }}
              title="Detener voz inmediatamente"
            >
              <span>⏹</span>
              <span>Parar voz</span>
            </button>
          )}

          {/* TTS toggle */}
          <button
            id="tts-toggle"
            onClick={() => {
              if (isTtsEnabled && typeof window !== 'undefined' && window.speechSynthesis) {
                window.speechSynthesis.cancel();
                setIsSpeaking(false);
              }
              setIsTtsEnabled(!isTtsEnabled);
            }}
            title={isTtsEnabled ? 'Desactivar voz' : 'Activar lectura en voz alta'}
            className="px-2 py-1 rounded-lg text-xs transition-colors"
            style={{
              background: isTtsEnabled ? '#10B98120' : '#21262D',
              border: `1px solid ${isTtsEnabled ? '#10B98140' : '#30363D'}`,
              color: isTtsEnabled ? '#10B981' : '#8B949E',
            }}
          >
            {isTtsEnabled ? '🔊' : '🔇'}
          </button>
        </div>
      </header>

      {/* ── Messages ── */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-5 py-5 space-y-5"
        style={{ scrollBehavior: 'smooth' }}
      >
        {messages.map((msg) => (
          <MessageBubble key={msg.id} msg={msg} onAction={handleAction} />
        ))}

        {/* Typing indicator */}
        {isLoading && (
          <div className="flex gap-3">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center text-sm flex-shrink-0"
              style={{ background: 'linear-gradient(135deg, #0D1117, #161B22)', border: '1px solid #C9A22740' }}
            >
              🦀
            </div>
            <div
              className="px-4 py-3 rounded-2xl flex items-center gap-2"
              style={{ background: '#161B22', border: '1px solid #30363D' }}
            >
              <div className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce"
                    style={{ animationDelay: `${i * 0.15}s` }}
                  />
                ))}
              </div>
              <span className="text-slate-500 text-xs">Procesando en Rust…</span>
            </div>
          </div>
        )}
      </div>

      {/* ── Inspection Panel ── */}
      {showInspection && (
        <div className="px-4 pb-2 flex-shrink-0" style={{ maxHeight: '55vh', overflow: 'auto' }}>
          <CodeInspectionPanel
            report={inspectionReport}
            isLoading={isInspecting}
            onApplyFix={handleApplyFix}
            onApplyAll={handleApplyAll}
            onClose={() => setShowInspection(false)}
            appliedFixes={appliedFixes}
            isKillSwitchActive={isKillSwitchActive}
          />
        </div>
      )}

      {/* ── Quick prompts ── */}
      <div
        className="px-5 py-2 flex gap-2 overflow-x-auto flex-shrink-0"
        style={{ borderTop: '1px solid #21262D12' }}
      >
        {QUICK_PROMPTS.map((p) => (
          <button
            key={p.label}
            onClick={() => sendMessage(p.text)}
            disabled={isLoading}
            className="flex-shrink-0 px-3 py-1.5 rounded-full text-[11px] transition-all duration-150 disabled:opacity-40"
            style={{
              background: '#161B22',
              border: '1px solid #30363D',
              color: '#8B949E',
              whiteSpace: 'nowrap',
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLButtonElement).style.borderColor = '#10B98160';
              (e.currentTarget as HTMLButtonElement).style.color = '#10B981';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLButtonElement).style.borderColor = '#30363D';
              (e.currentTarget as HTMLButtonElement).style.color = '#8B949E';
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* ── Input area ── */}
      <div
        className="flex-shrink-0 px-4 py-4"
        style={{ borderTop: '1px solid #21262D' }}
      >
        {/* Voice error banner */}
        {voiceState === 'error_permission' && (
          <div
            className="mb-2 px-3 py-2 rounded-lg text-xs"
            style={{ background: '#F59E0B20', border: '1px solid #F59E0B40', color: '#F59E0B' }}
          >
            ⚠️ Micrófono bloqueado. Podés seguir escribiendo sin problema.
          </div>
        )}

        <div
          className="flex items-end gap-3 rounded-2xl px-4 py-3"
          style={{
            background: '#161B22',
            border: `1px solid ${isListening ? '#10B98160' : '#30363D'}`,
            transition: 'border-color 0.2s',
            boxShadow: isListening ? '0 0 20px #10B98120' : 'none',
          }}
        >
          {/* Waveform or text indicator */}
          <div className="flex-shrink-0 flex items-center" style={{ minWidth: 80 }}>
            {isListening ? (
              <VoiceWaveVisualizer isActive={true} />
            ) : (
              <VoiceWaveVisualizer isActive={false} />
            )}
          </div>

          {/* Textarea */}
          <textarea
            ref={inputRef}
            id="agent-chat-input"
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isListening
                ? 'Escuchando… (podés editar la transcripción)'
                : 'Escribí o hablá con el agente ByeBut…'
            }
            disabled={isLoading}
            className="flex-1 bg-transparent text-slate-200 text-sm placeholder-slate-600 resize-none outline-none"
            style={{ maxHeight: 120, overflowY: 'auto' }}
          />

          {/* Voice button */}
          <button
            id="voice-toggle-btn"
            onClick={isListening ? stopVoice : startVoice}
            disabled={isLoading || voiceState === 'requesting_permission'}
            title={isListening ? 'Detener grabación' : 'Hablar con el agente'}
            className="flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center transition-all duration-200"
            style={{
              background: isListening
                ? 'linear-gradient(135deg, #DC2626, #EF4444)'
                : 'linear-gradient(135deg, #1A5F1A, #10B981)',
              boxShadow: isListening ? '0 0 16px #DC262650' : '0 0 8px #10B98130',
            }}
          >
            {voiceState === 'requesting_permission' ? (
              <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : isListening ? (
              <span className="text-white text-xs">⏹</span>
            ) : (
              <span className="text-white text-xs">🎙</span>
            )}
          </button>

          {/* Send button */}
          <button
            id="agent-send-btn"
            onClick={() => sendMessage(input)}
            disabled={!input.trim() || isLoading}
            className="flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center transition-all duration-200 disabled:opacity-30"
            style={{
              background: 'linear-gradient(135deg, #10B981, #059669)',
              boxShadow: input.trim() ? '0 0 12px #10B98150' : 'none',
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <path d="M22 2L11 13" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M22 2L15 22L11 13L2 9L22 2Z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        </div>

        <p className="text-[10px] text-slate-700 text-center mt-2">
          Motor Local-First · Procesado en Rust · Zero Privacy Egress · COPPA / GDPR-K compliant
        </p>
      </div>
    </div>
  );
}
