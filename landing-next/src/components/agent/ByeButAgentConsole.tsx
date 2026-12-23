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

import { useState, useRef, useEffect, useCallback, type ReactNode } from 'react';
import { Mic, Square, Video, Send, StopCircle, X, Paperclip, Upload, Loader2 } from 'lucide-react';
import { VoiceWaveVisualizer } from './VoiceWaveVisualizer';
import { AgentActionCard } from './AgentActionCard';
import { CodeInspectionPanel } from './CodeInspectionPanel';
import { SecuritySentryBadge } from './SecuritySentryBadge';
import { useSpeechVoices } from '@/hooks/useSpeechVoices';
import { speakWithPiper } from '@/lib/piperTtsClient';
import { ActionsPopover } from './ActionsPopover';
import { ChatBuildPanel } from './ChatBuildPanel';
import { VectorHandAtom } from '@/components/brand/QuantumHandAtomLogo';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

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

interface VisualObservation {
  id: string;
  detail: string;
  location?: string;
}

interface VisualHypothesis {
  id: string;
  title: string;
  interpretation: string;
  evidence: Array<{
    observation_id: string;
    relation: 'supports' | 'contradicts' | 'uncertain';
    explanation: string;
  }>;
  alternative_readings: string[];
  evidence_fit: 'strong' | 'partial' | 'weak' | 'undetermined';
  image_prompt: string;
}

interface VisualAnalysis {
  schema_version: 'byebut.image-interpretation.v1';
  summary: string;
  observations: VisualObservation[];
  visible_text: string[];
  narrative_alignment: {
    supported_by_visual: string[];
    plausible_not_confirmed: string[];
    not_deducible_from_image: string[];
  };
  hypotheses: VisualHypothesis[];
  unknowns: string[];
  next_actions: string[];
  narration_text: string;
  user_narrative: string;
  confidence_calibrated: false;
}

interface VisualAnalysisResponse {
  success: boolean;
  analysis: VisualAnalysis;
  model: string;
  elapsed_ms: number;
  input_bytes: number;
  provider_kind: 'remote_multimodal';
}

interface GeneratedImageResponse {
  storage_url: string | null;
  provider: string;
  metadata?: {
    width?: number;
    height?: number;
    generation_time_ms?: number;
  };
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
  agent_name?: string; // Agente específico del Panteón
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
    label: '🧪 Ejecutar Tests Reales',
    text: 'Ejecutar tests del proyecto con TestExecutionAgent (cargo test, pytest, jest, etc.)',
    mode: 'code',
    gate: 'action',
    actionId: 'execute_subagent_task',
    category: 'Testing',
  },
  {
    label: '🔧 Auto-Reparar Errores',
    text: 'Detectar y reparar errores de compilación automáticamente con AutoRepairAgent',
    mode: 'code',
    gate: 'action',
    actionId: 'execute_subagent_task',
    category: 'Reparación',
  },
  {
    label: '🦀 Fix Errores Rust',
    text: 'Aplicar fixes específicos de Rust con CompilerFixAgent (cargo check, clippy)',
    mode: 'code',
    gate: 'action',
    actionId: 'execute_subagent_task',
    category: 'Reparación',
  },
  {
    label: '📦 Reparar Dependencias',
    text: 'Reparar errores de dependencias con DependencyFixAgent (Cargo.toml, package.json)',
    mode: 'code',
    gate: 'action',
    actionId: 'execute_subagent_task',
    category: 'Reparación',
  },
  {
    label: '🧹 Limpiar Warnings',
    text: 'Ejecutar rustfmt y clippy --fix para limpiar warnings con WarningCleanerAgent',
    mode: 'code',
    gate: 'action',
    actionId: 'execute_subagent_task',
    category: 'Formateo',
  },
  {
    label: '✨ Auto-Formatear Código',
    text: 'Formatear código automáticamente con AutoFormatAgent (rustfmt, prettier, black)',
    mode: 'code',
    gate: 'action',
    actionId: 'execute_subagent_task',
    category: 'Formateo',
  },
  {
    label: '🗄️ Validar Migraciones',
    text: 'Validar migraciones SQL antes de aplicar con MigrationValidatorAgent',
    mode: 'code',
    gate: 'action',
    actionId: 'execute_subagent_task',
    category: 'Base de Datos',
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

// ─── Premium CSS Keyframes (injectados en el DOM) ───────────────────────────────
const injectPremiumStyles = () => {
  if (typeof document === 'undefined') return;
  if (document.getElementById('premium-console-styles')) return;

  const style = document.createElement('style');
  style.id = 'premium-console-styles';
  style.textContent = `
    @keyframes logo-pulse {
      0%, 100% { box-shadow: 0 0 20px #10B98140, 0 0 40px #10B98120; }
      50% { box-shadow: 0 0 30px #10B98160, 0 0 60px #10B98130; }
    }
    
    @keyframes connection-pulse {
      0%, 100% { box-shadow: 0 0 8px currentColor; }
      50% { box-shadow: 0 0 16px currentColor, 0 0 24px currentColor; }
    }
    
    @keyframes shimmer {
      0% { background-position: -200% center; }
      100% { background-position: 200% center; }
    }
    
    @keyframes glow-border {
      0%, 100% { border-color: #10B98140; box-shadow: 0 0 10px #10B98130; }
      50% { border-color: #10B98160; box-shadow: 0 0 20px #10B98150; }
    }
    
    @keyframes message-appear {
      0% { opacity: 0; transform: translateY(10px) scale(0.95); }
      100% { opacity: 1; transform: translateY(0) scale(1); }
    }
    
    @keyframes premium-gradient-shift {
      0% { background-position: 0% 50%; }
      50% { background-position: 100% 50%; }
      100% { background-position: 0% 50%; }
    }
    
    .premium-message-appear {
      animation: message-appear 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    }
    
    .premium-button-hover {
      transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    }
    
    .premium-button-hover:hover {
      transform: translateY(-2px);
      box-shadow: 0 8px 25px rgba(16, 185, 129, 0.3);
    }
    
    .custom-scrollbar::-webkit-scrollbar {
      width: 6px;
    }
    
    .custom-scrollbar::-webkit-scrollbar-track {
      background: rgba(0, 0, 0, 0.2);
      border-radius: 3px;
    }
    
    .custom-scrollbar::-webkit-scrollbar-thumb {
      background: linear-gradient(180deg, #10B981, #059669);
      border-radius: 3px;
    }
    
    .custom-scrollbar::-webkit-scrollbar-thumb:hover {
      background: linear-gradient(180deg, #10B981, #0D9488);
    }
  `;
  document.head.appendChild(style);
};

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
            <li key={i} className="ml-4 text-zinc-300 text-sm list-disc">
              {renderInlineMarkdown(line.slice(2))}
            </li>
          );
        }
        if (line.trim() === '') return <br key={i} />;
        return (
          <p key={i} className="text-zinc-300 text-sm">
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
      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-900/40 text-emerald-400 border border-emerald-800/50 inline-flex items-center gap-1">
        <VectorHandAtom size={10} /> {metering.engine_source}
      </span>
      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-zinc-800 text-zinc-400 border border-zinc-700">
        {metering.total_tokens} tokens ahorrados
      </span>
      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-amber-900/30 text-emerald-400 border border-amber-800/40">
        ${metering.estimated_savings_usd.toFixed(4)} saved
      </span>
      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-purple-900/30 text-emerald-400 border border-purple-800/40">
        {metering.tier} · {metering.rate_tokens_per_sec.toLocaleString()} t/s
      </span>
    </div>
  );
}

