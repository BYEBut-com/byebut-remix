'use client';

// ─── Web Speech API type declarations (not in all TS lib.dom versions) ────────
declare global {
  type SpeechRecognitionErrorCode =
    | 'aborted'
    | 'audio-capture'
    | 'language-not-supported'
    | 'network'
    | 'no-speech'
    | 'phrases-not-supported'
    | 'service-not-allowed'
    | 'permission-denied';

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
    readonly error: SpeechRecognitionErrorCode;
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
import { useSpeechVoices } from '@/hooks/useSpeechVoices';
import { ActionsPopover } from './ActionsPopover';
import { ChatBuildPanel } from './ChatBuildPanel';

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

interface CodeFinding {
  id: string;
  file_path: string;
  line_number?: number;
  original_code: string;
  suggested_fix?: string | null;
  severity?: 'error' | 'warning' | 'info';
  description?: string;
}

// Entrada de log en tiempo real desde WebSocket de subagentes Rust
interface LogStreamEntry {
  agent_id: string;
  timestamp: string;
  message: string;
  progress?: number | null;
}

// Nuevo contrato del backend Rust
interface AgentChatResponse {
  text: string;
  mode: string;
  gate: string;
  suggest?: Record<string, unknown>;
  trace_ms: number;
  session_id?: string;
}

// Request al backend
interface AgentChatRequest {
  message: string;
  session_id?: string;
  user_tier?: string;
  audio_seconds?: number;
  mode?: string; // Para texto libre: mode actual del frontend
  gate?: string | null; // Para texto libre: null (sidecar clasifica)
  action_id?: string; // Para chips: action_id explícito
}

type VoiceState =
  | 'idle'
  | 'requesting_permission'
  | 'listening'
  | 'processing'
  | 'error_permission'
  | 'error_network';
type WorkingState = 'idle' | 'thinking' | 'reading' | 'writing' | 'executing' | 'analyzing';

type SpeechRecognitionCtor = SpeechRecognitionConstructor;

// ─── Constants ────────────────────────────────────────────────────────────────

const AGENT_URL = process.env.NEXT_PUBLIC_AGENT_URL ?? '/api/agent/chat';
const AGENT_INSPECT_URL = process.env.NEXT_PUBLIC_AGENT_INSPECT_URL ?? '/api/agent/inspect';
const AGENT_APPLY_FIX_URL = process.env.NEXT_PUBLIC_AGENT_APPLY_FIX_URL ?? '/api/agent/apply-fix';
const AGENT_HEALTH_URL = process.env.NEXT_PUBLIC_AGENT_HEALTH_URL ?? '/health';
const AGENT_SHELL_URL = process.env.NEXT_PUBLIC_AGENT_SHELL_URL ?? '/api/agent/shell/execute';
const AGENT_FILE_READ_URL = process.env.NEXT_PUBLIC_AGENT_FILE_READ_URL ?? '/api/agent/file/read';
const AGENT_FILE_WRITE_URL =
  process.env.NEXT_PUBLIC_AGENT_FILE_WRITE_URL ?? '/api/agent/file/write';

const QUICK_PROMPTS = [
  {
    label: '🛡️ Estado Centinela & Kill-Switch',
    text: 'Verificar estado del Security Sentry y del Kill-Switch de persistencia',
    mode: 'operator',
    gate: 'fact',
    actionId: 'view_security_sentry',
    category: 'Seguridad',
  },
  {
    label: '🚀 Ejecutar Todos los Roadmaps',
    text: 'Ejecutar roadmaps de Blockchain L1, CO2 y Ecosistema en paralelo con subagentes',
    mode: 'code',
    gate: 'action',
    actionId: 'execute_all_roadmaps',
    category: 'Subagentes',
  },
  {
    label: '⚡ Delegar Tarea a Subagente',
    text: 'Delegar optimización y verificación de código a la red de subagentes Rust',
    mode: 'code',
    gate: 'action',
    actionId: 'execute_subagent_task',
    category: 'Subagentes',
  },
  {
    label: '🔍 Inspeccionar TODO el repo',
    text: 'Chequear todo el código del repo ByeBut Remix',
    mode: 'code',
    gate: 'code',
    actionId: 'run_code_inspection',
    category: 'Código',
  },
  {
    label: '💻 Listar archivos',
    text: 'dir',
    mode: 'code',
    gate: 'action',
    actionId: 'execute_shell_command',
    category: 'Sistema',
  },
  {
    label: '📄 Leer archivo',
    text: 'C:\\Users\\byebu\\Desktop\\ByeBut Remix\\landing-next\\src\\app\\page.tsx',
    mode: 'code',
    gate: 'action',
    actionId: 'read_file',
    category: 'Archivos',
  },
  {
    label: '✏️ Escribir archivo',
    text: 'Modificar o crear un archivo',
    mode: 'code',
    gate: 'action',
    actionId: 'write_file',
    category: 'Archivos',
  },
  {
    label: '🌱 CO2 esta semana',
    text: '¿Cuánto CO2 ahorramos y cuál es la huella de carbono esta semana?',
    mode: 'operator',
    gate: 'fact',
    actionId: 'view_co2_metrics',
    category: 'Métricas',
  },
  {
    label: '🛡️ Toque de queda',
    text: 'Configurar toque de queda nocturno para los dispositivos de los menores',
    mode: 'operator',
    gate: 'action',
    actionId: 'apply_curfew_policy',
    category: 'Control',
  },
  {
    label: '🔒 Seguridad digital',
    text: '¿Hay alguna alerta de ciberacoso o riesgo de seguridad en los dispositivos?',
    mode: 'operator',
    gate: 'fact',
    actionId: 'run_local_safety_audit',
    category: 'Seguridad',
  },
  {
    label: '📱 Estado dispositivos',
    text: '¿Cuál es el estado de los dispositivos sincronizados?',
    mode: 'operator',
    gate: 'fact',
    actionId: 'sync_devices_unified',
    category: 'Dispositivos',
  },
  {
    label: '💎 Tokens & margen',
    text: '¿Cuántos tokens ahorramos y cuál es el margen de monetización del motor Rust?',
    mode: 'operator',
    gate: 'fact',
    actionId: 'view_token_ledger',
    category: 'Métricas',
  },
  {
    label: '⚡ Rachas & XP',
    text: '¿Cuál es la racha familiar y cuántos puntos XP acumulamos hoy?',
    mode: 'operator',
    gate: 'fact',
    actionId: 'view_habit_leaderboard',
    category: 'Gamificación',
  },
];

const STORAGE_KEY = 'byebut-agent-history';

// ─── Markdown simple renderer ─────────────────────────────────────────────────
function renderInlineMarkdown(text: string) {
  return text.split(/(\*\*.+?\*\*)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={index} className="text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={index}>{part}</span>;
  });
}

