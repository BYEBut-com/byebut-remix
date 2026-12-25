'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { authenticatedFetch, hasAuthSession } from '@/lib/api';

const API_URL = 'http://127.0.0.1:8097/query';
const HUB_API = '/api/v1/chat-hub';
const SESSIONS_KEY = 'byebut.chat.sessions.v1';
const READ_KEY = 'byebut.chat.hub.read';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  source?: string;
  latencyMs?: number;
  cached?: boolean;
  timestamp: string;
  like?: boolean | null;
  error?: boolean;
}

interface ChatSession {
  id: string;
  title: string;
  createdAt: string;
  messages: ChatMessage[];
}

interface HubNotification {
  id: string;
  kind: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  route?: string;
  source_at?: string;
}

interface HubSuggestion {
  id: string;
  text: string;
  prompt?: string;
  route?: string;
}

const now = () => new Date().toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit' });

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function loadSessions(): { sessions: ChatSession[]; currentId: string } {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.sessions?.length) return parsed;
    }
  } catch {
    /* storage corrupto: arrancar limpio */
  }
  const s: ChatSession = {
    id: uid(),
    title: 'Sesión 1',
    createdAt: new Date().toISOString(),
    messages: [],
  };
  return { sessions: [s], currentId: s.id };
}

const SEV_COLOR: Record<string, string> = {
  critical: '#EF4444',
  warning: '#F59E0B',
  info: '#3B82F6',
};

