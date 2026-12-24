'use client';

import { useState, useRef, useEffect } from 'react';

const API_URL = 'http://127.0.0.1:8097/query';

export default function ChatHybridPage() {
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const recognitionRef = useRef<any>(null);

  // El manifest file-based (app/manifest.ts) pisa metadata.manifest en todo el
  // sitio, así que el link se swapea client-side sólo en esta página para que
  // "Instalar app" use /manifest-chat.json (nombre e íconos propios del chat).
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const prev = link?.getAttribute('href');
    link?.setAttribute('href', '/manifest-chat.json');
    return () => {
      if (link && prev) link.setAttribute('href', prev);
    };
  }, []);

  const handleSubmit = async (e: any) => {
    e.preventDefault();
    const query = input.trim();
    if (!query || isLoading) return;

    const timestamp = new Date().toLocaleTimeString('es-UY', {
      hour: '2-digit',
      minute: '2-digit',
    });
    setMessages([...messages, { role: 'user', content: query, timestamp }]);
    setInput('');
    setIsLoading(true);

    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: query }),
      });

      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.response,
          source: data.source,
          latencyMs: data.latency_ms,
          cached: data.cached,
          timestamp: new Date().toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: 'Error: ' + error,
          error: true,
          timestamp: new Date().toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  const toggleLike = (idx: number, like: boolean) => {
    const updated = [...messages];
    updated[idx] = {
      ...updated[idx],
      like: like
        ? updated[idx].like === like
          ? null
          : like
        : updated[idx].like === true
          ? null
          : false,
    };
    setMessages(updated);
  };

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
      const transcript = event.results[0][0].transcript;
      setInput(transcript);
    };

    recognition.onerror = (event: any) => {
      console.error('[SpeechRecognition] Error:', event.error);
      setIsRecording(false);
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    recognition.start();
    recognitionRef.current = recognition;
    setIsRecording(true);
  };

  const stopRecording = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    setIsRecording(false);
  };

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
      <header style={{ padding: '16px', borderBottom: '1px solid #374151' }}>
        <h1 style={{ color: 'white', margin: 0 }}>Chat Hybrid</h1>
      </header>

      <main style={{ flex: 1, overflowY: 'auto', padding: '16px' }}>
        {messages.length === 0 && (
          <div style={{ color: '#6B7280', textAlign: 'center', marginTop: '50px' }}>
            Escribe algo para empezar...
          </div>
        )}
        {messages.map((msg, idx) => (
          <div
            key={idx}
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

              <div style={{ marginBottom: '8px', whiteSpace: 'pre-wrap' }}>{msg.content}</div>

              {msg.role === 'assistant' && (
                <div
                  style={{ display: 'flex', gap: '6px', alignItems: 'center', marginTop: '10px' }}
                >
                  <button
                    onClick={() => copyToClipboard(msg.content)}
                    style={{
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
                    }}
                    title="Copiar"
                    onMouseEnter={(e) => (e.currentTarget.style.borderColor = '#6B7280')}
                    onMouseLeave={(e) => (e.currentTarget.style.borderColor = '#374151')}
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
                      background: 'transparent',
                      border: '1px solid #374151',
                      borderRadius: '4px',
                      padding: '4px 8px',
                      color: msg.like === true ? '#10B981' : '#6B7280',
                      cursor: 'pointer',
                      fontSize: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                    title="Me gusta"
                    onMouseEnter={(e) => (e.currentTarget.style.borderColor = '#6B7280')}
                    onMouseLeave={(e) => (e.currentTarget.style.borderColor = '#374151')}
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
                      background: 'transparent',
                      border: '1px solid #374151',
                      borderRadius: '4px',
                      padding: '4px 8px',
                      color: msg.like === false ? '#EF4444' : '#6B7280',
                      cursor: 'pointer',
                      fontSize: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                    title="No me gusta"
                    onMouseEnter={(e) => (e.currentTarget.style.borderColor = '#6B7280')}
                    onMouseLeave={(e) => (e.currentTarget.style.borderColor = '#374151')}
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
                      style={{
                        background: 'transparent',
                        border: '1px solid #374151',
                        borderRadius: '4px',
                        padding: '4px 8px',
                        color: '#6B7280',
                        cursor: 'pointer',
                        fontSize: '12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                      title="Ver desglose"
                      onMouseEnter={(e) => (e.currentTarget.style.borderColor = '#6B7280')}
                      onMouseLeave={(e) => (e.currentTarget.style.borderColor = '#374151')}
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
                  <div style={{ marginBottom: '4px' }}>• Ejecutó query en {msg.source}</div>
                  <div style={{ marginBottom: '4px' }}>• Latencia: {msg.latencyMs}ms</div>
                  {msg.cached && (
                    <div style={{ marginBottom: '4px' }}>• Respuesta desde caché (sigilo)</div>
                  )}
                  <div style={{ marginBottom: '4px' }}>• Timestamp: {msg.timestamp}</div>
                  <div>• Estado: completado</div>
                </div>
              )}
            </div>
          </div>
        ))}
        {isLoading && <div style={{ color: '#9CA3AF' }}>Pensando...</div>}
      </main>

      <footer style={{ padding: '16px', borderTop: '1px solid #374151', paddingBottom: '64px' }}>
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
            placeholder={isRecording ? 'Escuchando...' : 'Escribe tu consulta...'}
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
              background: '#2563EB',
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
