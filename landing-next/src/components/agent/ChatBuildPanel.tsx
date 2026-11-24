'use client';

/**
 * ChatBuildPanel — ByeBut Unicorn Plan Phase 1
 *
 * Integrates app generation directly inside the agent chat,
 * matching Grok Build Mode and Google AI Studio capabilities:
 * - Chat + generate in one unified flow
 * - Live preview URL surfaced inline
 * - Contextual next-step suggestions
 * - AI chips toolbar (brand logo, auth, database, charts, etc.)
 * - Generated file tree
 *
 * Usage: Drop inside ByeButAgentConsole or IDEDashboard as a toggle mode.
 *
 * 2026-10-20 — ByeBut Unicorn Plan
 */

import { useState, useRef, useEffect, useCallback } from 'react';

// ─── Types (mirror of Rust ChatBuildResponse) ─────────────────────────────────

interface GeneratedFileInfo {
  path: string;
  file_type: 'component' | 'page' | 'api' | 'config' | 'hook' | 'util';
  description: string;
}

interface NextStep {
  id: string;
  title: string;
  why: string;
  alternatives: string[];
  chip_type: string;
  priority: number;
  action_prompt: string;
}

interface AIChip {
  id: string;
  label: string;
  icon: string;
  action: string;
  chip_type: string;
  enabled: boolean;
  contextual: boolean;
  priority_score: number;
}

interface GeneratedAsset {
  asset_type: string;
  url: string | null;
  status: 'generated' | 'pending' | 'available';
}

interface ChatBuildResponse {
  text: string;
  mode: string;
  gate: 'create_app' | 'add_feature' | 'modify_app' | 'chat';
  session_id: string | null;
  trace_ms: number;
  build_started: boolean;
  app_name: string;
  generated_files: GeneratedFileInfo[];
  preview_url: string | null;
  next_steps: NextStep[];
  ai_chips: AIChip[];
  assets: GeneratedAsset[];
  suggest: unknown;
}