// ─── Message Bubble Premium ───────────────────────────────────────────────────────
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
    <div
      className={`flex gap-2 ${isUser ? 'flex-row-reverse' : 'flex-row'} premium-message-appear`}
    >
      {/* Avatar con glow premium */}
      <div
        className="flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold relative"
        style={{
          background: isUser
            ? 'linear-gradient(135deg, #1A5F1A, #10B981)'
            : 'linear-gradient(135deg, #09090b, #161B22)',
          border: isUser ? '1px solid #10B98140' : '1px solid #C9A22740',
          boxShadow: isUser ? '0 0 15px #10B98130' : '0 0 15px #C9A22730',
        }}
      >
        {isUser ? '👤' : <VectorHandAtom size={14} />}
        {/* Inner glow ring */}
        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 8px rgba(255, 255, 255, 0.15)',
          }}
        />
      </div>

      {/* Bubble */}
      <div
        className={`flex-1 max-w-[80% ${isUser ? 'items-end' : 'items-start'} flex flex-col gap-1`}
      >
        <div
          className="rounded-2xl px-3 py-2 relative overflow-hidden"
          style={{
            background: isUser
              ? 'linear-gradient(135deg, rgba(26, 95, 26, 0.4), rgba(16, 185, 129, 0.2))'
              : 'linear-gradient(135deg, #161B22, #09090b)',
            border: isUser ? '1px solid #10B98130' : '1px solid #30363D',
            boxShadow: isUser
              ? '0 4px 20px rgba(16, 185, 129, 0.15)'
              : '0 4px 20px rgba(0, 0, 0, 0.3)',
          }}
        >
          {/* Shimmer effect overlay */}
          <div
            className="absolute inset-0 pointer-events-none opacity-5"
            style={{
              background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.1), transparent)',
              backgroundSize: '200% 100%',
              animation: 'shimmer 3s infinite',
            }}
          />
          {isUser ? (
            <p className="text-zinc-200 text-sm">{msg.content}</p>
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
                className="text-[10px] text-zinc-600 hover:text-zinc-400 transition-colors text-left mt-1"
              >
                {showTrace ? '▾' : '▸'} Traza de razonamiento
                {latencyMs && <span className="ml-2 text-zinc-700">{latencyMs}ms</span>}
              </button>
            )}
            {showTrace && msg.metadata.reasoning_trace && (
              <div className="mt-1 p-2 rounded-lg bg-zinc-900/50 border border-zinc-800 text-[10px] font-mono text-zinc-500 space-y-0.5">
                {msg.metadata.reasoning_trace.map((t, i) => (
                  <p key={i}>{t}</p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Timestamp */}
        <span className="text-[10px] text-zinc-700 px-1">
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
export function ByeButAgentConsole({ headerExtras }: { headerExtras?: ReactNode }) {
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
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null); // Agente del Panteón
  // Delegación: el agente propone trabajo real con [DELEGAR?] y el usuario confirma
  const [pendingDelegation, setPendingDelegation] = useState<{
    agentName: string;
    task: string;
    userRequest: string;
  } | null>(null);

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
  const [isHeaderMenuOpen, setIsHeaderMenuOpen] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const actionsButtonRef = useRef<HTMLButtonElement>(null);
  const headerMenuRef = useRef<HTMLDivElement>(null);
  const voiceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const retryCountRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Inject premium styles on component mount
  useEffect(() => {
    injectPremiumStyles();
  }, []);

  // File upload state
  const [isUploading, setIsUploading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imageNarrative, setImageNarrative] = useState('');
  const [remoteImageConsent, setRemoteImageConsent] = useState(false);
  const [imageAnalysis, setImageAnalysis] = useState<VisualAnalysisResponse | null>(null);
  const [selectedHypothesisId, setSelectedHypothesisId] = useState<string | null>(null);
  const [generatedImage, setGeneratedImage] = useState<GeneratedImageResponse | null>(null);
  const [isInterpretingImage, setIsInterpretingImage] = useState(false);
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedImage) {
      setImagePreviewUrl(null);
      return;
    }
    const previewUrl = URL.createObjectURL(selectedImage);
    setImagePreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [selectedImage]);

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
      // Temporarily disabled WebSocket to prevent 400 errors
      // WebSocket endpoint not available in current rust-sidecar-core setup
      console.log('[Subagents WS] WebSocket logs temporarily disabled');
      return;
    };

    connectLogsWs();

    return () => {
      // Cleanup if WebSocket is re-enabled
    };
  }, []);

  // Close header overflow menu on outside click
  useEffect(() => {
    if (!isHeaderMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (headerMenuRef.current && !headerMenuRef.current.contains(e.target as Node)) {
        setIsHeaderMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [isHeaderMenuOpen]);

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

  // Delegar una tarea real al agente del enjambre (:8084) y pollear hasta que termine
  const delegateToAgent = useCallback(
    async (agentName: string, task: string, userRequest: string) => {
      setPendingDelegation(null);
      setWorkingState('executing');
      setShowLiveConsole(true);
      try {
        const res = await fetch('/api/v1/subagents/execute', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            agent_name: agentName,
            task_type: 'workflow',
            parameters: { goal: task, user_request: userRequest },
            background: true,
          }),
        });
        const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        const taskId = typeof payload?.task_id === 'string' ? payload.task_id : null;
        if (!res.ok || !taskId) {
          const detail = typeof payload?.error === 'string' ? payload.error : `HTTP ${res.status}`;
          throw new Error(detail);
        }

        setMessages((prev) => [
          ...prev,
          {
            id: `deleg-start-${Date.now()}`,
            role: 'Agent',
            content: `⚡ **Delegando a ${agentName}…**\n\nTarea: ${task}\n\n*En segundo plano — te aviso cuando termine.*`,
            timestamp: new Date().toISOString(),
          },
        ]);

        // Polling del task async hasta estado terminal (máx 10 min)
        const deadline = Date.now() + 10 * 60 * 1000;
        let record: Record<string, unknown> | null = null;
        while (Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 3000));
          const pr = await fetch(`/api/v1/subagents/tasks/${encodeURIComponent(taskId)}`).catch(
            () => null
          );
          if (!pr || !pr.ok) continue;
          record = (await pr.json().catch(() => null)) as Record<string, unknown> | null;
          const st = record?.status;
          if (st === 'Completed' || st === 'Failed' || st === 'Cancelled') break;
        }

        const status = record?.status;
        const response = record?.response as Record<string, unknown> | undefined;
        if (status !== 'Completed' || !response) {
          const errMsg =
            (response?.error as string | undefined) ??
            (record?.error as string | undefined) ??
            `Estado final: ${String(status ?? 'timeout')}`;
          throw new Error(errMsg);
        }
        const result = response.result;
        setMessages((prev) => [
          ...prev,
          {
            id: `deleg-done-${Date.now()}`,
            role: 'Agent',
            content: `✅ **${agentName} completó la tarea:**\n\n${
              typeof result === 'string' ? result : JSON.stringify(result, null, 2)
            }`,
            timestamp: new Date().toISOString(),
          },
        ]);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Error inesperado al delegar.';
        setMessages((prev) => [
          ...prev,
          {
            id: `deleg-err-${Date.now()}`,
            role: 'Agent',
            content: `❌ Error al delegar a ${agentName}: ${message}`,
            timestamp: new Date().toISOString(),
          },
        ]);
      } finally {
        setWorkingState('idle');
      }
    },
    []
  );

  // Send message (texto libre - sidecar clasifica)
  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isLoading) return;

      // Confirmación/cancelación de una delegación pendiente
      if (pendingDelegation) {
        const normalized = trimmed.toLowerCase().replace(/[\s!.]+$/g, '');
        const cancelRe = /^(no|cancelar|cancela|mejor no|olvidalo|olvidate|nah|nop)[\s!.]*$/;
        const confirmRe =
          /^(dale|confirmo|confirmado|confirmar|hacelo|hacele|mandale|delegalo|delegá|adelante|ok|okay|oka|si|sí|yes|va|bueno|listo|perfecto|aprobado|autorizo|autorizado)[\s!.]*$/;
        if (cancelRe.test(normalized)) {
          setPendingDelegation(null);
          // "no" sigue el flujo normal: el agente responde conversacionalmente
        } else if (confirmRe.test(normalized)) {
          const d = pendingDelegation;
          await delegateToAgent(d.agentName, d.task, d.userRequest);
          return;
        }
        // Mensaje nuevo mientras hay propuesta pendiente → cancela la propuesta
        setPendingDelegation(null);
      }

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
          agent_name: selectedAgent ?? undefined, // Agente del Panteón si está seleccionado
        };

        // Retry con backoff cuando el circuit breaker está abierto (503)
        let res: Response | null = null;
        let lastError: Error | null = null;
        const maxRetries = 3;
        const baseDelay = 1500;

        for (let attempt = 0; attempt <= maxRetries; attempt++) {
          try {
            res = await fetch(AGENT_URL, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
              body: JSON.stringify(requestBody),
            });

            if (res.ok) break;

            // Si es 503 (circuit breaker abierto), reintentar con backoff
            if (res.status === 503 && attempt < maxRetries) {
              const delay = baseDelay * Math.pow(2, attempt) + Math.random() * 500;
              console.warn(
                `[AgentChat] 503 recibido, reintentando en ${Math.round(delay)}ms (intento ${attempt + 1}/${maxRetries})`
              );
              await new Promise((resolve) => setTimeout(resolve, delay));
              continue;
            }

            // Otros errores: no reintentar
            break;
          } catch (fetchError) {
            lastError = fetchError instanceof Error ? fetchError : new Error(String(fetchError));
            if (attempt < maxRetries) {
              const delay = baseDelay * Math.pow(2, attempt) + Math.random() * 500;
              console.warn(
                `[AgentChat] Error de red, reintentando en ${Math.round(delay)}ms (intento ${attempt + 1}/${maxRetries})`
              );
              await new Promise((resolve) => setTimeout(resolve, delay));
              continue;
            }
            throw lastError;
          }
        }

        if (!res) {
          throw lastError || new Error('No response from agent');
        }

        // setOperationLog(prev => [...prev, `[${timestamp}] Procesando: Esperando respuesta del motor Rust...`]);

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          const errorMsg = err?.error ?? `HTTP ${res.status}`;
          if (res.status === 503) {
            throw new Error(
              'Servicio temporalmente no disponible (circuit breaker). El motor Rust se está recuperando. Reintentá en unos segundos.'
            );
          }
          throw new Error(errorMsg);
        }

        const response: AgentChatResponse = await res.json();

        // Detectar propuesta de delegación: el agente cierra con [DELEGAR? tarea]
        let agentText = response.text ?? '';
        let delegation: {
          agentName: string;
          task: string;
          userRequest: string;
        } | null = null;
        if (selectedAgent) {
          const markerMatch = agentText.match(/\[DELEGAR\?\]\s*([^\n]+)/i);
          if (markerMatch) {
            delegation = {
              agentName: selectedAgent,
              task: markerMatch[1].trim(),
              userRequest: trimmed,
            };
            agentText = agentText.replace(/\s*\[DELEGAR\?\][^\n]*/gi, '').trimEnd();
          }
        }

        // setOperationLog(prev => [...prev, `[${timestamp}] Analizando: Interpretando respuesta - gate: ${response.gate}, modo: ${response.mode}`);

        // Convertir respuesta del nuevo contrato al formato de mensaje
        const agentMsg: AgentMessage = {
          id: `agent-${Date.now()}`,
          role: 'Agent',
          content: agentText,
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
        if (delegation) setPendingDelegation(delegation);

        // Auto-execute code inspection if suggested
        if (response.suggest?.action_id === 'run_code_inspection') {
          const params = response.suggest.parameters as { paths?: string[] };
          if (params?.paths) {
            await handleInspect(params.paths);
          }
        }

        // Text-to-speech: intenta Piper TTS (voz rioplatense) primero, fallback a browser
        if (isTtsEnabled && agentMsg.content && !voicesLoading) {
          const plain = agentMsg.content.replace(/[#*`]/g, '').slice(0, 450);
          setIsSpeaking(true);

          // Intentar Piper TTS (voz rioplatense es_AR-daniela-high)
          const piperSuccess = await speakWithPiper(plain, {
            voice_profile: { accent: 'spanish', gender: 'female' },
            speed: speechRate,
          });

          if (!piperSuccess) {
            // Fallback a window.speechSynthesis
            const success = await speak(plain, selectedVoice, { rate: speechRate });
            if (!success) {
              console.warn('Speech synthesis failed, falling back to default');
            }
          }

          setIsSpeaking(false);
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

        // Detectar propuesta de delegación: el agente cierra con [DELEGAR? tarea]
        let agentText = response.text ?? '';
        let delegation: {
          agentName: string;
          task: string;
          userRequest: string;
        } | null = null;
        if (selectedAgent) {
          const markerMatch = agentText.match(/\[DELEGAR\?\]\s*([^\n]+)/i);
          if (markerMatch) {
            delegation = {
              agentName: selectedAgent,
              task: markerMatch[1].trim(),
              userRequest: text,
            };
            agentText = agentText.replace(/\s*\[DELEGAR\?\][^\n]*/gi, '').trimEnd();
          }
        }

        // Convertir respuesta del nuevo contrato al formato de mensaje
        const agentMsg: AgentMessage = {
          id: `agent-${Date.now()}`,
          role: 'Agent',
          content: agentText,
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
        if (delegation) setPendingDelegation(delegation);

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
    [
      isLoading,
      isTtsEnabled,
      selectedVoice,
      userTier,
      selectedAgent,
      currentMode,
      pendingDelegation,
      delegateToAgent,
    ]
  );

  const queueImageForInterpretation = useCallback(
    (file: File) => {
      setSelectedImage(file);
      setImageNarrative(input.trim());
      setRemoteImageConsent(false);
      setImageAnalysis(null);
      setSelectedHypothesisId(null);
      setGeneratedImage(null);
    },
    [input]
  );

  const handleScreenCapture = useCallback(async () => {
    setIsCapturing(true);
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const video = document.createElement('video');
      video.srcObject = stream;
      video.autoplay = true;
      video.muted = true;
      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => resolve();
        video.onerror = () => reject(new Error('No se pudo leer el stream de pantalla.'));
      });
      await video.play();

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      if (!context || canvas.width === 0 || canvas.height === 0) {
        throw new Error('La captura no produjo un frame válido.');
      }
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (captured) =>
            captured
              ? resolve(captured)
              : reject(new Error('No se pudo codificar la captura de pantalla.')),
          'image/png'
        );
      });

      queueImageForInterpretation(new File([blob], 'screenshot.png', { type: 'image/png' }));
      setMessages((prev) => [
        ...prev,
        {
          id: `screen-ready-${Date.now()}`,
          role: 'Agent',
          content:
            'Captura lista. Revisá la imagen, agregá tu relato y confirmá el envío remoto cuando quieras analizarla.',
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Error desconocido';
      setMessages((prev) => [
        ...prev,
        {
          id: `screen-error-${Date.now()}`,
          role: 'Agent',
          content: `No se pudo preparar la captura: ${reason}`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      stream?.getTracks().forEach((track) => track.stop());
      setIsCapturing(false);
    }
  }, [queueImageForInterpretation]);

  const handleFileUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      if (file.type.startsWith('image/')) {
        queueImageForInterpretation(file);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }

      setIsUploading(true);
      try {
        const formData = new FormData();
        formData.append('file', file, file.name);

        const response = await fetch('/api/v1/analyze/file', { method: 'POST', body: formData });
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
            content: result.analysis ?? result.summary ?? 'El archivo no devolvió un análisis.',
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
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    },
    [queueImageForInterpretation]
  );

  const interpretSelectedImage = useCallback(async () => {
    if (!selectedImage || !remoteImageConsent || isInterpretingImage) return;
    setIsInterpretingImage(true);
    setImageAnalysis(null);
    setGeneratedImage(null);
    try {
      const formData = new FormData();
      formData.append('file', selectedImage, selectedImage.name);
      formData.append('context', imageNarrative);
      formData.append('remote_processing_consent', 'true');

      const response = await fetch('/api/v1/analyze/image/interpret', {
        method: 'POST',
        body: formData,
      });
      const payload = (await response.json().catch(() => null)) as
        (VisualAnalysisResponse & { error?: string; message?: string }) | null;
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.message ?? payload?.error ?? `HTTP ${response.status}`);
      }
      setImageAnalysis(payload);
      setSelectedHypothesisId(payload.analysis.hypotheses[0]?.id ?? null);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Error desconocido';
      setMessages((prev) => [
        ...prev,
        {
          id: `image-analysis-error-${Date.now()}`,
          role: 'Agent',
          content: `No se pudo interpretar la imagen: ${reason}`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsInterpretingImage(false);
    }
  }, [imageNarrative, isInterpretingImage, remoteImageConsent, selectedImage]);

  const speakImageAnalysis = useCallback(async () => {
    const narration = imageAnalysis?.analysis.narration_text;
    if (!narration || isSpeaking) return;
    setIsSpeaking(true);
    try {
      const piperSuccess = await speakWithPiper(narration, {
        voice_profile: { accent: 'spanish', gender: 'female' },
        speed: speechRate,
      });
      if (!piperSuccess) {
        const browserSuccess = await speak(narration, selectedVoice, { rate: speechRate });
        if (!browserSuccess) throw new Error('No hay un servicio de voz disponible.');
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Error desconocido';
      setMessages((prev) => [
        ...prev,
        {
          id: `image-speech-error-${Date.now()}`,
          role: 'Agent',
          content: `No se pudo reproducir la narración: ${reason}`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsSpeaking(false);
    }
  }, [imageAnalysis, isSpeaking, selectedVoice, speak, speechRate]);

  const generateSelectedIllustration = useCallback(async () => {
    const hypothesis = imageAnalysis?.analysis.hypotheses.find(
      (item) => item.id === selectedHypothesisId
    );
    if (!hypothesis || isGeneratingImage) return;
    setIsGeneratingImage(true);
    setGeneratedImage(null);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
      const response = await fetch('/api/v1/video/image/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          prompt: hypothesis.image_prompt,
          format: 'landscape',
          style_preset: 'cinematic',
          provider: 'auto',
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        (GeneratedImageResponse & { error?: string; message?: string }) | null;
      if (!response.ok || !payload?.storage_url) {
        throw new Error(payload?.message ?? payload?.error ?? `HTTP ${response.status}`);
      }
      setGeneratedImage(payload);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Error desconocido';
      setMessages((prev) => [
        ...prev,
        {
          id: `image-generation-error-${Date.now()}`,
          role: 'Agent',
          content: `No se pudo generar la ilustración: ${reason}`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsGeneratingImage(false);
    }
  }, [imageAnalysis, isGeneratingImage, selectedHypothesisId]);

  // Voice input - ahora usa Rust Sidecar Whisper (local, zero-egress)
  const startVoice = useCallback(async () => {
    try {
      setVoiceState('requesting_permission');
      console.log('Solicitando permiso del micrófono...');

      // Solicitar permiso explícito del micrófono
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      console.log('Permiso del micrófono concedido');

      // Guardar stream para detenerlo después
      audioStreamRef.current = stream;

      // Crear MediaRecorder con bitrate optimizado para reducir payload
      const options = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 128000 }
        : undefined;
      const mediaRecorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        audioChunksRef.current.push(event.data);
      };

      mediaRecorder.onstop = async () => {
        console.log('Grabación terminada, procesando audio con Whisper (Rust)...');
        setVoiceState('processing');

        try {
          const audioBlob = new Blob(audioChunksRef.current, {
            type: mediaRecorder.mimeType || 'audio/webm',
          });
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
                content: 'Audio demasiado largo. Por favor, graba un mensaje más corto.',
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
            retryCountRef.current = 0;

            // Enviar automáticamente después de transcribir
            if (inputRef.current?.value.trim()) {
              sendMessage(inputRef.current.value);
            }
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

      // Grabación manual: NO se detiene automáticamente. El usuario debe tocar STOP.
    } catch (error) {
      console.error('Error al iniciar grabación:', error);
      setVoiceState('error_permission');
    }
  }, [sendMessage]);

  const stopVoice = useCallback(async () => {
    // Detener grabación manual y transcribir
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((track) => track.stop());
      audioStreamRef.current = null;
    }
    // La transcripción se dispara en el evento onstop del mediaRecorder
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
                parameters: params.parameters ?? params,
                priority: (params.priority as number) || 1,
                required_capability: params.required_capability as string | undefined,
              }),
            });
            const result: unknown = await res.json();
            if (
              !res.ok ||
              !isRecord(result) ||
              result.success !== true ||
              typeof result.task_id !== 'string' ||
              typeof result.subagent_name !== 'string' ||
              typeof result.execution_time_ms !== 'number' ||
              !Number.isFinite(result.execution_time_ms) ||
              result.execution_time_ms < 0 ||
              !('result' in result)
            ) {
              const detail =
                isRecord(result) && typeof result.error === 'string'
                  ? result.error
                  : `El sidecar no confirmó la ejecución (HTTP ${res.status}).`;
              throw new Error(detail);
            }
            setActiveTaskId(result.task_id);
            setMessages((prev) => [
              ...prev,
              {
                id: `subagent-res-${Date.now()}`,
                role: 'Agent',
                content: `⚡ **Subagente [${result.subagent_name}] completó la tarea:**\n\n${typeof result.result === 'string' ? result.result : JSON.stringify(result.result, null, 2)}\n\n*Latencia:* ${result.execution_time_ms}ms`,
                timestamp: new Date().toISOString(),
              },
            ]);
          } catch (error: unknown) {
            const message = error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
            sendMessage(`❌ Error al delegar al subagente: ${message}`);
          } finally {
            setWorkingState('idle');
          }
          break;
        }
        case 'execute_all_roadmaps': {
          setWorkingState('executing');
          setShowLiveConsole(true);
          try {
            // Alineado con /admin/internal/subagent-executor: el executor
            // real responde 501 honesto (motor archivado en _attic del
            // sidecar); el alias /api/v1/subagents/executor/* proxaba a
            // /autonomous/execute y no era el endpoint correcto.
            const res = await fetch('/api/v1/autonomous-rust/executor/run-all-roadmaps', {
              method: 'POST',
            });
            const data: unknown = await res.json();
            const metrics = isRecord(data) ? data.metrics : null;
            const successRate = isRecord(metrics) ? metrics.success_rate : null;
            if (
              !res.ok ||
              !isRecord(data) ||
              data.success === false ||
              typeof data.tasks_processed !== 'number' ||
              !Number.isInteger(data.tasks_processed) ||
              data.tasks_processed < 0 ||
              typeof successRate !== 'number' ||
              !Number.isFinite(successRate) ||
              successRate < 0 ||
              successRate > 1
            ) {
              const detail =
                isRecord(data) && typeof data.error === 'string'
                  ? data.error
                  : `El sidecar no confirmó la ejecución de los roadmaps (HTTP ${res.status}).`;
              throw new Error(detail);
            }
            setMessages((prev) => [
              ...prev,
              {
                id: `roadmaps-res-${Date.now()}`,
                role: 'Agent',
                content: `🚀 **Ejecución de Roadmaps completada:**\n\nTareas procesadas: **${data.tasks_processed}**\nTasa de éxito: **${(successRate * 100).toFixed(1)}%**`,
                timestamp: new Date().toISOString(),
              },
            ]);
          } catch (error: unknown) {
            const message = error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
            sendMessage(`❌ Error ejecutando roadmaps: ${message}`);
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
  const selectedVisualHypothesis = imageAnalysis?.analysis.hypotheses.find(
    (hypothesis) => hypothesis.id === selectedHypothesisId
  );

  return (
    <div
      id="byebut-agent-console"
      className="flex flex-col h-full min-h-0 overflow-hidden relative"
      style={{
        background: 'linear-gradient(160deg, #09090b 0%, #0a0f1a 60%, #09090b 100%)',
        minHeight: 0,
      }}
    >
      {/* ── Header ── */}
      <header
        className="h-10 shrink-0 flex items-center gap-1.5 px-2 overflow-hidden relative"
        style={{
          background: 'linear-gradient(90deg, #09090b 0%, #161B22 50%, #09090b 100%)',
          borderBottom: '1px solid #21262D',
        }}
      >
        {/* Ambient glow effect */}
        <div
          className="absolute inset-0 opacity-30 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 20% 50%, rgba(16, 185, 129, 0.08) 0%, transparent 50%)',
          }}
        />
        {/* Logo - ByeBut hand mark */}
        <div className="shrink-0 relative">
          <div
            className="w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0 relative overflow-hidden"
            style={{
              background: 'linear-gradient(135deg, #09090b, #161B22)',
              border: '1px solid #C9A22740',
            }}
          >
            <VectorHandAtom size={18} />
          </div>
          {/* Inner glow ring */}
          <div
            className="absolute inset-0 rounded-lg pointer-events-none"
            style={{
              boxShadow: 'inset 0 0 10px rgba(16, 185, 129, 0.3)',
            }}
          />
        </div>

        {/* Avatar 3D deshabilitado por preferencia del usuario */}

        {/* Connection status - premium glow */}
        <div
          className="w-2 h-2 rounded-full shrink-0 relative"
          style={{
            background: isConnected ? '#10B981' : '#EF4444',
            animation: isConnected ? 'connection-pulse 2s infinite' : 'none',
            boxShadow: isConnected ? '0 0 10px #10B981' : '0 0 10px #EF4444',
          }}
          title={isConnected ? 'Conectado al motor Rust' : 'Desconectado'}
        >
          {/* Outer glow ring */}
          <div
            className="absolute inset-0 rounded-full pointer-events-none"
            style={{
              boxShadow: `inset 0 0 4px ${isConnected ? '#10B981' : '#EF4444'}`,
            }}
          />
        </div>

        <span className="text-[11px] font-semibold text-zinc-300 truncate shrink-0">Agente</span>

        {/* Selector de agente del Panteón */}
        <select
          value={selectedAgent ?? ''}
          onChange={(e) => setSelectedAgent(e.target.value || null)}
          className="px-2 py-1 rounded-lg text-[10px] bg-zinc-800 border border-zinc-700 text-zinc-300 hover:border-zinc-600 focus:border-emerald-500 focus:outline-none shrink-0"
          title="Seleccionar agente específico del Panteón"
        >
          <option value="">Agente Genérico</option>
          <optgroup label="⭐ Consejo (Tus 5)">
            <option value="OracleScribeAgent">🔮 El Oráculo (Toth)</option>
            <option value="PredictionsAgent">🔮 El Predictor (Apolo)</option>
            <option value="GuardianBriefingAgent">🛡️ Andrés (Iris)</option>
            <option value="SecurityAgent">🏹 Diana (Ares)</option>
            <option value="PlanningAgent">🧠 Atenea (Planning)</option>
          </optgroup>
          <optgroup label="Staff Agents">
            <option value="ChiefOfStaffAgent">👑 Néstor (Chief of Staff)</option>
            <option value="CoachAgent">🎓 Quirón (Coach)</option>
            <option value="DataAnalystAgent">📊 Babbage (Data Analyst)</option>
            <option value="CiDoctorAgent">🏥 Galeno (CI Doctor)</option>
            <option value="PerfOptimizerAgent">⚡ Tesla (Perf Optimizer)</option>
            <option value="ComplianceAgent">⚖️ Ma'at (Compliance)</option>
            <option value="CodeHealthAgent">🔧 Esculapio (Code Health)</option>
            <option value="WorkflowImporterAgent">🎵 Orfeo (Workflow)</option>
            <option value="InternalToolsAgent">🔨 Hefesto (Tools)</option>
            <option value="MigrationEngineerAgent">🦅 Hermes (Migration)</option>
            <option value="PrShepherdAgent">🐴 Belerofonte (PR)</option>
            <option value="ReleaseTesterAgent">🔮 Jano (Testing)</option>
          </optgroup>
          <optgroup label="Subagents Principales">
            <option value="PlanningAgent">🧠 Atenea (Planning)</option>
            <option value="CodeGenerationAgent">🔨 Hefesto (CodeGen)</option>
            <option value="DiffReviewAgent">🏹 Artemisa (Review)</option>
            <option value="UnitTestAgent">📐 Gauss (Testing)</option>
            <option value="AutoRepairAgent">🏛️ Imhotep (Repair)</option>
            <option value="RepoInspectorAgent">⚔️ Perseo (Inspector)</option>
            <option value="AutoDiscoveryAgent">🦅 Ícaro (Discovery)</option>
            <option value="DuoEngineAgent">🤝 Sócrates (Duo)</option>
            <option value="GuardianBriefingAgent">👼 Iris (Briefing)</option>
            <option value="WorkflowAgent">🕸️ Dédalo (Workflow)</option>
            <option value="PredictionsAgent">🌞 Apollonio (Predictions)</option>
            <option value="PredictionValidationAgent">⚡ Némesesis (Validation)</option>
          </optgroup>
          <optgroup label="Especializados">
            <option value="BrowserAgent">🌐 Argos (Browser)</option>
            <option value="CasinoGameAgent">🎰 Anubis (Casino)</option>
            <option value="FusionDelegateAgent">🧬 Einstein (Fusion)</option>
            <option value="ContextBrokerAgent">📡 Hermes (Context)</option>
            <option value="SecurityAgent">🛡️ GUARDIAN (Security)</option>
            <option value="CodeAnalysisAgent">🔍 OMNI (Analysis)</option>
            <option value="DocumentationAgent">📝 Scribe (Docs)</option>
            <option value="ErrorPatternAgent">🐛 Inspector (Errors)</option>
          </optgroup>
        </select>

        {/* Actions button with badge - premium */}
        <button
          ref={actionsButtonRef}
          onClick={() => setIsActionsPopoverOpen(!isActionsPopoverOpen)}
          className="relative px-2 py-1 rounded-lg text-[10px] premium-button-hover shrink-0"
          style={{
            background: isActionsPopoverOpen
              ? 'linear-gradient(135deg, #10B98130, #05966920)'
              : 'linear-gradient(135deg, #21262D, #1A1F29)',
            border: `1px solid ${isActionsPopoverOpen ? '#10B98160' : '#30363D'}`,
            color: isActionsPopoverOpen ? '#10B981' : '#8B949E',
            boxShadow: isActionsPopoverOpen ? '0 0 15px #10B98130' : 'none',
          }}
          title="Acciones y filtros"
        >
          ⚡
          {selectedCategory !== 'Todos' && (
            <span
              className="absolute -top-1 -right-1 w-2 h-2 bg-emerald-500 rounded-full"
              style={{
                boxShadow: '0 0 8px #10B981',
                animation: 'pulse 2s infinite',
              }}
            />
          )}
        </button>

        {/* Security Sentry - compact icon, details + kill-switch in dropdown */}
        <div className="shrink-0" title="Security Sentry">
          <SecuritySentryBadge
            compact
            onStatusChange={(isArmed) => setIsKillSwitchActive(!isArmed)}
          />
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

        {/* Unicorn Plan: Build Mode Toggle - icon only */}
        <button
          onClick={() => setIsBuildMode(!isBuildMode)}
          className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs transition-colors shrink-0 ${
            isBuildMode
              ? 'bg-emerald-500/20 text-violet-300 border border-emerald-500/50'
              : 'text-zinc-400 hover:text-white hover:bg-white/5 border border-transparent'
          }`}
          title={
            isBuildMode ? 'Volver a modo chat normal' : 'Activar Build Mode (Generador de Apps)'
          }
        >
          <span>{isBuildMode ? '💬' : '🏗️'}</span>
        </button>

        {/* Spacer */}
        <div className="flex-1 min-w-0" />

        {/* Overflow menu - secondary actions collapsed */}
        <div className="relative shrink-0" ref={headerMenuRef}>
          <button
            onClick={() => setIsHeaderMenuOpen((v) => !v)}
            className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs transition-colors ${
              isHeaderMenuOpen
                ? 'bg-zinc-800 text-white'
                : 'text-zinc-400 hover:text-white hover:bg-white/5'
            }`}
            title="Más opciones"
            aria-label="Más opciones del agente"
          >
            ⋯
          </button>
          {isHeaderMenuOpen && (
            <div className="absolute right-0 top-full mt-1 w-44 rounded-lg border border-zinc-700/80 bg-zinc-900 z-50 py-1 overflow-hidden">
              <button
                onClick={() => {
                  if (isTtsEnabled && typeof window !== 'undefined' && window.speechSynthesis) {
                    window.speechSynthesis.cancel();
                    setIsSpeaking(false);
                  }
                  setIsTtsEnabled(!isTtsEnabled);
                }}
                className="w-full px-3 py-1.5 text-left text-[11px] text-zinc-300 hover:bg-white/5 flex items-center justify-between"
              >
                <span>Voz (TTS)</span>
                <span className={isTtsEnabled ? 'text-emerald-400' : 'text-zinc-600'}>
                  {isTtsEnabled ? 'ON' : 'OFF'}
                </span>
              </button>
              {isSpeaking && (
                <button
                  onClick={() => {
                    stopSpeech();
                    setIsHeaderMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-[11px] text-rose-300 hover:bg-white/5"
                >
                  ⏹ Detener voz
                </button>
              )}
              <button
                onClick={() => {
                  setShowStats((v) => !v);
                  setIsHeaderMenuOpen(false);
                }}
                className="w-full px-3 py-1.5 text-left text-[11px] text-zinc-300 hover:bg-white/5 flex items-center justify-between"
              >
                <span>Estadísticas</span>
                <span className={showStats ? 'text-emerald-400' : 'text-zinc-600'}>
                  {showStats ? 'ON' : 'OFF'}
                </span>
              </button>
              <div className="my-1 border-t border-zinc-800" />
              <button
                onClick={() => {
                  clearConversation();
                  setIsHeaderMenuOpen(false);
                }}
                className="w-full px-3 py-1.5 text-left text-[11px] text-zinc-300 hover:bg-white/5"
              >
                🗑️ Limpiar conversación
              </button>
            </div>
          )}
        </div>

        {/* IDE window controls (compact / maximize / close) injected by parent */}
        {headerExtras}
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
          style={{ borderTop: '1px solid #21262D', background: '#09090b' }}
        >
          <h3 className="text-white font-semibold text-sm mb-3">📊 Estadísticas de Sesión</h3>
          <div className="grid grid-cols-4 gap-3">
            <div
              className="p-3 rounded-xl"
              style={{ background: '#161B22', border: '1px solid #30363D' }}
            >
              <div className="text-zinc-500 text-[10px] mb-1">Mensajes</div>
              <div className="text-white font-mono text-lg">{messages.length}</div>
            </div>
            <div
              className="p-3 rounded-xl"
              style={{ background: '#161B22', border: '1px solid #30363D' }}
            >
              <div className="text-zinc-500 text-[10px] mb-1">Tokens Ahorrados</div>
              <div className="text-emerald-400 font-mono text-lg">
                {totalSaved.toLocaleString()}
              </div>
            </div>
            <div
              className="p-3 rounded-xl"
              style={{ background: '#161B22', border: '1px solid #30363D' }}
            >
              <div className="text-zinc-500 text-[10px] mb-1">Inspecciones</div>
              <div className="text-emerald-400 font-mono text-lg">{inspectionReport ? 1 : 0}</div>
            </div>
            <div
              className="p-3 rounded-xl"
              style={{ background: '#161B22', border: '1px solid #30363D' }}
            >
              <div className="text-zinc-500 text-[10px] mb-1">Fixes Aplicados</div>
              <div className="text-emerald-400 font-mono text-lg">{appliedFixes.size}</div>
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

      {/* ── Live Subagent Execution & Streaming Terminal - Premium ── */}
      {showLiveConsole && liveLogs.length > 0 && (
        <div
          className="mx-4 my-2 p-3 rounded-xl shrink-0 border border-emerald-500/30 bg-[#09090b]/90 relative overflow-hidden"
          style={{
            boxShadow: '0 0 30px rgba(16, 185, 129, 0.15), inset 0 1px 0 rgba(16, 185, 129, 0.1)',
          }}
        >
          {/* Ambient glow */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 20% 50%, rgba(16, 185, 129, 0.08) 0%, transparent 70%)',
            }}
          />

          <div className="flex items-center justify-between pb-2 mb-2 border-b border-zinc-800 relative z-10">
            <div className="flex items-center gap-2">
              <span
                className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"
                style={{
                  boxShadow: '0 0 10px #10B981, 0 0 20px #10B981',
                }}
              />
              <span className="text-[11px] font-mono font-semibold text-emerald-400 tracking-wider">
                ⚡ SUBAGENT LIVE STREAM (RUST ENGINE)
              </span>
              <span
                className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-emerald-950/80 text-emerald-400 border border-emerald-800/40"
                style={{
                  boxShadow: '0 0 8px rgba(16, 185, 129, 0.3)',
                }}
              >
                zero-egress
              </span>
            </div>
            <div className="flex items-center gap-2">
              {activeTaskId && (
                <button
                  onClick={async () => {
                    try {
                      const response = await fetch(`/api/v1/subagents/${activeTaskId}/cancel`, {
                        method: 'POST',
                      });
                      const result: unknown = await response.json();
                      if (!response.ok || !isRecord(result) || result.success !== true) {
                        const detail =
                          isRecord(result) && typeof result.error === 'string'
                            ? result.error
                            : `El sidecar no confirmó la cancelación (HTTP ${response.status}).`;
                        throw new Error(detail);
                      }
                      setLiveLogs((prev) => [
                        ...prev,
                        {
                          agent_id: 'user',
                          timestamp: new Date().toISOString(),
                          message: `Cancelación solicitada para tarea ${activeTaskId}`,
                        },
                      ]);
                      setActiveTaskId(null);
                    } catch (error: unknown) {
                      const message =
                        error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
                      console.error('Error cancelando tarea:', error);
                      setLiveLogs((prev) => [
                        ...prev,
                        {
                          agent_id: 'system',
                          timestamp: new Date().toISOString(),
                          message: `No se pudo confirmar la cancelación: ${message}`,
                        },
                      ]);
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
                className="text-zinc-500 hover:text-zinc-300 text-xs px-1"
                title="Minimizar stream"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Logs scroll area - premium */}
          <div className="max-h-36 overflow-y-auto space-y-1 font-mono text-[11px] custom-scrollbar pr-1 relative z-10">
            {liveLogs.map((log, idx) => (
              <div
                key={idx}
                className="flex items-start gap-2 text-zinc-300 leading-tight premium-message-appear"
                style={{
                  textShadow: '0 0 10px rgba(16, 185, 129, 0.3)',
                }}
              >
                <span className="text-zinc-600 shrink-0 text-[10px]">
                  {new Date(log.timestamp).toLocaleTimeString('es-AR', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
                <span
                  className="text-emerald-400 font-semibold shrink-0"
                  style={{
                    textShadow: '0 0 8px rgba(59, 130, 246, 0.5)',
                  }}
                >
                  [{log.agent_id}]
                </span>
                <span className="flex-1 break-words">{log.message}</span>
                {typeof log.progress === 'number' && (
                  <span
                    className="text-emerald-400 shrink-0 text-[10px]"
                    style={{
                      textShadow: '0 0 8px rgba(16, 185, 129, 0.5)',
                    }}
                  >
                    {log.progress}%
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Working Details Panel - Premium ── */}
      {workingDetails && !showLiveConsole && (
        <div
          className="mx-5 p-3 rounded-xl shrink-0 relative overflow-hidden"
          style={{
            background: 'linear-gradient(135deg, #161B22, #09090b)',
            border: '1px solid #30363D',
            boxShadow: '0 0 20px rgba(16, 185, 129, 0.1)',
          }}
        >
          {/* Ambient glow */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 10% 50%, rgba(16, 185, 129, 0.1) 0%, transparent 60%)',
            }}
          />

          <div className="flex items-center gap-2 relative z-10">
            <span
              className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"
              style={{
                boxShadow: '0 0 10px #10B981, 0 0 20px #10B981',
              }}
            />
            <div
              className="text-[10px] text-emerald-400 font-mono truncate"
              style={{
                textShadow: '0 0 8px rgba(16, 185, 129, 0.5)',
              }}
            >
              {workingDetails}
            </div>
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
            embedded
          />
        </div>
      ) : (
        <>
          {/* ── Messages ── */}
          <div
            ref={scrollRef}
            className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-3 space-y-3 custom-scrollbar"
            style={{ scrollBehavior: 'smooth' }}
          >
            {messages.map((msg) => (
              <MessageBubble key={msg.id} msg={msg} onAction={handleAction} />
            ))}

            {/* Typing indicator - premium */}
            {isLoading && (
              <div className="flex gap-3 premium-message-appear">
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 relative overflow-hidden"
                  style={{
                    background: 'linear-gradient(135deg, #09090b, #161B22)',
                    border: '1px solid #C9A22740',
                    boxShadow: '0 0 15px #C9A22730',
                  }}
                >
                  <VectorHandAtom size={16} />
                  {/* Inner glow ring */}
                  <div
                    className="absolute inset-0 rounded-full pointer-events-none"
                    style={{
                      boxShadow: 'inset 0 0 8px rgba(201, 162, 39, 0.3)',
                    }}
                  />
                </div>
                <div
                  className="px-4 py-3 rounded-2xl flex items-center gap-2 relative overflow-hidden"
                  style={{
                    background: 'linear-gradient(135deg, #161B22, #09090b)',
                    border: '1px solid #30363D',
                    boxShadow: '0 0 20px rgba(16, 185, 129, 0.15)',
                  }}
                >
                  {/* Shimmer effect */}
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(90deg, transparent, rgba(16, 185, 129, 0.1), transparent)',
                      backgroundSize: '200% 100%',
                      animation: 'shimmer 2s infinite',
                    }}
                  />

                  <div className="flex gap-1 relative z-10">
                    {[0, 1, 2].map((i) => (
                      <div
                        key={i}
                        className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-bounce"
                        style={{
                          animationDelay: `${i * 0.15}s`,
                          boxShadow: '0 0 8px #10B981',
                        }}
                      />
                    ))}
                  </div>
                  <span
                    className="text-zinc-500 text-xs relative z-10"
                    style={{
                      textShadow: '0 0 8px rgba(16, 185, 129, 0.3)',
                    }}
                  >
                    Procesando en Rust…
                  </span>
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

      {selectedImage && (
        <section
          aria-label="Interpretación de imagen"
          className="shrink-0 mx-3 mb-2 max-h-[48vh] overflow-y-auto rounded-xl border border-zinc-700 bg-zinc-950/90 p-3 text-zinc-200"
        >
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-emerald-300">
                Ciclo visual de interpretación
              </h2>
              <p className="truncate text-xs text-zinc-500">
                {selectedImage.name} · {(selectedImage.size / 1024).toFixed(1)} KB
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedImage(null);
                setImageAnalysis(null);
                setGeneratedImage(null);
                setSelectedHypothesisId(null);
                setRemoteImageConsent(false);
              }}
              className="rounded-md border border-zinc-700 px-2 py-1 text-xs text-zinc-400 hover:text-white"
            >
              Quitar
            </button>
          </div>

          <div className="grid gap-3 md:grid-cols-[minmax(120px,220px)_1fr]">
            {imagePreviewUrl && (
              <img
                src={imagePreviewUrl}
                alt="Vista previa de la imagen seleccionada"
                className="max-h-40 w-full rounded-lg border border-zinc-800 bg-black object-contain"
              />
            )}
            <div className="space-y-2">
              <label htmlFor="image-narrative" className="block text-xs font-medium text-zinc-300">
                Tu relato, asociaciones o hipótesis (opcional)
              </label>
              <textarea
                id="image-narrative"
                value={imageNarrative}
                onChange={(event) => {
                  setImageNarrative(event.target.value);
                  setRemoteImageConsent(false);
                  setImageAnalysis(null);
                  setSelectedHypothesisId(null);
                  setGeneratedImage(null);
                }}
                maxLength={2000}
                rows={3}
                className="w-full resize-y rounded-lg border border-zinc-700 bg-zinc-900 p-2 text-sm text-zinc-200 outline-none focus:border-emerald-600"
                placeholder="¿Qué imaginaste, qué te llama la atención o qué querés contrastar?"
              />
              <label className="flex items-start gap-2 text-xs leading-relaxed text-zinc-400">
                <input
                  type="checkbox"
                  checked={remoteImageConsent}
                  onChange={(event) => setRemoteImageConsent(event.target.checked)}
                  className="mt-0.5 accent-emerald-500"
                />
                <span>
                  Autorizo enviar esta imagen y el relato escrito al proveedor visual remoto
                  configurado para analizarla.
                </span>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={interpretSelectedImage}
                  disabled={!remoteImageConsent || isInterpretingImage}
                  className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {isInterpretingImage ? 'Interpretando…' : 'Interpretar imagen'}
                </button>
                {imageAnalysis && (
                  <span className="text-[11px] text-zinc-500">
                    {imageAnalysis.model} · {imageAnalysis.elapsed_ms} ms ·{' '}
                    {imageAnalysis.input_bytes.toLocaleString()} bytes
                  </span>
                )}
              </div>
            </div>
          </div>

          {imageAnalysis && (
            <div className="mt-4 space-y-3 border-t border-zinc-800 pt-3">
              <div>
                <h3 className="text-sm font-semibold text-white">Resumen</h3>
                <p className="mt-1 text-sm text-zinc-300">{imageAnalysis.analysis.summary}</p>
                <p className="mt-1 text-[11px] text-amber-300/80">
                  Ajuste cualitativo no calibrado; las hipótesis son posibilidades, no hechos.
                </p>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                    Observaciones visibles
                  </h3>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-zinc-300">
                    {imageAnalysis.analysis.observations.map((observation) => (
                      <li key={observation.id}>
                        <span className="font-mono text-emerald-400">{observation.id}</span> —{' '}
                        {observation.detail}
                        {observation.location ? ` (${observation.location})` : ''}
                      </li>
                    ))}
                  </ul>
                  {imageAnalysis.analysis.visible_text.length > 0 && (
                    <p className="mt-2 text-xs text-zinc-400">
                      Texto visible: {imageAnalysis.analysis.visible_text.join(' · ')}
                    </p>
                  )}
                </div>
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                    Relación con tu relato
                  </h3>
                  {(
                    [
                      [
                        'Compatible con lo visible',
                        imageAnalysis.analysis.narrative_alignment.supported_by_visual,
                      ],
                      [
                        'Posible, no confirmado',
                        imageAnalysis.analysis.narrative_alignment.plausible_not_confirmed,
                      ],
                      [
                        'No deducible de la imagen',
                        imageAnalysis.analysis.narrative_alignment.not_deducible_from_image,
                      ],
                    ] as const
                  ).map(([heading, items]) => (
                    <div key={heading} className="mt-1">
                      <p className="text-xs font-medium text-zinc-300">{heading}</p>
                      {items.length > 0 ? (
                        <ul className="list-disc pl-5 text-xs text-zinc-400">
                          {items.map((item, index) => (
                            <li key={`${heading}-${index}`}>{item}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-zinc-600">Sin elementos reportados.</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                  Escenarios en paralelo
                </h3>
                <div className="mt-2 grid gap-2 md:grid-cols-2">
                  {imageAnalysis.analysis.hypotheses.map((hypothesis) => {
                    const selected = hypothesis.id === selectedHypothesisId;
                    return (
                      <button
                        key={hypothesis.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          setSelectedHypothesisId(hypothesis.id);
                          setGeneratedImage(null);
                        }}
                        className={`rounded-lg border p-2 text-left ${
                          selected
                            ? 'border-emerald-600 bg-emerald-950/30'
                            : 'border-zinc-800 bg-zinc-900/60'
                        }`}
                      >
                        <span className="text-xs font-semibold text-emerald-300">
                          {hypothesis.id} · {hypothesis.title}
                        </span>
                        <span className="mt-1 block text-xs text-zinc-300">
                          {hypothesis.interpretation}
                        </span>
                        <span className="mt-1 block text-[11px] text-zinc-500">
                          Ajuste de evidencia: {hypothesis.evidence_fit} (no calibrado)
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedVisualHypothesis && (
                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                      Evidencia y contralecturas
                    </h3>
                    <ul className="mt-1 space-y-1 text-xs text-zinc-300">
                      {selectedVisualHypothesis.evidence.map((evidence, index) => {
                        const observation = imageAnalysis.analysis.observations.find(
                          (item) => item.id === evidence.observation_id
                        );
                        return (
                          <li key={`${evidence.observation_id}-${index}`}>
                            <span className="font-mono text-emerald-400">
                              {evidence.observation_id} · {evidence.relation}
                            </span>
                            : {evidence.explanation}
                            {observation ? ` — ${observation.detail}` : ''}
                          </li>
                        );
                      })}
                    </ul>
                    <p className="mt-2 text-xs font-medium text-zinc-400">Otras lecturas</p>
                    <ul className="list-disc pl-5 text-xs text-zinc-400">
                      {selectedVisualHypothesis.alternative_readings.map((item, index) => (
                        <li key={`alternative-${index}`}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                      Límites / incógnitas
                    </h3>
                    <ul className="list-disc pl-5 text-xs text-zinc-400">
                      {imageAnalysis.analysis.unknowns.map((item, index) => (
                        <li key={`unknown-${index}`}>{item}</li>
                      ))}
                    </ul>
                    {imageAnalysis.analysis.next_actions.length > 0 && (
                      <>
                        <p className="mt-2 text-xs font-medium text-zinc-400">
                          Próximas comprobaciones posibles
                        </p>
                        <ul className="list-disc pl-5 text-xs text-zinc-400">
                          {imageAnalysis.analysis.next_actions.map((item, index) => (
                            <li key={`next-action-${index}`}>{item}</li>
                          ))}
                        </ul>
                      </>
                    )}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={speakImageAnalysis}
                        disabled={isSpeaking}
                        className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-200 disabled:opacity-50"
                      >
                        {isSpeaking ? 'Narrando…' : 'Escuchar análisis'}
                      </button>
                      <button
                        type="button"
                        onClick={generateSelectedIllustration}
                        disabled={isGeneratingImage || !selectedVisualHypothesis}
                        className="rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        {isGeneratingImage ? 'Generando…' : 'Ilustrar esta hipótesis'}
                      </button>
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-500">
                      La ilustración envía el prompt elegido al generador; no vuelve a enviar la
                      imagen original.
                    </p>
                  </div>
                </div>
              )}

              <p className="border-t border-zinc-800 pt-2 text-sm leading-relaxed text-zinc-300">
                {imageAnalysis.analysis.narration_text}
              </p>

              {generatedImage?.storage_url && (
                <div className="rounded-lg border border-zinc-800 p-2">
                  <img
                    src={generatedImage.storage_url}
                    alt={`Ilustración conceptual: ${selectedVisualHypothesis?.title ?? 'hipótesis seleccionada'}`}
                    className="max-h-64 w-full rounded-md bg-black object-contain"
                  />
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Ilustración conceptual · {generatedImage.provider}
                    {generatedImage.metadata?.width && generatedImage.metadata.height
                      ? ` · ${generatedImage.metadata.width}×${generatedImage.metadata.height} px`
                      : ''}
                    {generatedImage.metadata?.generation_time_ms
                      ? ` · ${generatedImage.metadata.generation_time_ms} ms`
                      : ''}
                  </p>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ── Input area - Premium (hidden in Build Mode: ChatBuildPanel has its own) ── */}
      {!isBuildMode && (
        <div
          className="shrink-0 px-3 py-2 relative overflow-hidden"
          style={{
            borderTop: '1px solid #21262D',
            background: 'linear-gradient(180deg, rgba(13, 17, 23, 0.5), rgba(10, 15, 26, 0.8))',
          }}
        >
          {/* Ambient glow effect */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 50% 0%, rgba(16, 185, 129, 0.05) 0%, transparent 50%)',
            }}
          />

          {/* Voice error banner - premium */}
          {voiceState === 'error_permission' && (
            <button
              onClick={startVoice}
              className="mb-2 px-3 py-2 rounded-lg text-xs relative overflow-hidden cursor-pointer hover:brightness-110 transition-all"
              style={{
                background: 'linear-gradient(135deg, #F59E0B30, #D9770620)',
                border: '1px solid #F59E0B40',
                color: '#F59E0B',
                boxShadow: '0 0 15px rgba(245, 158, 11, 0.2)',
              }}
            >
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    'radial-gradient(circle at 20% 50%, rgba(245, 158, 11, 0.1), transparent)',
                }}
              />
              <span className="relative z-10 flex items-center gap-2">
                ⚠️ Micrófono bloqueado. <strong>Tocá para reintentar permiso</strong>
              </span>
            </button>
          )}

          {pendingDelegation && (
            <div
              className="flex items-center gap-3 rounded-2xl px-4 py-3 mb-2 relative z-10"
              style={{
                background: 'linear-gradient(135deg, rgba(245,158,11,0.12), rgba(245,158,11,0.04))',
                border: '1px solid rgba(245, 158, 11, 0.4)',
              }}
            >
              <span className="flex-1 text-sm text-amber-200/90">
                ⚡ <strong>{pendingDelegation.agentName}</strong> propone: {pendingDelegation.task}
              </span>
              <button
                onClick={() =>
                  delegateToAgent(
                    pendingDelegation.agentName,
                    pendingDelegation.task,
                    pendingDelegation.userRequest
                  )
                }
                className="flex-shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold text-black"
                style={{
                  background: 'linear-gradient(135deg, #F59E0B, #F97316)',
                  boxShadow: '0 0 15px rgba(245, 158, 11, 0.4)',
                }}
              >
                Delegar
              </button>
              <button
                onClick={() => setPendingDelegation(null)}
                className="flex-shrink-0 rounded-full px-3 py-1.5 text-sm text-zinc-400 hover:text-zinc-200"
                style={{ border: '1px solid #30363D' }}
              >
                No
              </button>
            </div>
          )}

          <div
            className="flex items-end gap-3 rounded-2xl px-4 py-3 relative z-10"
            style={{
              background: 'linear-gradient(135deg, #161B22, #09090b)',
              border: `1px solid ${isListening ? '#10B98160' : '#30363D'}`,
              transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
              boxShadow: isListening
                ? '0 0 30px rgba(16, 185, 129, 0.3), 0 0 60px rgba(16, 185, 129, 0.15), inset 0 1px 0 rgba(16, 185, 129, 0.2)'
                : '0 4px 20px rgba(0, 0, 0, 0.3)',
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
              className="flex-1 bg-transparent text-zinc-200 text-sm placeholder-zinc-600 resize-none outline-none"
              style={{ maxHeight: 120, overflowY: 'auto' }}
            />

            {/* File upload button - premium */}
            <input
              ref={fileInputRef}
              type="file"
              id="file-upload-input"
              name="file-upload"
              style={{ display: 'none' }}
              onChange={handleFileUpload}
              accept="image/png,image/jpeg,image/webp,.pdf,.doc,.docx,.txt,.md"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoading || isUploading}
              title="Subir archivo o imagen"
              className="flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center premium-button-hover relative overflow-hidden"
              style={{
                background: 'linear-gradient(135deg, #3B82F6, #6366F1)',
                boxShadow: '0 0 15px rgba(59, 130, 246, 0.4), 0 0 30px rgba(59, 130, 246, 0.2)',
              }}
            >
              {/* Inner glow */}
              <div
                className="absolute inset-0 rounded-full pointer-events-none"
                style={{
                  boxShadow: 'inset 0 0 10px rgba(255, 255, 255, 0.2)',
                }}
              />
              {isUploading ? (
                <Loader2 size={16} className="text-white relative z-10 animate-spin" />
              ) : (
                <Paperclip size={16} className="text-white relative z-10" />
              )}
            </button>

            {/* Screen capture button - premium */}
            <button
              onClick={handleScreenCapture}
              disabled={isLoading || isCapturing}
              title="Capturar pantalla"
              className="flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center premium-button-hover relative overflow-hidden"
              style={{
                background: 'linear-gradient(135deg, #8B5CF6, #A855F7)',
                boxShadow: '0 0 15px rgba(139, 92, 246, 0.4), 0 0 30px rgba(139, 92, 246, 0.2)',
              }}
            >
              {/* Inner glow */}
              <div
                className="absolute inset-0 rounded-full pointer-events-none"
                style={{
                  boxShadow: 'inset 0 0 10px rgba(255, 255, 255, 0.2)',
                }}
              />
              {isCapturing ? (
                <Loader2 size={16} className="text-white relative z-10 animate-spin" />
              ) : (
                <Video size={16} className="text-white relative z-10" />
              )}
            </button>

            {/* Voice button - premium pulse */}
            <button
              id="voice-toggle-btn"
              onClick={isListening ? stopVoice : startVoice}
              disabled={isLoading || voiceState === 'requesting_permission'}
              title={isListening ? '🛑 Detener y transcribir' : '🎙️ Hablar con el agente'}
              className="flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center premium-button-hover relative overflow-hidden"
              style={{
                background: isListening
                  ? 'linear-gradient(135deg, #DC2626, #EF4444)'
                  : 'linear-gradient(135deg, #1A5F1A, #10B981)',
                boxShadow: isListening
                  ? '0 0 25px rgba(220, 38, 38, 0.5), 0 0 50px rgba(220, 38, 38, 0.3), inset 0 0 10px rgba(255, 255, 255, 0.2)'
                  : '0 0 15px rgba(16, 185, 129, 0.4), 0 0 30px rgba(16, 185, 129, 0.2)',
                animation: isListening ? 'glow-border 1.5s infinite' : 'none',
              }}
            >
              {/* Inner glow */}
              <div
                className="absolute inset-0 rounded-full pointer-events-none"
                style={{
                  boxShadow: 'inset 0 0 10px rgba(255, 255, 255, 0.2)',
                }}
              />
              {voiceState === 'requesting_permission' ? (
                <div
                  className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin relative z-10"
                  style={{
                    boxShadow: '0 0 10px rgba(255, 255, 255, 0.5)',
                  }}
                />
              ) : isListening ? (
                <StopCircle size={16} className="text-white relative z-10" />
              ) : (
                <Mic size={16} className="text-white relative z-10" />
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
              <Send size={14} className="text-white" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