// Rutas internas conocidas → links clickeables dentro de las respuestas.
const ROUTE_RE =
  /(^|[\s("'`])((?:\/dashboard|\/admin|\/ide|\/beds|\/chat-hybrid|\/legal|\/api|\/blog|\/pricing|\/enroll|\/verificar)[a-zA-Z0-9\-_/.[\]]*)/g;

function renderContent(text: string) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  ROUTE_RE.lastIndex = 0;
  while ((m = ROUTE_RE.exec(text)) !== null) {
    const prefix = m[1] || '';
    const route = m[2];
    const start = m.index + prefix.length;
    if (start > last) parts.push(text.slice(last, start));
    parts.push(
      <Link
        key={`${start}-${route}`}
        href={route}
        style={{ color: '#60A5FA', textDecoration: 'underline' }}
        onClick={(e) => e.stopPropagation()}
      >
        {route}
      </Link>
    );
    last = start + route.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export default function ChatHybridPage() {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentId, setCurrentId] = useState('');
  const [hydrated, setHydrated] = useState(false);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [agentMode, setAgentMode] = useState(false);
  const [agentAuthed, setAgentAuthed] = useState<boolean | null>(null);
  const [notifications, setNotifications] = useState<HubNotification[]>([]);
  const [suggestions, setSuggestions] = useState<HubSuggestion[]>([]);
  const [hubOnline, setHubOnline] = useState<boolean | null>(null);
  const [bellOpen, setBellOpen] = useState(false);
  const [sessionMenuOpen, setSessionMenuOpen] = useState(false);
  const [readIds, setReadIds] = useState<string[]>([]);
  const recognitionRef = useRef<any>(null);
  const mainRef = useRef<HTMLDivElement>(null);

  const session = sessions.find((s) => s.id === currentId) || sessions[0];
  const messages = session?.messages || [];

  // Hidratación desde localStorage (post-mount para evitar mismatch SSR).
  useEffect(() => {
    const data = loadSessions();
    setSessions(data.sessions);
    setCurrentId(data.currentId);
    setHydrated(true);
    const prompt = new URLSearchParams(window.location.search).get('prompt');
    if (prompt) {
      setInput(prompt);
      const url = new URL(window.location.href);
      url.searchParams.delete('prompt');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
    try {
      setReadIds(JSON.parse(localStorage.getItem(READ_KEY) || '[]'));
    } catch {
      setReadIds([]);
    }
  }, []);

  // Persistir sesiones.
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(SESSIONS_KEY, JSON.stringify({ sessions, currentId }));
    } catch {
      /* quota: ignorar */
    }
  }, [sessions, currentId, hydrated]);

  // Manifest propio del chat (PWA instalable con nombre/íconos del chat).
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const prev = link?.getAttribute('href');
    link?.setAttribute('href', '/manifest-chat.json');
    return () => {
      if (link && prev) link.setAttribute('href', prev);
    };
  }, []);

  // Auth disponible para modo agente.
  useEffect(() => {
    hasAuthSession()
      .then(setAgentAuthed)
      .catch(() => setAgentAuthed(false));
  }, []);

  // ── Chat Hub: insights (campanita + sugerencias) ─────────────────────
  const loadInsights = useCallback(async () => {
    try {
      const res = await fetch(`${HUB_API}/insights`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setNotifications(data.notifications || []);
      setSuggestions(data.suggestions || []);
      setHubOnline(true);
    } catch {
      setHubOnline(false);
    }
  }, []);

  useEffect(() => {
    loadInsights();
    const t = setInterval(loadInsights, 60000);
    return () => clearInterval(t);
  }, [loadInsights]);

  const unreadCount = notifications.filter((n) => !readIds.includes(n.id)).length;

  const openBell = () => {
    setBellOpen((v) => !v);
    if (!bellOpen) {
      const ids = notifications.map((n) => n.id);
      const merged = Array.from(new Set([...readIds, ...ids])).slice(-500);
      setReadIds(merged);
      try {
        localStorage.setItem(READ_KEY, JSON.stringify(merged));
      } catch {
        /* ignorar */
      }
    }
  };

  // Auto-scroll al último mensaje.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: mainRef.current.scrollHeight });
  }, [messages.length, isLoading]);

  // ── Sesiones ─────────────────────────────────────────────────────────
  const updateSession = useCallback(
    (fn: (s: ChatSession) => ChatSession) => {
      setSessions((prev) => prev.map((s) => (s.id === currentId ? fn(s) : s)));
    },
    [currentId]
  );

  const pushMessage = useCallback(
    (msg: Omit<ChatMessage, 'id' | 'timestamp'>) => {
      updateSession((s) => ({
        ...s,
        title:
          s.messages.length === 0 && msg.role === 'user'
            ? msg.content.slice(0, 48) + (msg.content.length > 48 ? '…' : '')
            : s.title,
        messages: [...s.messages, { ...msg, id: uid(), timestamp: now() } as ChatMessage],
      }));
    },
    [updateSession]
  );

  const newSession = () => {
    const s: ChatSession = {
      id: uid(),
      title: `Sesión ${sessions.length + 1}`,
      createdAt: new Date().toISOString(),
      messages: [],
    };
    setSessions((prev) => [...prev, s]);
    setCurrentId(s.id);
    setSessionMenuOpen(false);
  };

  const duplicateSession = () => {
    if (!session) return;
    const copy: ChatSession = {
      ...session,
      id: uid(),
      title: `${session.title} (copia)`,
      createdAt: new Date().toISOString(),
      messages: session.messages.map((m) => ({ ...m, id: uid() })),
    };
    setSessions((prev) => [...prev, copy]);
    setCurrentId(copy.id);
    setSessionMenuOpen(false);
  };

  const shareSession = async () => {
    if (!session) return;
    const md = [
      `# ${session.title}`,
      `_${new Date(session.createdAt).toLocaleString('es-UY')}_`,
      '',
      ...session.messages.map(
        (m) => `**${m.role === 'user' ? 'Vos' : 'Chat'}** (${m.timestamp}):\n${m.content}\n`
      ),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(md);
    } catch {
      /* portapapeles no disponible */
    }
  };

  // ── Envío de mensajes ────────────────────────────────────────────────
  const submitQuery = async (raw: string) => {
    const query = raw.trim();
    if (!query || isLoading) return;
    pushMessage({ role: 'user', content: query });
    setInput('');
    setIsLoading(true);

    try {
      if (agentMode) {
        await submitAgent(query);
      } else {
        const res = await fetch(API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: query }),
        });
        const data = await res.json();
        pushMessage({
          role: 'assistant',
          content: data.response ?? JSON.stringify(data),
          source: data.source,
          latencyMs: data.latency_ms,
          cached: data.cached,
        });
      }
    } catch (error) {
      pushMessage({
        role: 'assistant',
        content: 'Error: ' + error,
        error: true,
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Modo agente: `!cmd` → shell del sidecar; resto → chat del agente Rust.
  const submitAgent = async (query: string) => {
    if (agentAuthed === false) {
      pushMessage({
        role: 'assistant',
        content:
          'El modo agente necesita sesión de admin. Iniciá sesión en la plataforma o usá el modo consulta (daemon local).',
        source: 'agent',
        error: true,
      });
      return;
    }

    if (query.startsWith('!')) {
      const command = query.slice(1).trim();
      const res = await authenticatedFetch('/api/agent/shell/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command,
          working_directory: '.',
          timeout_ms: 60000,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushMessage({
          role: 'assistant',
          content: `Shell error HTTP ${res.status}: ${data.error || data.message || 'sin detalle'}`,
          source: 'shell',
          error: true,
        });
        return;
      }
      const out = [
        data.stdout ? `$ ${command}\n${data.stdout}` : `$ ${command}`,
        data.stderr ? `\n[stderr]\n${data.stderr}` : '',
        data.execution_time_ms != null ? `\n(${data.execution_time_ms}ms)` : '',
      ].join('');
      pushMessage({
        role: 'assistant',
        content: out || '(sin output)',
        source: 'shell',
        latencyMs: data.execution_time_ms,
      });
      return;
    }

    const res = await authenticatedFetch('/api/agent/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: query,
        tier: 'internal',
        session_id: session?.id,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      pushMessage({
        role: 'assistant',
        content: `Agente error HTTP ${res.status}: ${data.error || data.message || 'sin detalle'}`,
        source: 'agent',
        error: true,
      });
      return;
    }
    const content =
      data.response || data.message || data.reply || data.content || JSON.stringify(data);
    pushMessage({
      role: 'assistant',
      content: typeof content === 'string' ? content : JSON.stringify(content),
      source: 'agent',
      latencyMs: data.latency_ms,
    });
  };

  const handleSubmit = (e: any) => {
    e.preventDefault();
    submitQuery(input);
  };

  // ── Acciones por mensaje ─────────────────────────────────────────────
  const copyToClipboard = (text: string) => navigator.clipboard.writeText(text);

  const toggleLike = (idx: number, like: boolean) => {
    const msg = messages[idx];
    if (!msg) return;
    const next = msg.like === like ? null : like;
    updateSession((s) => ({
      ...s,
      messages: s.messages.map((m, i) => (i === idx ? { ...m, like: next } : m)),
    }));

    // Persistir feedback si hay sesión admin (fire-and-forget).
    if (next !== null) {
      authenticatedFetch(`${HUB_API}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating: next ? 'up' : 'down',
          source: msg.source,
          latency_ms: msg.latencyMs,
          cached: msg.cached,
          session_id: session?.id,
          message_excerpt: msg.content.slice(0, 280),
        }),
      }).catch(() => {
        /* sin auth o hub caído: el like queda local igual */
      });
    }
  };

  // ── Voz ──────────────────────────────────────────────────────────────
  const startRecording = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      alert('Tu navegador no soporta transcripción de voz. Usá Chrome o Edge.');
      return;
    }
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = 'es-UY';
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event: any) => {
      setInput(event.results[0][0].transcript);
    };
    recognition.onerror = () => setIsRecording(false);
    recognition.onend = () => setIsRecording(false);
    recognition.start();
    recognitionRef.current = recognition;
    setIsRecording(true);
  };

  const stopRecording = () => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setIsRecording(false);
  };

  const btnStyle: React.CSSProperties = {
    background: 'transparent',
    border: '1px solid #374151',
    borderRadius: '4px',
    padding: '4px 8px',
    color: '#9CA3AF',
    cursor: 'pointer',
    fontSize: '12px',
    display: 'flex',
    alignItems: 'center',
    gap: '4px',
  };

  if (!hydrated) {
    return (
      <div
        style={{
          height: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#0B0F19',
          color: '#6B7280',
        }}
      >
        Cargando chat…
      </div>
    );
  }

  return (
    <div
      style={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        background: '#0B0F19',
        color: '#E2E8F0',
      }}
    >
      {/* Header */}
      <header
        style={{
          padding: '12px 16px',
          borderBottom: '1px solid #374151',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
        }}
      >
        <h1 style={{ color: 'white', margin: 0, fontSize: '18px' }}>Chat Hybrid</h1>

        {/* Selector de sesión */}
        <div style={{ position: 'relative' }}>
          <button
            onClick={() => setSessionMenuOpen((v) => !v)}
            style={{ ...btnStyle, borderRadius: '6px' }}
            title="Sesiones"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            {session?.title || 'Sesión'}
          </button>
          {sessionMenuOpen && (
            <div
              style={{
                position: 'absolute',
                top: '110%',
                left: 0,
                zIndex: 50,
                background: '#111827',
                border: '1px solid #374151',
                borderRadius: '8px',
                minWidth: '240px',
                maxHeight: '300px',
                overflowY: 'auto',
                boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
              }}
            >
              {sessions.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    setCurrentId(s.id);
                    setSessionMenuOpen(false);
                  }}
                  style={{
                    display: 'block',
                    width: '100%',
                    textAlign: 'left',
                    padding: '8px 12px',
                    background: s.id === currentId ? '#1F2937' : 'transparent',
                    border: 'none',
                    color: s.id === currentId ? '#60A5FA' : '#E5E7EB',
                    cursor: 'pointer',
                    fontSize: '13px',
                  }}
                >
                  {s.title}
                  <span style={{ color: '#6B7280', fontSize: '11px', marginLeft: '8px' }}>
                    {s.messages.length} msg
                  </span>
                </button>
              ))}
              <div style={{ borderTop: '1px solid #374151', padding: '6px' }}>
                <button
                  onClick={newSession}
                  style={{ ...btnStyle, width: '100%', justifyContent: 'center' }}
                >
                  + Nueva sesión
                </button>
                <button
                  onClick={duplicateSession}
                  style={{ ...btnStyle, width: '100%', justifyContent: 'center', marginTop: '4px' }}
                >
                  Duplicar sesión
                </button>
                <button
                  onClick={shareSession}
                  style={{ ...btnStyle, width: '100%', justifyContent: 'center', marginTop: '4px' }}
                >
                  Compartir conversación
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Toggle modo agente */}
        <button
          onClick={() => setAgentMode((v) => !v)}
          style={{
            ...btnStyle,
            borderRadius: '6px',
            color: agentMode ? '#34D399' : '#9CA3AF',
            borderColor: agentMode ? '#34D399' : '#374151',
          }}
          title={
            agentMode
              ? 'Modo agente ON: !cmd ejecuta shell, resto habla con el agente'
              : 'Modo consulta (daemon local)'
          }
        >
          ⚡ Agente{agentMode ? ' ✓' : ''}
        </button>

        <div style={{ flex: 1 }} />

        {/* Campanita */}
        <div style={{ position: 'relative' }}>
          <button
            onClick={openBell}
            style={{ ...btnStyle, borderRadius: '6px', position: 'relative' }}
            title="Notificaciones"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            {unreadCount > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: '-6px',
                  right: '-6px',
                  background: '#EF4444',
                  color: '#fff',
                  borderRadius: '10px',
                  fontSize: '10px',
                  padding: '1px 5px',
                  fontWeight: 'bold',
                }}
              >
                {unreadCount}
              </span>
            )}
          </button>

          {bellOpen && (
            <div
              style={{
                position: 'absolute',
                top: '110%',
                right: 0,
                zIndex: 50,
                width: '380px',
                maxWidth: '90vw',
                background: '#111827',
                border: '1px solid #374151',
                borderRadius: '8px',
                boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
              }}
            >
              <div
                style={{
                  padding: '10px 12px',
                  borderBottom: '1px solid #374151',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span style={{ fontSize: '13px', fontWeight: 600 }}>Notificaciones</span>
                <span
                  style={{ fontSize: '11px', color: hubOnline === false ? '#EF4444' : '#6B7280' }}
                >
                  {hubOnline === false ? 'hub offline' : 'chat-hub'}
                </span>
              </div>
              <div style={{ maxHeight: '320px', overflowY: 'auto' }}>
                {notifications.length === 0 && (
                  <div style={{ padding: '16px', color: '#6B7280', fontSize: '13px' }}>
                    {hubOnline === false
                      ? 'No se pudo conectar al chat-hub (/api/v1/chat-hub).'
                      : 'Todo tranquilo — sin notificaciones.'}
                  </div>
                )}
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    style={{
                      padding: '10px 12px',
                      borderBottom: '1px solid #1F2937',
                      borderLeft: `3px solid ${SEV_COLOR[n.severity] || '#6B7280'}`,
                    }}
                  >
                    <div style={{ fontSize: '13px', fontWeight: 600, color: '#E5E7EB' }}>
                      {n.title}
                    </div>
                    <div style={{ fontSize: '12px', color: '#9CA3AF', marginTop: '2px' }}>
                      {n.detail}
                    </div>
                    {n.route && (
                      <Link
                        href={n.route}
                        style={{
                          fontSize: '11px',
                          color: '#60A5FA',
                          marginTop: '4px',
                          display: 'inline-block',
                        }}
                      >
                        Abrir →
                      </Link>
                    )}
                  </div>
                ))}
              </div>
              {suggestions.length > 0 && (
                <div style={{ padding: '10px 12px', borderTop: '1px solid #374151' }}>
                  <div style={{ fontSize: '11px', color: '#6B7280', marginBottom: '6px' }}>
                    Pensamientos
                  </div>
                  {suggestions.slice(0, 4).map((s) => (
                    <button
                      key={s.id}
                      onClick={() => {
                        setBellOpen(false);
                        if (s.prompt) submitQuery(s.prompt);
                        else if (s.route) window.location.href = s.route;
                      }}
                      style={{
                        display: 'block',
                        width: '100%',
                        textAlign: 'left',
                        padding: '6px 8px',
                        marginBottom: '4px',
                        background: '#1F2937',
                        border: '1px solid #374151',
                        borderRadius: '6px',
                        color: '#D1D5DB',
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      💡 {s.text}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Main */}
      <main ref={mainRef} style={{ flex: 1, overflowY: 'auto', padding: '16px' }}>
        {messages.length === 0 && (
          <div style={{ color: '#6B7280', textAlign: 'center', marginTop: '50px' }}>
            <div style={{ fontSize: '15px', marginBottom: '8px' }}>Escribe algo para empezar…</div>
            <div style={{ fontSize: '12px' }}>
              {agentMode
                ? 'Modo agente: escribí normal para hablar con el agente, o !comando para ejecutar shell.'
                : 'Modo consulta: responde el daemon local (:8097). Activá ⚡ Agente para controlar el stack.'}
            </div>
            {suggestions.length > 0 && (
              <div
                style={{
                  marginTop: '24px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  alignItems: 'center',
                }}
              >
                {suggestions.slice(0, 3).map((s) => (
                  <button
                    key={s.id}
                    onClick={() =>
                      s.prompt ? submitQuery(s.prompt) : s.route && (window.location.href = s.route)
                    }
                    style={{
                      ...btnStyle,
                      borderRadius: '16px',
                      padding: '6px 14px',
                      color: '#D1D5DB',
                      maxWidth: '420px',
                    }}
                  >
                    💡 {s.text}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {messages.map((msg, idx) => (
          <div
            key={msg.id}
            style={{
              display: 'flex',
              justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start',
              marginBottom: '16px',
            }}
          >
            <div
              style={{
                maxWidth: '80%',
                padding: '12px',
                borderRadius: '8px',
                backgroundColor:
                  msg.role === 'user' ? '#2563EB' : msg.error ? '#7F1D1D' : '#1F2937',
                color: msg.role === 'user' ? '#FFFFFF' : msg.error ? '#FCA5A5' : '#F3F4F6',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '8px',
                }}
              >
                {msg.role === 'assistant' && msg.source && (
                  <div style={{ fontSize: '12px', color: '#9CA3AF' }}>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: '4px',
                        backgroundColor: '#374151',
                        color: '#D1D5DB',
                      }}
                    >
                      {msg.source}
                    </span>
                    {msg.latencyMs !== undefined && (
                      <span style={{ marginLeft: '8px' }}>{msg.latencyMs}ms</span>
                    )}
                    {msg.cached && (
                      <span
                        style={{
                          marginLeft: '8px',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          backgroundColor: '#14532D',
                          color: '#86EFAC',
                        }}
                      >
                        cached
                      </span>
                    )}
                  </div>
                )}
                <div
                  style={{ fontSize: '11px', color: msg.role === 'user' ? '#E5E7EB' : '#6B7280' }}
                >
                  {msg.timestamp}
                </div>
              </div>

              <div style={{ marginBottom: '8px', whiteSpace: 'pre-wrap' }}>
                {msg.role === 'assistant' ? renderContent(msg.content) : msg.content}
              </div>

              {msg.role === 'assistant' && (
                <div
                  style={{
                    display: 'flex',
                    gap: '6px',
                    alignItems: 'center',
                    marginTop: '10px',
                    flexWrap: 'wrap',
                  }}
                >
                  <button
                    onClick={() => copyToClipboard(msg.content)}
                    style={btnStyle}
                    title="Copiar"
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                    </svg>
                    Copiar
                  </button>
                  <button
                    onClick={() => toggleLike(idx, true)}
                    style={{
                      ...btnStyle,
                      color: msg.like === true ? '#10B981' : '#6B7280',
                      borderColor: msg.like === true ? '#10B981' : '#374151',
                    }}
                    title="Me gusta"
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-1.3h-7z"></path>
                    </svg>
                  </button>
                  <button
                    onClick={() => toggleLike(idx, false)}
                    style={{
                      ...btnStyle,
                      color: msg.like === false ? '#EF4444' : '#6B7280',
                      borderColor: msg.like === false ? '#EF4444' : '#374151',
                    }}
                    title="No me gusta"
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 1.3h7z"></path>
                    </svg>
                  </button>
                  {msg.source && (
                    <button
                      onClick={() => setExpandedIdx(expandedIdx === idx ? null : idx)}
                      style={btnStyle}
                      title="Ver desglose"
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <circle cx="12" cy="12" r="10"></circle>
                        <polyline points="12 6 12 12 16 14"></polyline>
                      </svg>
                      {expandedIdx === idx ? 'Ocultar' : 'Desglose'}
                    </button>
                  )}
                  {msg.like !== null && msg.like !== undefined && (
                    <span style={{ fontSize: '11px', color: '#6B7280' }}>
                      {msg.like ? '👍 guardado' : '👎 guardado'}
                    </span>
                  )}
                </div>
              )}

              {expandedIdx === idx && msg.role === 'assistant' && (
                <div
                  style={{
                    marginTop: '12px',
                    padding: '12px',
                    background: '#111827',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#9CA3AF',
                  }}
                >
                  <div style={{ marginBottom: '8px', fontWeight: 'bold', color: '#E5E7EB' }}>
                    Pensamientos
                  </div>
                  <div style={{ marginBottom: '4px' }}>• Fuente: {msg.source || 'desconocida'}</div>
                  {msg.latencyMs !== undefined && (
                    <div style={{ marginBottom: '4px' }}>• Latencia: {msg.latencyMs}ms</div>
                  )}
                  {msg.cached !== undefined && (
                    <div style={{ marginBottom: '4px' }}>
                      • Caché: {msg.cached ? 'sí (sigilo)' : 'no'}
                    </div>
                  )}
                  <div style={{ marginBottom: '4px' }}>• Sesión: {session?.title}</div>
                  <div>• Estado: completado</div>
                </div>
              )}
            </div>
          </div>
        ))}
        {isLoading && <div style={{ color: '#9CA3AF' }}>Pensando...</div>}
      </main>

      {/* Footer */}
      <footer style={{ padding: '16px', borderTop: '1px solid #374151', paddingBottom: '64px' }}>
        {agentMode && (
          <div style={{ fontSize: '11px', color: '#6B7280', marginBottom: '8px' }}>
            ⚡ Modo agente — <code>!comando</code> ejecuta shell en el workspace · resto → agente
            Rust
            {agentAuthed === false && ' · ⚠ sin sesión admin'}
          </div>
        )}
        <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            type="button"
            onClick={isRecording ? stopRecording : startRecording}
            style={{
              background: isRecording ? '#EF4444' : 'transparent',
              border: '1px solid #374151',
              borderRadius: '8px',
              padding: '8px 12px',
              color: isRecording ? '#FFFFFF' : '#9CA3AF',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
            title={isRecording ? 'Detener grabación' : 'Grabar voz'}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
              <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
              <line x1="12" y1="19" x2="12" y2="23"></line>
              <line x1="8" y1="23" x2="16" y2="23"></line>
            </svg>
          </button>
          <input
            type="text"
            id="chat-input"
            name="chat-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isRecording
                ? 'Escuchando...'
                : agentMode
                  ? '!cmd para shell · o hablale al agente...'
                  : 'Escribe tu consulta...'
            }
            style={{
              flex: 1,
              padding: '8px',
              background: '#1F2937',
              border: '1px solid #374151',
              borderRadius: '8px',
              color: 'white',
            }}
            disabled={isLoading}
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            style={{
              padding: '8px 16px',
              background: agentMode ? '#059669' : '#2563EB',
              color: 'white',
              borderRadius: '8px',
              border: 'none',
              cursor: isLoading || !input.trim() ? 'not-allowed' : 'pointer',
            }}
          >
            Enviar
          </button>
        </form>
      </footer>
    </div>
  );
}