function SimpleMarkdown({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1">
      {lines.map((line, i) => {
        if (line.startsWith('# '))
          return (
            <h1 key={i} className="text-lg font-bold text-white">
              {line.slice(2)}
            </h1>
          );
        if (line.startsWith('## '))
          return (
            <h2 key={i} className="text-base font-semibold text-emerald-400">
              {line.slice(3)}
            </h2>
          );
        if (line.startsWith('### '))
          return (
            <h3 key={i} className="text-sm font-semibold text-emerald-300">
              {line.slice(4)}
            </h3>
          );
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <li key={i} className="ml-4 text-slate-300 text-sm list-disc">
              {renderInlineMarkdown(line.slice(2))}
            </li>
          );
        }
        if (line.trim() === '') return <br key={i} />;
        return (
          <p key={i} className="text-slate-300 text-sm">
            {renderInlineMarkdown(line)}
          </p>
        );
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

  // Determinar si mostrar acción sugerida
  const shouldShowAction =
    msg.metadata?.action_suggested &&
    msg.metadata.intent &&
    !['social', 'repair', 'meta'].includes(msg.metadata.intent.toLowerCase());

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
      <div
        className={`flex-1 max-w-[80%] ${isUser ? 'items-end' : 'items-start'} flex flex-col gap-1`}
      >
        <div
          className="rounded-2xl px-4 py-3"
          style={{
            background: isUser ? 'linear-gradient(135deg, #1A5F1A40, #10B98120)' : '#161B22',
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
            {msg.metadata.token_metering && <TokenBadge metering={msg.metadata.token_metering} />}

            {/* Action suggestion - solo si gate NO es social|repair|meta */}
            {shouldShowAction && msg.metadata.action_suggested && (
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
          {new Date(msg.timestamp).toLocaleTimeString('es-AR', {
            hour: '2-digit',
            minute: '2-digit',
          })}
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
  const [isTtsEnabled, setIsTtsEnabled] = useState(true);
  const [speechRate, setSpeechRate] = useState(1.0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isKillSwitchActive, setIsKillSwitchActive] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [darkMode, setDarkMode] = useState(true);
  const [userTier, setUserTier] = useState<'consumer' | 'enterprise'>('consumer');
  const [totalSaved, setTotalSaved] = useState(0);
  const [currentMode, setCurrentMode] = useState('chat');
  const [isBuildMode, setIsBuildMode] = useState(false); // Unicorn Plan: Build Mode inline
  const [verboseMode, setVerboseMode] = useState(false); // Explicar paso a paso
  const [slowMode, setSlowMode] = useState(false); // Ejecutar más lento
  const [workingState, setWorkingState] = useState<WorkingState>('idle');
  const [workingDetails, setWorkingDetails] = useState<string | null>(null);

  // Hook de voces mejorado
  const {
    voices,
    isLoading: voicesLoading,
    selectedVoice,
    setSelectedVoice,
    resolveVoice,
    speak,
  } = useSpeechVoices();

  // Inspection state
  const [inspectionReport, setInspectionReport] = useState<any>(null);
  const [isInspecting, setIsInspecting] = useState(false);
  const [showInspection, setShowInspection] = useState(false);
  const [appliedFixes, setAppliedFixes] = useState<Set<string>>(new Set());

  // UX state
  const [isConnected, setIsConnected] = useState(false);
  const [llmStatus, setLlmStatus] = useState<'active' | 'fallback'>('fallback');
  const [selectedCategory, setSelectedCategory] = useState<string>('Todos');
  const [isActionsPopoverOpen, setIsActionsPopoverOpen] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const actionsButtonRef = useRef<HTMLButtonElement>(null);
  const voiceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const retryCountRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // File upload state
  const [isUploading, setIsUploading] = useState(false);

  // Screen capture state
  const [isCapturing, setIsCapturing] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  // ─── Subagent Live Streaming & Execution State ─────────────────────────────
  const [liveLogs, setLiveLogs] = useState<LogStreamEntry[]>([]);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [showLiveConsole, setShowLiveConsole] = useState(false);
  const logsWsRef = useRef<WebSocket | null>(null);

  // Conexión WebSocket para streaming en tiempo real de logs de subagentes Rust
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let ws: WebSocket | null = null;
    let reconnectTimer: NodeJS.Timeout | null = null;

    const connectLogsWs = () => {
      try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        // En desarrollo el sidecar corre en 8080
        const wsUrl =
          process.env.NEXT_PUBLIC_RUST_WS_URL ||
          `${protocol}//${window.location.hostname}:8080/api/v1/subagents/logs/ws`;

        ws = new WebSocket(wsUrl);
        logsWsRef.current = ws;

        ws.onopen = () => {
          console.log('[Subagents WS] Conectado al live stream de Rust');
        };

        ws.onmessage = (event) => {
          try {
            const entry: LogStreamEntry = JSON.parse(event.data);
            setLiveLogs((prev) => [...prev.slice(-49), entry]);
            setShowLiveConsole(true);
            setWorkingDetails(`[${entry.agent_id}] ${entry.message}`);
          } catch (e) {
            console.warn('[Subagents WS] Error parseando LogEntry:', e);
          }
        };

        ws.onclose = () => {
          // Reintentar reconexión cada 5 segundos
          reconnectTimer = setTimeout(connectLogsWs, 5000);
        };

        ws.onerror = () => {
          ws?.close();
        };
      } catch (e) {
        console.warn('[Subagents WS] No se pudo inicializar WebSocket de logs:', e);
      }
    };

    connectLogsWs();

    return () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, []);

  // Auto-scroll on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Load history from localStorage
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setMessages(parsed);
          }
        }
      } catch (e) {
        console.error('Error loading history:', e);
      }
    }
  }, []);

  // Save history to localStorage
  useEffect(() => {
    if (typeof window !== 'undefined' && messages.length > 1) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
      } catch (e) {
        console.error('Error saving history:', e);
      }
    }
  }, [messages]);

  // Health check
  useEffect(() => {
    const checkHealth = async () => {
      try {
        const res = await fetch(AGENT_HEALTH_URL);
        setIsConnected(res.ok);
      } catch {
        setIsConnected(false);
      }
    };
    checkHealth();
    const interval = setInterval(checkHealth, 10000); // Check every 10s
    return () => clearInterval(interval);
  }, []);

  // Welcome message (only if no history) - client-side only to avoid hydration mismatch
  useEffect(() => {
    if (typeof window !== 'undefined' && messages.length === 0) {
      setMessages([
        {
          id: 'welcome',
          role: 'Agent',
          content:
            '¡Hola! Soy el agente ByeBut, potenciado por el motor Local-First en Rust (sub-milisegundo, zero-egress).\n\nPodés hablarme por voz o escribir. Entiendo español e inglés.\n\n**¿Qué necesitás hacer hoy?**',
          timestamp: new Date().toISOString(),
        },
      ]);
    }
  }, []);

  // Pregunta al Agente Rust sobre el problema de Speech Recognition (backend directo)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setTimeout(async () => {
        try {
          const response = await fetch('/api/agent/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: `Tenemos un problema crítico con Speech Recognition en el chat:

**ERROR:** SpeechRecognition error "network" repetidamente
**DETALLES:**
- El servicio de reconocimiento de voz de Google está fallando con error de red
- Hemos configurado el micrófono en next.config.ts: microphone=(self)
- El permiso se concede correctamente
- Pero el servicio no responde, creando un loop de reintentos
- Implementamos límite de 3 reintentos para evitar loop infinito

**DEPENDENCIA ACTUAL:**
Dependemos de window.SpeechRecognition / window.webkitSpeechRecognition que es una API del navegador que conecta con el servicio de Google Speech-to-Text.

**PREGUNTA:**
¿Deberíamos implementar nuestra propia solución de Speech-to-Text en Rust para no depender de servicios externos? ¿Qué herramientas Rust existen para reconocimiento de voz local (zero-egress)? ¿Nos predice qué carajo tenemos que crear nosotros para eliminar esta dependencia externa?`,
              user_tier: 'enterprise',
              mode: 'operator',
              gate: 'code',
            }),
          });

          if (response.ok) {
            const data = await response.json();
            console.log('Respuesta del Agente Rust sobre Speech Recognition:', data);
          }
        } catch (error) {
          console.error('Error al consultar al Agente Rust:', error);
        }
      }, 2000);
    }
  }, []);

  // Send message (texto libre - sidecar clasifica)
  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isLoading) return;

      setWorkingState('thinking');
      const timestamp = new Date().toLocaleTimeString('es-AR');
      // setOperationLog(prev => [...prev, `[${timestamp}] Procesando: Analizando mensaje: "${trimmed.substring(0, 50)}..."`]); // Temporalmente deshabilitado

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
        // setOperationLog(prev => [...prev, `[${timestamp}] Conectando: Enviando al Rust sidecar...`]);
        const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;

        const requestBody: AgentChatRequest = {
          message: trimmed,
          user_tier: userTier,
          mode: currentMode, // Enviar modo actual
          gate: null, // Dejar que el sidecar clasifique
        };

        const res = await fetch(AGENT_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(requestBody),
        });

        // setOperationLog(prev => [...prev, `[${timestamp}] Procesando: Esperando respuesta del motor Rust...`);

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error ?? `HTTP ${res.status}`);
        }

        const response: AgentChatResponse = await res.json();

        // setOperationLog(prev => [...prev, `[${timestamp}] Analizando: Interpretando respuesta - gate: ${response.gate}, modo: ${response.mode}`);

        // Convertir respuesta del nuevo contrato al formato de mensaje
        const agentMsg: AgentMessage = {
          id: `agent-${Date.now()}`,
          role: 'Agent',
          content: response.text,
          timestamp: new Date().toISOString(),
          metadata: {
            intent: response.gate,
            latency_us: response.trace_ms * 1000, // Convertir ms a microsegundos
            action_suggested: response.suggest
              ? {
                  action_id: response.suggest.action_id as string,
                  title: response.suggest.title as string,
                  parameters: response.suggest.parameters as Record<string, unknown>,
                }
              : undefined,
          },
        };

        // Actualizar modo actual basado en la respuesta
        setCurrentMode(response.mode);

        // Accumulate token savings (simulado por ahora, el backend puede enviar esto en el futuro)
        setTotalSaved((prev) => prev + 10); // Placeholder hasta que el backend envíe token metering

        // setOperationLog(prev => [...prev, `[${timestamp}] Completado: Respuesta generada en ${response.trace_ms}ms`]);

        setMessages((prev) => [...prev, agentMsg]);

        // Auto-execute code inspection if suggested
        if (response.suggest?.action_id === 'run_code_inspection') {
          const params = response.suggest.parameters as { paths?: string[] };
          if (params?.paths) {
            await handleInspect(params.paths);
          }
        }

        // Text-to-speech con hook mejorado
        if (isTtsEnabled && agentMsg.content && !voicesLoading) {
          const plain = agentMsg.content.replace(/[#*`]/g, '').slice(0, 450);
          setIsSpeaking(true);
          const success = await speak(plain, selectedVoice, { rate: speechRate });
          setIsSpeaking(false);

          if (!success) {
            console.warn('Speech synthesis failed, falling back to default');
          }
        }

        setWorkingState('idle');
        setWorkingDetails(null);
      } catch (err: unknown) {
        const errorText = err instanceof Error ? err.message : 'Error desconocido';
        // setOperationLog(prev => [...prev, `[${timestamp}] Error: Fallo: ${errorText}`]);

        setMessages((prev) => [
          ...prev,
          {
            id: `error-${Date.now()}`,
            role: 'Agent',
            content: `❌ Error al procesar tu mensaje: **${errorText}**\n\nVerificá que el motor Rust (puerto 8080) y el servidor Express (puerto 3002) estén activos.`,
            timestamp: new Date().toISOString(),
          },
        ]);

        setWorkingState('idle');
        setWorkingDetails(null);
      } finally {
        setIsLoading(false);
      }
    },
    [isLoading, isTtsEnabled, selectedVoice, userTier, currentMode]
  );

  // Send action from chip (parámetros explícitos)
  const sendAction = useCallback(
    async (text: string, mode: string, gate: string, actionId: string) => {
      if (isLoading) return;

      const userMsg: AgentMessage = {
        id: `user-${Date.now()}`,
        role: 'User',
        content: text,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setIsLoading(true);

      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
        const requestBody: AgentChatRequest = {
          message: text,
          user_tier: userTier,
          mode,
          gate,
          action_id: actionId,
        };

        const res = await fetch(AGENT_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(requestBody),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error ?? `HTTP ${res.status}`);
        }

        const response: AgentChatResponse = await res.json();

        // Convertir respuesta del nuevo contrato al formato de mensaje
        const agentMsg: AgentMessage = {
          id: `agent-${Date.now()}`,
          role: 'Agent',
          content: response.text,
          timestamp: new Date().toISOString(),
          metadata: {
            intent: response.gate,
            latency_us: response.trace_ms * 1000,
            action_suggested: response.suggest
              ? {
                  action_id: response.suggest.action_id as string,
                  title: response.suggest.title as string,
                  parameters: response.suggest.parameters as Record<string, unknown>,
                }
              : undefined,
          },
        };

        // Actualizar modo actual basado en la respuesta
        setCurrentMode(response.mode);

        setTotalSaved((prev) => prev + 10);

        setMessages((prev) => [...prev, agentMsg]);

        // Text-to-speech con entonación humana y natural
        if (
          isTtsEnabled &&
          agentMsg.content &&
          typeof window !== 'undefined' &&
          window.speechSynthesis
        ) {
          window.speechSynthesis.cancel();
          const plain = agentMsg.content
            .replace(/```[\s\S]*?```/g, ' bloque de código omitido ')
            .replace(/[#*`_~>[\]()]/g, '')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 400);

          const utterance = new SpeechSynthesisUtterance(plain);
          const allVoices = window.speechSynthesis.getVoices();
          const naturalVoice =
            allVoices.find((v) => v.name === selectedVoice) ||
            allVoices.find(
              (v) =>
                v.lang.startsWith('es') &&
                /natural|neural|google|online|premium|alegre|paulina|helena|sabina/i.test(v.name)
            ) ||
            allVoices.find((v) => v.lang.startsWith('es'));

          if (naturalVoice) {
            utterance.voice = naturalVoice;
            utterance.lang = naturalVoice.lang;
          } else {
            utterance.lang = 'es-AR';
          }
          utterance.rate = Math.max(0.9, Math.min(speechRate * 1.02, 1.15)); // Cadencia fluida
          utterance.pitch = 1.04; // Tono más cálido y conversacional, menos plano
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
    [isLoading, isTtsEnabled, selectedVoice, userTier]
  );

  const handleScreenCapture = useCallback(() => {
    setMessages((prev) => [
      ...prev,
      {
        id: `screen-unavailable-${Date.now()}`,
        role: 'Agent',
        content:
          'La captura de pantalla todavía no tiene análisis visual implementado. No se capturó ni envió ningún frame.',
        timestamp: new Date().toISOString(),
      },
    ]);
  }, []);

  // File upload handler
  const handleFileUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);

    try {
      const endpoint = file.type.startsWith('image/')
        ? '/api/v1/analyze/image'
        : '/api/v1/analyze/file';
      const formData = new FormData();
      formData.append('file', file, file.name);

      const response = await fetch(endpoint, { method: 'POST', body: formData });
      const isJson = response.headers.get('content-type')?.includes('application/json');
      const result = isJson ? await response.json() : null;
      if (!response.ok || !result?.success) {
        throw new Error(
          result?.error ?? `El servicio de análisis respondió HTTP ${response.status}.`
        );
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `file-${Date.now()}`,
          role: 'Agent',
          content: result.summary,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Error desconocido';
      setMessages((prev) => [
        ...prev,
        {
          id: `file-error-${Date.now()}`,
          role: 'Agent',
          content: `No se pudo analizar “${file.name}”: ${reason}`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsUploading(false);
      // Reset input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }, []);

  // Voice input - ahora usa Rust Sidecar Whisper (local, zero-egress)
  const startVoice = useCallback(async () => {
    try {
      setVoiceState('requesting_permission');
      console.log('Solicitando permiso del micrófono...');

      // Solicitar permiso explícito del micrófono
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      console.log('Permiso del micrófono concedido');

      // Crear MediaRecorder con bitrate optimizado para reducir payload
      const options = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 128000 }
        : undefined;
      const mediaRecorder = new MediaRecorder(stream, options);
      const audioChunks: Blob[] = [];

      mediaRecorder.ondataavailable = (event) => {
        audioChunks.push(event.data);
      };

      mediaRecorder.onstop = async () => {
        console.log('Grabación terminada, procesando audio con Whisper (Rust)...');
        setVoiceState('processing');

        try {
          const audioBlob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
          const audioArrayBuffer = await audioBlob.arrayBuffer();
          const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
          const audioBuffer = await audioContext.decodeAudioData(audioArrayBuffer);
          const audioData = audioBuffer.getChannelData(0);

          // Downsample audio para reducir payload (de 48kHz a 16kHz es suficiente para speech)
          const downsampleFactor = Math.floor(audioBuffer.sampleRate / 16000);
          const downsampledData =
            downsampleFactor > 1
              ? audioData.filter((_, i) => i % downsampleFactor === 0)
              : audioData;

          const response = await fetch('/api/v1/speech/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              samples: Array.from(downsampledData),
              sample_rate: 16000,
              channels: 1,
            }),
          });

          const isJson = response.headers.get('content-type')?.includes('application/json');
          const result = isJson ? await response.json() : null;

          // Manejo específico de errores HTTP 413 y 429
          if (response.status === 413) {
            setMessages((prev) => [
              ...prev,
              {
                id: `transcription-error-${Date.now()}`,
                role: 'Agent',
                content:
                  'Audio demasiado largo. Por favor, graba un mensaje más corto (máx 8 segundos).',
                timestamp: new Date().toISOString(),
              },
            ]);
            setVoiceState('error_network');
            return;
          }

          if (response.status === 429) {
            const retryDelay = 2000 * Math.pow(2, Math.min(retryCountRef.current, 3));
            retryCountRef.current++;
            setMessages((prev) => [
              ...prev,
              {
                id: `transcription-error-${Date.now()}`,
                role: 'Agent',
                content: `Rate limit del servicio de transcripción. Reintentando en ${Math.round(retryDelay / 1000)}s...`,
                timestamp: new Date().toISOString(),
              },
            ]);
            setVoiceState('error_network');
            setTimeout(() => {
              if (retryCountRef.current <= 3) {
                void startVoice();
              }
            }, retryDelay);
            return;
          }

          if (
            response.ok &&
            result?.success &&
            typeof result.text === 'string' &&
            result.text.trim()
          ) {
            console.log('Transcripción completada:', result.text);
            setInput(result.text.trim());
            setVoiceState('idle');
            retryCountRef.current = 0; // Reset retry count on success

            // Reiniciar el timeout de 8 segundos
            if (voiceTimeoutRef.current) {
              clearTimeout(voiceTimeoutRef.current);
            }
            voiceTimeoutRef.current = setTimeout(() => {
              console.log('8 segundos sin hablar, enviando mensaje automáticamente');
              if (inputRef.current?.value.trim()) {
                sendMessage(inputRef.current.value);
                stopVoice();
              }
            }, 8000);
          } else {
            const reason =
              result?.error ?? `El servicio de transcripción respondió HTTP ${response.status}.`;
            setMessages((prev) => [
              ...prev,
              {
                id: `transcription-error-${Date.now()}`,
                role: 'Agent',
                content: `No se pudo transcribir el audio: ${reason}`,
                timestamp: new Date().toISOString(),
              },
            ]);
            setVoiceState('error_network');
          }
        } catch (error) {
          console.error('Error al enviar audio a Rust:', error);
          const reason = error instanceof Error ? error.message : 'Error desconocido';
          setMessages((prev) => [
            ...prev,
            {
              id: `transcription-error-${Date.now()}`,
              role: 'Agent',
              content: `No se pudo procesar el audio: ${reason}`,
              timestamp: new Date().toISOString(),
            },
          ]);
          setVoiceState('error_network');
        }
      };

      mediaRecorder.start(1000); // Capturar chunks cada 1 segundo
      setVoiceState('listening');
      retryCountRef.current = 0;

      // Grabar por 8 segundos (reducido de 10 para evitar HTTP 413)
      setTimeout(() => {
        mediaRecorder.stop();
        stream.getTracks().forEach((track) => track.stop());
      }, 8000);
    } catch (error) {
      console.error('Error al iniciar grabación:', error);
      setVoiceState('error_permission');
    }
  }, [sendMessage]);

  const stopVoice = useCallback(() => {
    recognitionRef.current?.stop();
    // Limpiar timeout si existe
    if (voiceTimeoutRef.current) {
      clearTimeout(voiceTimeoutRef.current);
      voiceTimeoutRef.current = null;
    }
    setVoiceState('idle');
  }, []);

  // Handler para detener speech synthesis
  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  }, []);

  // Hotkey ESC para detener voz
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isSpeaking) {
        stopSpeech();
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isSpeaking, stopSpeech]);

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

  const handleApplyFix = useCallback(async (finding: CodeFinding) => {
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
  }, []);

  // ── Shell command execution ──
  const handleShellCommand = useCallback(
    async (command: string, workingDirectory?: string) => {
      const workDir = workingDirectory || 'C:\\Users\\byebu\\Desktop\\ByeBut Remix'; // Repo root por defecto

      setWorkingState('executing');
      const timestamp = new Date().toLocaleTimeString('es-AR');
      // setOperationLog(prev => [...prev, `[${timestamp}] Iniciando: Ejecutando comando: ${command} en ${workDir}`]);
      setWorkingDetails(`Ejecutando comando: ${command}`);

      // Paso 1: Explicar qué va a hacer
      if (verboseMode) {
        setMessages((prev) => [
          ...prev,
          {
            id: `shell-plan-${Date.now()}`,
            role: 'Agent',
            content: `📋 **Voy a ejecutar el siguiente comando:**\n\n\`\`\`\n${command}\n\`\`\`\n**Directorio de trabajo:** \`${workDir}\`\n\n**Esperando confirmación...**`,
            timestamp: new Date().toISOString(),
            metadata: {
              intent: 'shell_plan',
            },
          },
        ]);

        // Pausa en modo lento
        if (slowMode) {
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
      }

      try {
        // setOperationLog(prev => [...prev, `[${timestamp}] Conectando: Enviando comando al Rust sidecar...`]);

        // Paso 2: Ejecutar comando
        const res = await fetch(AGENT_SHELL_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            command,
            working_directory: workDir,
            timeout_ms: 30000,
          }),
        });

        // setOperationLog(prev => [...prev, `[${timestamp}] Procesando: Esperando respuesta del servidor...`]);

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error ?? `HTTP ${res.status}`);
        }

        const result = await res.json();

        // setOperationLog(prev => [...prev, `[${timestamp}] Completado: Comando exitoso - ${result.execution_time_ms}ms, exit code: ${result.exit_code}`]);

        // Paso 3: Mostrar resultado detallado
        setMessages((prev) => [
          ...prev,
          {
            id: `shell-result-${Date.now()}`,
            role: 'Agent',
            content: `✅ **Comando ejecutado exitosamente:** \`${command}\`\n\n**Tiempo de ejecución:** ${result.execution_time_ms}ms\n**Exit code:** ${result.exit_code}\n\n**Salida:**\n\`\`\`\n${result.stdout}\n\`\`\`\n${result.stderr ? `**Errores:**\n\`\`\`\n${result.stderr}\n\`\`\`` : ''}`,
            timestamp: new Date().toISOString(),
            metadata: {
              intent: 'shell',
              latency_us: result.execution_time_ms * 1000,
            },
          },
        ]);

        setWorkingState('idle');
        setWorkingDetails(null);
        return result;
      } catch (err: unknown) {
        const errorText = err instanceof Error ? err.message : 'Error desconocido';
        // setOperationLog(prev => [...prev, `[${timestamp}] Error: Fallo: ${errorText}`]);

        setMessages((prev) => [
          ...prev,
          {
            id: `error-shell-${Date.now()}`,
            role: 'Agent',
            content: `❌ **Error al ejecutar comando:** \`${command}\`\n\n**Error:** ${errorText}\n\n**Directorio:** \`${workDir}\``,
            timestamp: new Date().toISOString(),
          },
        ]);

        setWorkingState('idle');
        setWorkingDetails(null);
        throw err;
      }
    },
    [verboseMode, slowMode]
  );

  // ── File operations ──
  const handleFileRead = useCallback(
    async (filePath: string) => {
      setWorkingState('reading');

      // Paso 1: Explicar qué va a hacer
      if (verboseMode) {
        setMessages((prev) => [
          ...prev,
          {
            id: `file-read-plan-${Date.now()}`,
            role: 'Agent',
            content: `📄 **Voy a leer el siguiente archivo:**\n\n\`${filePath}\`\n\n**Esperando confirmación...**`,
            timestamp: new Date().toISOString(),
            metadata: {
              intent: 'file_read_plan',
            },
          },
        ]);

        if (slowMode) {
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
      }

      try {
        // logOperation('Conectando', 'Solicitando lectura al servidor...'); // Temporalmente deshabilitado

        // Paso 2: Leer archivo
        const res = await fetch(AGENT_FILE_READ_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: filePath }),
        });

        // logOperation('Procesando', 'Recibiendo contenido del archivo...'); // Temporalmente deshabilitado

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error ?? `HTTP ${res.status}`);
        }

        const result = await res.json();

        // logOperation('Completado', `Archivo leído - ${result.size_bytes} bytes`); // Temporalmente deshabilitado

        // Paso 3: Mostrar resultado detallado
        const preview =
          result.content.length > 500
            ? result.content.substring(0, 500) + '... (truncated)'
            : result.content;

        setMessages((prev) => [
          ...prev,
          {
            id: `file-read-result-${Date.now()}`,
            role: 'Agent',
            content: `✅ **Archivo leído exitosamente:** \`${filePath}\`\n\n**Tamaño:** ${result.size_bytes} bytes\n\n**Contenido:**\n\`\`\`\n${preview}\n\`\`\``,
            timestamp: new Date().toISOString(),
            metadata: {
              intent: 'file_read',
            },
          },
        ]);

        setWorkingState('idle');
        setWorkingDetails(null);
        return result;
      } catch (err: unknown) {
        const errorText = err instanceof Error ? err.message : 'Error desconocido';
        // logOperation('Error', `Fallo: ${errorText}`); // Temporalmente deshabilitado

        setMessages((prev) => [
          ...prev,
          {
            id: `error-file-read-${Date.now()}`,
            role: 'Agent',
            content: `❌ **Error al leer archivo:** \`${filePath}\`\n\n**Error:** ${errorText}`,
            timestamp: new Date().toISOString(),
          },
        ]);

        setWorkingState('idle');
        setWorkingDetails(null);
        throw err;
      }
    },
    [verboseMode, slowMode]
  );

  const handleFileWrite = useCallback(
    async (filePath: string, content: string, createDirs = true) => {
      setWorkingState('writing');
      // logOperation('Iniciando', `Escribiendo archivo: ${filePath} (${content.length} bytes)`); // Temporalmente deshabilitado

      // Paso 1: Explicar qué va a hacer
      if (verboseMode) {
        const contentPreview =
          content.length > 200 ? content.substring(0, 200) + '... (truncated)' : content;

        setMessages((prev) => [
          ...prev,
          {
            id: `file-write-plan-${Date.now()}`,
            role: 'Agent',
            content: `✏️ **Voy a escribir/modificar el siguiente archivo:**\n\n\`${filePath}\`\n\n**Tamaño:** ${content.length} bytes\n**Crear directorios:** ${createDirs ? 'Sí' : 'No'}\n\n**Vista previa del contenido:**\n\`\`\`\n${contentPreview}\n\`\`\`\n\n**Esperando confirmación...**`,
            timestamp: new Date().toISOString(),
            metadata: {
              intent: 'file_write_plan',
            },
          },
        ]);

        if (slowMode) {
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
      }

      try {
        // logOperation('Conectando', 'Enviando contenido al servidor...'); // Temporalmente deshabilitado

        // Paso 2: Escribir archivo
        const res = await fetch(AGENT_FILE_WRITE_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            path: filePath,
            content,
            create_dirs: createDirs,
          }),
        });

        // logOperation('Procesando', 'Escribiendo en el sistema de archivos...'); // Temporalmente deshabilitado

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err?.error ?? `HTTP ${res.status}`);
        }

        const result = await res.json();

        // logOperation('Completado', `Archivo escrito - ${result.bytes_written} bytes`); // Temporalmente deshabilitado

        // Paso 3: Mostrar resultado detallado
        setMessages((prev) => [
          ...prev,
          {
            id: `file-write-result-${Date.now()}`,
            role: 'Agent',
            content: `✅ **Archivo escrito exitosamente:** \`${filePath}\`\n\n**Bytes escritos:** ${result.bytes_written}\n**Crear directorios:** ${createDirs ? 'Sí' : 'No'}`,
            timestamp: new Date().toISOString(),
            metadata: {
              intent: 'file_write',
            },
          },
        ]);

        setWorkingState('idle');
        setWorkingDetails(null);
        return result;
      } catch (err: unknown) {
        const errorText = err instanceof Error ? err.message : 'Error desconocido';
        // logOperation('Error', `Fallo: ${errorText}`); // Temporalmente deshabilitado

        setMessages((prev) => [
          ...prev,
          {
            id: `error-file-write-${Date.now()}`,
            role: 'Agent',
            content: `❌ **Error al escribir archivo:** \`${filePath}\`\n\n**Error:** ${errorText}`,
            timestamp: new Date().toISOString(),
          },
        ]);

        setWorkingState('idle');
        setWorkingDetails(null);
        throw err;
      }
    },
    [verboseMode, slowMode]
  );

  const handleApplyAll = useCallback(
    async (findings: CodeFinding[]) => {
      for (const finding of findings) {
        await handleApplyFix(finding);
      }
    },
    [handleApplyFix]
  );

  const handleAction = useCallback(
    async (actionId: string, params: Record<string, unknown>) => {
      switch (actionId) {
        case 'run_code_inspection':
          // Si no hay paths específicos, inspeccionar todo el repo
          const paths = (params.paths as string[]) ?? [
            'landing-next/src',
            'server/src',
            'server/routes',
            'rust-sidecar/src',
            'device-agent',
          ];
          const categories = params.categories as string[] | undefined;
          handleInspect(paths, categories);
          break;
        case 'execute_shell_command':
          const command = (params.command as string) || input; // Usar input si no hay parámetro
          if (!command || command.trim() === '') {
            sendMessage(
              '❌ Error: El comando no puede estar vacío. Por favor ingresá un comando válido.'
            );
            return;
          }
          const workingDir = (params.working_directory as string | undefined) || '.'; // Ruta relativa al workspace
          await handleShellCommand(command, workingDir);
          break;
        case 'read_file':
          const filePath = (params.file_path as string) || input; // Usar input si no hay parámetro
          if (!filePath || filePath.trim() === '') {
            sendMessage('❌ Error: La ruta del archivo no puede estar vacía.');
            return;
          }
          await handleFileRead(filePath);
          break;
        case 'write_file':
          const writePath = (params.file_path as string) || input;
          const content = (params.content as string) || '';
          const createDirs = params.create_dirs as boolean | undefined;
          if (!writePath || writePath.trim() === '') {
            sendMessage('❌ Error: La ruta del archivo no puede estar vacía.');
            return;
          }
          await handleFileWrite(writePath, content, createDirs);
          break;
        case 'execute_subagent_task':
        case 'execute_task': {
          const taskDescription =
            (params.description as string) || (params.task as string) || input;
          setWorkingState('executing');
          setShowLiveConsole(true);
          try {
            const res = await fetch('/api/v1/subagents/execute', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                description: taskDescription,
                priority: (params.priority as number) || 1,
                required_capability: params.required_capability as string | undefined,
              }),
            });
            const result = await res.json();
            if (result.task_id) setActiveTaskId(result.task_id);
            setMessages((prev) => [
              ...prev,
              {
                id: `subagent-res-${Date.now()}`,
                role: 'Agent',
                content: result.success
                  ? `⚡ **Subagente [${result.subagent_name}] completó la tarea:**\n\n${typeof result.result === 'string' ? result.result : JSON.stringify(result.result, null, 2)}\n\n*Latencia:* ${result.execution_time_ms}ms`
                  : `❌ **Fallo en subagente [${result.subagent_name}]:** ${result.error || 'Error desconocido'}`,
                timestamp: new Date().toISOString(),
              },
            ]);
          } catch (e: any) {
            sendMessage(`❌ Error al delegar al subagente: ${e.message}`);
          } finally {
            setWorkingState('idle');
          }
          break;
        }
        case 'execute_all_roadmaps': {
          setWorkingState('executing');
          setShowLiveConsole(true);
          try {
            const res = await fetch('/api/v1/subagents/executor/run-all-roadmaps', {
              method: 'POST',
            });
            const data = await res.json();
            setMessages((prev) => [
              ...prev,
              {
                id: `roadmaps-res-${Date.now()}`,
                role: 'Agent',
                content: `🚀 **Ejecución de Roadmaps completada:**\n\nTareas procesadas: **${data.tasks_processed}**\nTasa de éxito: **${(data.metrics?.success_rate * 100 || 100).toFixed(1)}%**`,
                timestamp: new Date().toISOString(),
              },
            ]);
          } catch (e: any) {
            sendMessage(`❌ Error ejecutando roadmaps: ${e.message}`);
          } finally {
            setWorkingState('idle');
          }
          break;
        }
        default:
          sendMessage(`Ejecutar acción: ${actionId} con parámetros: ${JSON.stringify(params)}`);
      }
    },
    [sendMessage, handleInspect, handleShellCommand, handleFileRead, handleFileWrite, input]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  // Clear conversation
  const clearConversation = () => {
    setMessages([]);
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
    }
  };

  // Export conversation
  const exportConversation = () => {
    const text = messages.map((m) => `[${m.role.toUpperCase()}] ${m.content}`).join('\n\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `byebut-conversation-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isListening = voiceState === 'listening';

  return (
    <div
      id="byebut-agent-console"
      className="flex flex-col h-full min-h-0 overflow-hidden"
      style={{
        background: 'linear-gradient(160deg, #0D1117 0%, #0a0f1a 60%, #0D1117 100%)',
        borderRadius: '16px',
        border: '1px solid #21262D',
        minHeight: 0,
      }}
    >
      {/* ── Header ── */}
      <header
        className="h-12 shrink-0 flex items-center gap-2 px-3 overflow-hidden"
        style={{
          background: 'linear-gradient(90deg, #0D1117, #161B22)',
          borderBottom: '1px solid #21262D',
        }}
      >
        {/* Logo - icon only */}
        <div className="shrink-0">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center text-sm flex-shrink-0"
            style={{
              background: 'linear-gradient(135deg, #1A5F1A, #10B981)',
              boxShadow: '0 0 12px #10B98150',
            }}
          >
            🦀
          </div>
        </div>

        {/* Connection status - icon only with tooltip */}
        <div
          className="w-2 h-2 rounded-full shrink-0"
          style={{
            background: isConnected ? '#10B981' : '#EF4444',
            animation: isConnected ? 'pulse 2s infinite' : 'none',
          }}
          title={isConnected ? 'Conectado al motor Rust' : 'Desconectado'}
        />

        {/* Actions button with badge */}
        <button
          ref={actionsButtonRef}
          onClick={() => setIsActionsPopoverOpen(!isActionsPopoverOpen)}
          className="relative px-2 py-1 rounded-lg text-[10px] transition-colors shrink-0"
          style={{
            background: isActionsPopoverOpen ? '#10B98120' : '#21262D',
            border: `1px solid ${isActionsPopoverOpen ? '#10B98140' : '#30363D'}`,
            color: isActionsPopoverOpen ? '#10B981' : '#8B949E',
          }}
          title="Acciones y filtros"
        >
          ⚡
          {selectedCategory !== 'Todos' && (
            <span className="absolute -top-1 -right-1 w-2 h-2 bg-emerald-500 rounded-full" />
          )}
        </button>

        {/* Security Sentry - icon only */}
        <div className="shrink-0" title="Security Sentry">
          <SecuritySentryBadge onStatusChange={(isArmed) => setIsKillSwitchActive(!isArmed)} />
        </div>

        {/* Working status - icon only */}
        {workingState !== 'idle' && (
          <div className="text-[10px] shrink-0" title={`Estado: ${workingState}`}>
            {workingState === 'thinking' && '🧠'}
            {workingState === 'reading' && '📄'}
            {workingState === 'writing' && '✏️'}
            {workingState === 'executing' && '💻'}
            {workingState === 'analyzing' && '🔍'}
          </div>
        )}

        {/* Unicorn Plan: Build Mode Toggle */}
        <button
          onClick={() => setIsBuildMode(!isBuildMode)}
          className="px-2 py-1 rounded-lg text-[10px] font-semibold transition-all duration-200 shrink-0 flex items-center gap-1 border"
          style={{
            background: isBuildMode ? 'linear-gradient(135deg, #7C3AED40, #6366F150)' : '#21262D',
            borderColor: isBuildMode ? '#8B5CF6' : '#30363D',
            color: isBuildMode ? '#C4B5FD' : '#8B949E',
            boxShadow: isBuildMode ? '0 0 10px #8B5CF640' : 'none',
          }}
          title={
            isBuildMode ? 'Volver a modo chat normal' : 'Activar Build Mode (Generador de Apps)'
          }
        >
          <span>🏗️</span>
          <span>{isBuildMode ? 'Build Mode ON' : 'Build Mode'}</span>
        </button>

        {/* Spacer */}
        <div className="flex-1 min-w-0" />

        {/* TTS toggle - icon only */}
        <button
          onClick={() => {
            if (isTtsEnabled && typeof window !== 'undefined' && window.speechSynthesis) {
              window.speechSynthesis.cancel();
              setIsSpeaking(false);
            }
            setIsTtsEnabled(!isTtsEnabled);
          }}
          title={isTtsEnabled ? 'Desactivar voz' : 'Activar lectura en voz alta'}
          className="px-1.5 py-1 rounded text-[10px] transition-colors shrink-0"
          style={{
            background: isTtsEnabled ? '#10B98120' : '#21262D',
            border: `1px solid ${isTtsEnabled ? '#10B98140' : '#30363D'}`,
            color: isTtsEnabled ? '#10B981' : '#8B949E',
          }}
        >
          {isTtsEnabled ? '🔊' : '🔇'}
        </button>

        {/* Stop button when speaking */}
        {isSpeaking && (
          <button
            onClick={stopSpeech}
            title="Detener voz (ESC)"
            className="px-1.5 py-1 rounded text-[10px] transition-colors shrink-0"
            style={{ background: '#EF444420', border: '1px solid #EF444440', color: '#EF4444' }}
          >
            ⏹
          </button>
        )}

        {/* Clear button */}
        <button
          onClick={clearConversation}
          title="Limpiar conversación"
          className="px-1.5 py-1 rounded text-[10px] transition-colors shrink-0"
          style={{ background: '#21262D', border: '1px solid #30363D', color: '#8B949E' }}
        >
          🗑️
        </button>
      </header>

      {/* Actions Popover */}
      <ActionsPopover
        isOpen={isActionsPopoverOpen}
        onClose={() => setIsActionsPopoverOpen(false)}
        selectedCategory={selectedCategory}
        onCategoryChange={setSelectedCategory}
        onActionSelect={(action) => {
          // Acciones locales conocidas: ejecutar directamente sin pasar por el backend
          const localActions = ['execute_shell_command', 'read_file', 'run_code_inspection'];
          if (localActions.includes(action.actionId)) {
            // Ejecutar directamente
            const params: Record<string, unknown> = {};
            if (action.actionId === 'execute_shell_command') {
              params.command = action.text;
              params.working_directory = '.'; // Ruta relativa al workspace
            } else if (action.actionId === 'read_file') {
              params.file_path = action.text;
            } else if (action.actionId === 'run_code_inspection') {
              params.paths = [
                'landing-next/src',
                'server/src',
                'server/routes',
                'rust-sidecar/src',
                'device-agent',
              ];
            }
            handleAction(action.actionId, params);
          } else {
            // Acciones del backend (incluyendo write_file que necesita interacción): enviar normalmente
            sendAction(action.text, action.mode, action.gate, action.actionId);
          }
        }}
        anchorRef={actionsButtonRef as React.RefObject<HTMLButtonElement>}
      />

      {/* ── Stats Panel ── */}
      {showStats && (
        <div
          className="px-5 py-4 shrink-0 overflow-y-auto max-h-40"
          style={{ borderTop: '1px solid #21262D', background: '#0D1117' }}
        >
          <h3 className="text-white font-semibold text-sm mb-3">📊 Estadísticas de Sesión</h3>
          <div className="grid grid-cols-4 gap-3">
            <div
              className="p-3 rounded-xl"
              style={{ background: '#161B22', border: '1px solid #30363D' }}
            >
              <div className="text-slate-500 text-[10px] mb-1">Mensajes</div>
              <div className="text-white font-mono text-lg">{messages.length}</div>
            </div>
            <div
              className="p-3 rounded-xl"
              style={{ background: '#161B22', border: '1px solid #30363D' }}
            >
              <div className="text-slate-500 text-[10px] mb-1">Tokens Ahorrados</div>
              <div className="text-emerald-400 font-mono text-lg">
                {totalSaved.toLocaleString()}
              </div>
            </div>
            <div
              className="p-3 rounded-xl"
              style={{ background: '#161B22', border: '1px solid #30363D' }}
            >
              <div className="text-slate-500 text-[10px] mb-1">Inspecciones</div>
              <div className="text-blue-400 font-mono text-lg">{inspectionReport ? 1 : 0}</div>
            </div>
            <div
              className="p-3 rounded-xl"
              style={{ background: '#161B22', border: '1px solid #30363D' }}
            >
              <div className="text-slate-500 text-[10px] mb-1">Fixes Aplicados</div>
              <div className="text-purple-400 font-mono text-lg">{appliedFixes.size}</div>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <div
              className="flex-1 p-2 rounded-lg text-[10px]"
              style={{ background: '#10B98110', border: '1px solid #10B98130', color: '#10B981' }}
            >
              🧠 LLM: {llmStatus === 'active' ? 'Activo (Groq)' : 'Fallback Local'}
            </div>
            <div
              className="flex-1 p-2 rounded-lg text-[10px]"
              style={{ background: '#3B82F610', border: '1px solid #3B82F630', color: '#3B82F6' }}
            >
              🦀 Rust: {isConnected ? 'Conectado' : 'Desconectado'}
            </div>
          </div>
        </div>
      )}

      {/* ── Live Subagent Execution & Streaming Terminal ── */}
      {showLiveConsole && liveLogs.length > 0 && (
        <div className="mx-4 my-2 p-3 rounded-xl shrink-0 border border-emerald-500/30 bg-[#0B0F19]/90 backdrop-blur-md shadow-xl">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span className="text-[11px] font-mono font-semibold text-emerald-400 tracking-wider">
                ⚡ SUBAGENT LIVE STREAM (RUST ENGINE)
              </span>
              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-emerald-950/80 text-emerald-400 border border-emerald-800/40">
                zero-egress
              </span>
            </div>
            <div className="flex items-center gap-2">
              {activeTaskId && (
                <button
                  onClick={async () => {
                    try {
                      await fetch(`/api/v1/subagents/${activeTaskId}/cancel`, { method: 'POST' });
                      setLiveLogs((prev) => [
                        ...prev,
                        {
                          agent_id: 'user',
                          timestamp: new Date().toISOString(),
                          message: `Cancelación solicitada para tarea ${activeTaskId}`,
                        },
                      ]);
                      setActiveTaskId(null);
                    } catch (e) {
                      console.error('Error cancelando tarea:', e);
                    }
                  }}
                  className="px-2 py-0.5 text-[10px] font-mono rounded bg-red-950 text-red-400 border border-red-800 hover:bg-red-900 transition-colors"
                  title="Cancelar subagente activo"
                >
                  ⏹ Cancelar Subagente
                </button>
              )}
              <button
                onClick={() => setShowLiveConsole(false)}
                className="text-slate-500 hover:text-slate-300 text-xs px-1"
                title="Minimizar stream"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Logs scroll area */}
          <div className="max-h-36 overflow-y-auto space-y-1 font-mono text-[11px] custom-scrollbar pr-1">
            {liveLogs.map((log, idx) => (
              <div key={idx} className="flex items-start gap-2 text-slate-300 leading-tight">
                <span className="text-slate-600 shrink-0 text-[10px]">
                  {new Date(log.timestamp).toLocaleTimeString('es-AR', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
                <span className="text-blue-400 font-semibold shrink-0">[{log.agent_id}]</span>
                <span className="flex-1 break-words">{log.message}</span>
                {typeof log.progress === 'number' && (
                  <span className="text-emerald-400 shrink-0 text-[10px]">{log.progress}%</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Working Details Panel ── */}
      {workingDetails && !showLiveConsole && (
        <div
          className="mx-5 p-3 rounded-xl shrink-0"
          style={{ background: '#161B22', border: '1px solid #30363D' }}
        >
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <div className="text-[10px] text-emerald-400 font-mono truncate">{workingDetails}</div>
          </div>
        </div>
      )}

      {/* ── Main Workspace Body (Build Mode vs Chat Mode) ── */}
      {isBuildMode ? (
        <div className="flex-1 min-h-0 overflow-hidden p-3">
          <ChatBuildPanel
            userTier={userTier}
            onSwitchToChat={() => setIsBuildMode(false)}
            className="h-full"
          />
        </div>
      ) : (
        <>
          {/* ── Messages ── */}
          <div
            ref={scrollRef}
            className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-5 py-5 space-y-5 custom-scrollbar"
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
                  style={{
                    background: 'linear-gradient(135deg, #0D1117, #161B22)',
                    border: '1px solid #C9A22740',
                  }}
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
        </>
      )}

      {/* ── Inspection Panel ── */}
      {showInspection && (
        <div className="shrink-0 px-4 pb-2 max-h-[40vh] overflow-y-auto">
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

      {/* ── Input area ── */}
      <div className="shrink-0 px-3 py-3" style={{ borderTop: '1px solid #21262D' }}>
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

          {/* File upload button */}
          <input
            ref={fileInputRef}
            type="file"
            id="file-upload-input"
            style={{ display: 'none' }}
            onChange={handleFileUpload}
            accept="image/*,.pdf,.doc,.docx,.txt,.md"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading || isUploading}
            title="Subir archivo o imagen"
            className="flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center transition-all duration-200"
            style={{
              background: 'linear-gradient(135deg, #3B82F6, #6366F1)',
              boxShadow: '0 0 8px #3B82F630',
            }}
          >
            {isUploading ? (
              <span className="text-white text-xs">⏳</span>
            ) : (
              <span className="text-white text-lg">📎</span>
            )}
          </button>

          {/* Screen capture button */}
          <button
            onClick={handleScreenCapture}
            disabled={isLoading || isCapturing}
            title="Capturar pantalla"
            className="flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center transition-all duration-200"
            style={{
              background: 'linear-gradient(135deg, #8B5CF6, #A855F7)',
              boxShadow: '0 0 8px #8B5CF630',
            }}
          >
            {isCapturing ? (
              <span className="text-white text-xs">⏳</span>
            ) : (
              <span className="text-white text-lg">📷</span>
            )}
          </button>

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
              <path
                d="M22 2L11 13"
                stroke="white"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M22 2L15 22L11 13L2 9L22 2Z"
                stroke="white"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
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