interface BuildMessage {
  id: string;
  role: 'user' | 'agent';
  content: string;
  response?: ChatBuildResponse;
  timestamp: Date;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function FileTypeIcon({ type }: { type: string }) {
  const icons: Record<string, string> = {
    component: '⚛️',
    page: '📄',
    api: '🔌',
    config: '⚙️',
    hook: '🪝',
    util: '🛠️',
  };
  return <span>{icons[type] ?? '📁'}</span>;
}

function ChipPriorityBar({ score }: { score: number }) {
  const pct = Math.round(score * 100);
  return (
    <div className="h-0.5 w-full bg-white/10 rounded-full mt-1">
      <div
        className="h-full bg-gradient-to-r from-violet-500 to-cyan-400 rounded-full transition-all duration-500"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function GeneratedFileTree({ files }: { files: GeneratedFileInfo[] }) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? files : files.slice(0, 5);

  return (
    <div className="mt-3 bg-black/30 rounded-xl border border-white/5 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/5">
        <span className="text-xs font-mono text-slate-400">
          📂 {files.length} archivos generados
        </span>
        {files.length > 5 && (
          <button
            onClick={() => setExpanded((e) => !e)}
            className="text-xs text-violet-400 hover:text-violet-300 transition-colors"
          >
            {expanded ? 'Colapsar' : `Ver todos (${files.length})`}
          </button>
        )}
      </div>
      <div className="px-3 py-2 space-y-1">
        {shown.map((f) => (
          <div key={f.path} className="flex items-start gap-2 group">
            <FileTypeIcon type={f.file_type} />
            <div className="min-w-0">
              <p className="text-xs font-mono text-slate-300 truncate group-hover:text-white transition-colors">
                {f.path.split('/').slice(-2).join('/')}
              </p>
              <p className="text-[10px] text-slate-500 truncate">{f.description}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function NextStepCard({ step, onAccept }: { step: NextStep; onAccept: (prompt: string) => void }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="bg-white/5 hover:bg-white/8 border border-white/10 rounded-xl p-3 transition-all duration-200 group">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-slate-200 leading-tight">{step.title}</p>
          {expanded && (
            <>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">{step.why}</p>
              <div className="flex flex-wrap gap-1 mt-2">
                {step.alternatives.map((alt) => (
                  <span
                    key={alt}
                    className="text-[10px] bg-white/5 border border-white/10 rounded-full px-2 py-0.5 text-slate-400"
                  >
                    {alt}
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            onClick={() => setExpanded((e) => !e)}
            className="text-xs text-slate-500 hover:text-slate-300 transition-colors px-1"
            aria-label="Expandir detalle"
          >
            {expanded ? '▲' : '▼'}
          </button>
          <button
            onClick={() => onAccept(step.action_prompt)}
            className="text-xs bg-violet-600/80 hover:bg-violet-500 text-white rounded-lg px-3 py-1 transition-all duration-200 font-medium"
          >
            Agregar
          </button>
        </div>
      </div>
    </div>
  );
}

function AIChipsToolbar({
  chips,
  onChipClick,
}: {
  chips: AIChip[];
  onChipClick: (chip: AIChip) => void;
}) {
  // Show contextual chips first, then rest sorted by priority
  const sorted = [...chips].sort((a, b) => {
    if (a.contextual !== b.contextual) return a.contextual ? -1 : 1;
    return b.priority_score - a.priority_score;
  });

  return (
    <div className="flex flex-wrap gap-1.5 pb-2">
      {sorted.slice(0, 8).map((chip) => (
        <button
          key={chip.id}
          onClick={() => onChipClick(chip)}
          disabled={chip.enabled}
          title={chip.action}
          className={[
            'flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-all duration-200 border',
            chip.enabled
              ? 'bg-green-500/20 border-green-500/40 text-green-300 cursor-default'
              : chip.contextual
                ? 'bg-violet-500/20 border-violet-500/40 text-violet-300 hover:bg-violet-500/30 cursor-pointer'
                : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10 hover:text-slate-200 cursor-pointer',
          ].join(' ')}
        >
          <span>{chip.icon}</span>
          <span>{chip.label}</span>
          {chip.enabled && <span className="text-green-400">✓</span>}
        </button>
      ))}
    </div>
  );
}

function LivePreviewBanner({
  previewUrl,
  appName,
  buildStarted,
}: {
  previewUrl: string | null;
  appName: string;
  buildStarted: boolean;
}) {
  if (!buildStarted && !previewUrl) return null;

  return (
    <div className="mt-3 rounded-xl border border-violet-500/30 bg-violet-500/10 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b border-violet-500/20">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
          <span className="text-xs font-medium text-violet-300">Live Preview — {appName}</span>
        </div>
        {previewUrl && (
          <a
            href={previewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-violet-400 hover:text-violet-200 transition-colors"
          >
            Abrir ↗
          </a>
        )}
      </div>
      <div className="h-48 bg-black/30 flex items-center justify-center relative overflow-hidden">
        {buildStarted ? (
          previewUrl ? (
            <iframe
              src={previewUrl}
              className="absolute inset-0 w-full h-full border-0 scale-75 origin-top-left"
              style={{ width: '133%', height: '133%' }}
              title={`Preview de ${appName}`}
            />
          ) : (
            <div className="text-center space-y-2">
              <div className="flex gap-1 justify-center">
                {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                  <div
                    key={i}
                    className="w-1.5 h-8 bg-violet-500 rounded-full animate-pulse"
                    style={{ animationDelay: `${i * 100}ms` }}
                  />
                ))}
              </div>
              <p className="text-xs text-slate-400">Generando archivos...</p>
            </div>
          )
        ) : (
          <p className="text-xs text-slate-500">Preview disponible al crear una app</p>
        )}
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

interface ChatBuildPanelProps {
  sessionId?: string;
  userTier?: string;
  onMessageSent?: (msg: string) => void;
  /** Called when "switch to standard chat" is clicked */
  onSwitchToChat?: () => void;
  className?: string;
  /** Embedded inside ByeButAgentConsole: slim header bar instead of full panel chrome. */
  embedded?: boolean;
}

const RUST_SIDECAR_URL = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL ?? 'http://localhost:8080';

export function ChatBuildPanel({
  sessionId: initialSessionId,
  userTier = 'pro',
  onMessageSent,
  onSwitchToChat,
  className = '',
  embedded = false,
}: ChatBuildPanelProps) {
  const [messages, setMessages] = useState<BuildMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState(initialSessionId ?? '');
  const [currentChips, setCurrentChips] = useState<AIChip[]>([]);
  const [currentNextSteps, setCurrentNextSteps] = useState<NextStep[]>([]);
  const [latestPreviewUrl, setLatestPreviewUrl] = useState<string | null>(null);
  const [currentAppName, setCurrentAppName] = useState<string>('');
  const [buildStarted, setBuildStarted] = useState(false);
  const [template, setTemplate] = useState<'nextjs' | 'react' | 'landing'>('nextjs');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Auto-resize textarea
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, 160)}px`;
  }, [input]);

  const sendMessage = useCallback(
    async (text: string) => {
      if (!text.trim() || isLoading) return;

      const userMsg: BuildMessage = {
        id: crypto.randomUUID(),
        role: 'user',
        content: text.trim(),
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setIsLoading(true);
      onMessageSent?.(text.trim());

      try {
        let res: Response;
        try {
          res = await fetch(`${RUST_SIDECAR_URL}/api/v1/agent/chat-build`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: text.trim(),
              session_id: sessionId || undefined,
              user_tier: userTier,
              template,
              generate: true,
            }),
          });
        } catch {
          // Fallback to Express backend proxy
          res = await fetch('/api/agent/chat-build', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: text.trim(),
              session_id: sessionId || undefined,
              tier: userTier,
              template,
              generate: true,
            }),
          });
        }

        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: ChatBuildResponse = await res.json();

        // Update session
        if (data.session_id) setSessionId(data.session_id);

        // Update global state from response
        if (data.ai_chips.length > 0) setCurrentChips(data.ai_chips);
        if (data.next_steps.length > 0) setCurrentNextSteps(data.next_steps);
        if (data.preview_url) setLatestPreviewUrl(data.preview_url);
        if (data.app_name) setCurrentAppName(data.app_name);
        if (data.build_started) setBuildStarted(true);

        const agentMsg: BuildMessage = {
          id: crypto.randomUUID(),
          role: 'agent',
          content: data.text,
          response: data,
          timestamp: new Date(),
        };

        setMessages((prev) => [...prev, agentMsg]);
      } catch (err) {
        const errMsg: BuildMessage = {
          id: crypto.randomUUID(),
          role: 'agent',
          content: `⚠️ Error conectando con el Rust Sidecar: ${err instanceof Error ? err.message : 'Error desconocido'}. Verificá que el sidecar esté corriendo en puerto 8080.`,
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev, errMsg]);
      } finally {
        setIsLoading(false);
      }
    },
    [isLoading, sessionId, userTier, template, onMessageSent]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const handleChipClick = (chip: AIChip) => {
    sendMessage(chip.action);
  };

  const handleNextStepAccept = (prompt: string) => {
    sendMessage(prompt);
  };

  const quickPrompts = [
    {
      label: '🏋️ App de fitness',
      prompt:
        'Crea una app de fitness con dashboard de entrenamiento, charts de progreso y sistema de workouts',
    },
    {
      label: '🛍️ E-commerce',
      prompt:
        'Crea un e-commerce moderno con catálogo de productos, carrito y checkout con Mercado Pago',
    },
    {
      label: '📊 SaaS Dashboard',
      prompt: 'Crea un dashboard SaaS con analytics, gestión de usuarios y billing',
    },
    {
      label: '💬 Chat app',
      prompt: 'Crea una app de mensajería en tiempo real con canales y mensajes privados',
    },
    {
      label: '🌱 Landing page',
      prompt: 'Crea una landing page para startup con hero, features, testimonials y CTA',
    },
  ];

  const templateSelector = (
    <select
      value={template}
      onChange={(e) => setTemplate(e.target.value as typeof template)}
      className="text-[10px] bg-white/5 border border-white/10 rounded-md px-1.5 py-0.5 text-slate-400 hover:bg-white/10 transition-colors cursor-pointer"
      title="Template del proyecto generado"
    >
      <option value="nextjs">Next.js 16</option>
      <option value="react">React + Vite</option>
      <option value="landing">Landing Page</option>
    </select>
  );

  return (
    <div className={`flex flex-col h-full bg-transparent text-slate-100 ${className}`}>
      {/* ── Header ── */}
      {embedded ? (
        <div className="flex items-center gap-2 px-3 h-8 border-b border-white/5 flex-shrink-0">
          <span className="text-[11px] font-semibold text-violet-300">🏗️ Build</span>
          {templateSelector}
          <div className="flex-1" />
          {onSwitchToChat && (
            <button
              onClick={onSwitchToChat}
              className="text-[10px] text-slate-500 hover:text-slate-300 transition-colors"
            >
              Chat →
            </button>
          )}
        </div>
      ) : (
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/5 flex-shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-violet-500 animate-pulse" />
            <span className="text-sm font-semibold text-slate-200">Build Mode</span>
            <span className="text-[10px] bg-violet-500/20 text-violet-400 border border-violet-500/30 rounded-full px-2 py-0.5">
              ✨ Unicorn
            </span>
          </div>
          <div className="flex items-center gap-2">
            {templateSelector}
            {onSwitchToChat && (
              <button
                onClick={onSwitchToChat}
                className="text-xs text-slate-500 hover:text-slate-300 transition-colors"
              >
                Modo Chat →
              </button>
            )}
          </div>
        </div>
      )}

      {/* ── AI Chips Toolbar ── */}
      {currentChips.length > 0 && (
        <div className="px-4 pt-3 flex-shrink-0">
          <AIChipsToolbar chips={currentChips} onChipClick={handleChipClick} />
        </div>
      )}

      {/* ── Messages ── */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-4 scroll-smooth">
        {/* Empty state */}
        {messages.length === 0 && (
          <div className="space-y-6 py-4">
            <div className="text-center space-y-2">
              <div className="text-4xl">🚀</div>
              <h2 className="text-lg font-semibold text-slate-200">Crear una app en segundos</h2>
              <p className="text-sm text-slate-400 max-w-xs mx-auto">
                Describí qué querés construir y el agente genera la estructura completa con
                archivos, diseño y código.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {quickPrompts.map((qp) => (
                <button
                  key={qp.label}
                  onClick={() => sendMessage(qp.prompt)}
                  className="flex items-center gap-3 text-left w-full px-3 py-2.5 bg-white/5 hover:bg-white/10 border border-white/8 rounded-xl text-sm text-slate-300 hover:text-white transition-all duration-200 group"
                >
                  <span className="text-base">{qp.label.split(' ')[0]}</span>
                  <span className="flex-1 truncate">{qp.label.split(' ').slice(1).join(' ')}</span>
                  <span className="text-slate-600 group-hover:text-slate-400 transition-colors text-xs">
                    →
                  </span>
                </button>
              ))}
            </div>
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
                'max-w-[85%] rounded-2xl px-4 py-3 space-y-3',
                msg.role === 'user'
                  ? 'bg-violet-600/80 text-white rounded-br-sm'
                  : 'bg-white/5 border border-white/8 text-slate-200 rounded-bl-sm',
              ].join(' ')}
            >
              {/* Message text */}
              <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>

              {/* Build response extras */}
              {msg.response && msg.role === 'agent' && (
                <>
                  {/* Gate badge */}
                  {msg.response.gate !== 'chat' && (
                    <div className="flex items-center gap-2">
                      <span
                        className={[
                          'text-[10px] rounded-full px-2 py-0.5 font-medium',
                          msg.response.gate === 'create_app'
                            ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                            : msg.response.gate === 'add_feature'
                              ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                              : 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30',
                        ].join(' ')}
                      >
                        {msg.response.gate === 'create_app'
                          ? '🏗️ Creando app'
                          : msg.response.gate === 'add_feature'
                            ? '➕ Agregando feature'
                            : '✏️ Modificando'}
                      </span>
                      <span className="text-[10px] text-slate-500">{msg.response.trace_ms}ms</span>
                    </div>
                  )}

                  {/* Live preview */}
                  <LivePreviewBanner
                    previewUrl={msg.response.preview_url}
                    appName={msg.response.app_name}
                    buildStarted={msg.response.build_started}
                  />

                  {/* Generated files */}
                  {msg.response.generated_files.length > 0 && (
                    <GeneratedFileTree files={msg.response.generated_files} />
                  )}

                  {/* Next steps */}
                  {msg.response.next_steps.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                        💡 Sugerencias
                      </p>
                      <div className="space-y-1.5">
                        {msg.response.next_steps.slice(0, 3).map((step) => (
                          <NextStepCard key={step.id} step={step} onAccept={handleNextStepAccept} />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* AI Chips for this message */}
                  {msg.response.ai_chips.filter((c) => c.contextual).length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                        ⚡ Agregar rápido
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.response.ai_chips
                          .filter((c) => c.contextual && !c.enabled)
                          .slice(0, 5)
                          .map((chip) => (
                            <button
                              key={chip.id}
                              onClick={() => sendMessage(chip.action)}
                              className="flex items-center gap-1 px-2.5 py-1 bg-white/5 hover:bg-violet-500/20 border border-white/10 hover:border-violet-500/40 rounded-full text-xs text-slate-400 hover:text-violet-300 transition-all duration-200"
                            >
                              <span>{chip.icon}</span>
                              <span>{chip.label}</span>
                            </button>
                          ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Timestamp */}
              <p className="text-[10px] text-slate-600">
                {msg.timestamp.toLocaleTimeString('es-UY', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
            </div>
          </div>
        ))}

        {/* Loading indicator */}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-white/5 border border-white/8 rounded-2xl rounded-bl-sm px-4 py-3">
              <div className="flex items-center gap-1.5">
                <div className="flex gap-0.5">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-bounce"
                      style={{ animationDelay: `${i * 150}ms` }}
                    />
                  ))}
                </div>
                <span className="text-xs text-slate-500">Generando...</span>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* ── Persistent Next Steps (sidebar style) ── */}
      {currentNextSteps.length > 0 && messages.length > 0 && (
        <div className="px-4 pb-2 flex-shrink-0 border-t border-white/5 pt-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
              Próximos pasos
            </span>
            <span className="text-[10px] text-slate-600">
              {currentNextSteps.length} disponibles
            </span>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
            {currentNextSteps.slice(0, 4).map((step) => (
              <button
                key={step.id}
                onClick={() => sendMessage(step.action_prompt)}
                title={step.why}
                className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-white/5 hover:bg-violet-500/15 border border-white/8 hover:border-violet-500/30 rounded-xl text-xs text-slate-400 hover:text-violet-300 transition-all duration-200 whitespace-nowrap"
              >
                <span className="text-sm">{step.title.split(' ')[0]}</span>
                <span>{step.title.split(' ').slice(1).join(' ')}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Input ── */}
      <div className="px-4 pb-4 pt-2 flex-shrink-0">
        <div className="flex items-end gap-2 bg-white/5 border border-white/10 hover:border-white/20 focus-within:border-violet-500/50 rounded-2xl px-3 py-2 transition-all duration-200">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              messages.length === 0
                ? 'Describí la app que querés crear...'
                : 'Pedí un cambio o nueva feature...'
            }
            rows={1}
            className="flex-1 bg-transparent text-sm text-slate-200 placeholder:text-slate-600 resize-none outline-none min-h-[24px] max-h-[160px] leading-relaxed"
            disabled={isLoading}
          />
          <button
            onClick={() => sendMessage(input)}
            disabled={!input.trim() || isLoading}
            className="flex-shrink-0 w-8 h-8 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:bg-white/10 disabled:text-slate-600 text-white flex items-center justify-center transition-all duration-200 text-sm"
            aria-label="Enviar"
          >
            {isLoading ? (
              <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              '↑'
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ChatBuildPanel;
