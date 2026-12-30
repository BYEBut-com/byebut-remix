/**
 * Hook para telemetría de Studio 3D
 *
 * Maneja:
 * - Recolección de eventos
 * - Batch send cada 60s o al cerrar sesión
 * - Storage local para offline
 * - Opt-in consent
 */

import { useEffect, useRef, useState } from 'react';

export interface TelemetryEvent {
  session_id: string;
  event_type:
    | 'studio_3d_session_start'
    | 'studio_3d_prompt_submitted'
    | 'studio_3d_model_generated'
    | 'studio_3d_export'
    | 'studio_3d_tool_used'
    | 'studio_3d_command_executed'
    | 'studio_3d_error';
  user_id?: string | null;
  timestamp: string;
  metadata?: {
    browser?: string;
    user_agent?: string;
    screen_resolution?: string;
    viewport_width?: number;
    viewport_height?: number;
    duration_ms?: number;
    success?: boolean;
    format?: string;
    file_size_kb?: number;
    tool_name?: string;
    command?: string;
    error_type?: string;
    error_message?: string;
  };
}

const TELEMETRY_ENDPOINT = '/api/v1/telemetry/studio-3d';
const LOCAL_QUEUE_KEY = 'studio3d_telemetry_queue';
const CONSENT_KEY = 'studio3d_telemetry_consent';
const BATCH_INTERVAL_MS = 60000; // 60 segundos
const MAX_LOCAL_QUEUE = 500; // máximo eventos en queue local

/**
 * Hook principal de telemetría
 */
export function useStudio3DTelemetry(userId?: string | null) {
  const [sessionId] = useState(() => crypto.getRandomUUID());
  const [hasConsent, setHasConsent] = useState(false);
  const queueRef = useRef<TelemetryEvent[]>([]);
  const batchTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Verificar consentimiento al iniciar
  useEffect(() => {
    const consent = localStorage.getItem(CONSENT_KEY);
    setHasConsent(consent === 'true');
  }, []);

  // Cargar queue local al iniciar
  useEffect(() => {
    const stored = localStorage.getItem(LOCAL_QUEUE_KEY);
    if (stored) {
      try {
        queueRef.current = JSON.parse(stored);
      } catch (e) {
        console.error('Failed to load telemetry queue:', e);
      }
    }
  }, []);

  /**
   * Pedir consentimiento
   */
  const requestConsent = (accepted: boolean) => {
    localStorage.setItem(CONSENT_KEY, accepted ? 'true' : 'false');
    setHasConsent(accepted);
  };

  /**
   * Grabar evento
   */
  const recordEvent = (event: Omit<TelemetryEvent, 'session_id' | 'timestamp'>) => {
    if (!hasConsent) return;

    const fullEvent: TelemetryEvent = {
      ...event,
      session_id: sessionId,
      user_id: userId || null,
      timestamp: new Date().toISOString(),
      metadata: {
        ...event.metadata,
        browser: getBrowserName(),
        user_agent: navigator.userAgent,
        screen_resolution: `${screen.width}x${screen.height}`,
        viewport_width: window.innerWidth,
        viewport_height: window.innerHeight,
      },
    };

    queueRef.current.push(fullEvent);

    // Guardar en localStorage si alcanzamos límite
    if (queueRef.current.length >= MAX_LOCAL_QUEUE) {
      flushBatch();
    }

    // Si la queue había vacío, iniciar timer de batch
    if (queueRef.current.length === 1) {
      scheduleBatchSend();
    }
  };

  /**
   * Programar envío en batch
   */
  const scheduleBatchSend = () => {
    if (batchTimerRef.current) clearTimeout(batchTimerRef.current);
    batchTimerRef.current = setTimeout(() => {
      flushBatch();
    }, BATCH_INTERVAL_MS);
  };

  /**
   * Enviar batch al servidor
   */
  const flushBatch = async () => {
    if (queueRef.current.length === 0) return;

    const events = [...queueRef.current];
    queueRef.current = []; // Limpiar queue

    try {
      const response = await fetch(TELEMETRY_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(events),
      });

      if (response.ok) {
        // Limpiar localStorage si envío fue exitoso
        localStorage.removeItem(LOCAL_QUEUE_KEY);
      } else {
        // Re-agregar a queue si falló
        queueRef.current.unshift(...events);
        saveQueueToStorage();
      }
    } catch (error) {
      console.error('Telemetry flush failed:', error);
      // Re-agregar a queue en caso de error de red
      queueRef.current.unshift(...events);
      saveQueueToStorage();
    }
  };

  /**
   * Guardar queue en localStorage
   */
  const saveQueueToStorage = () => {
    try {
      localStorage.setItem(LOCAL_QUEUE_KEY, JSON.stringify(queueRef.current));
    } catch (e) {
      console.error('Failed to save telemetry queue:', e);
    }
  };

  // Al descargar la página, enviar eventos pendientes
  useEffect(() => {
    const handleUnload = () => {
      if (queueRef.current.length > 0) {
        // Usar sendBeacon para garantizar envío antes de cerrar
        const blob = new Blob([JSON.stringify(queueRef.current)], { type: 'application/json' });
        navigator.sendBeacon(TELEMETRY_ENDPOINT, blob);
        localStorage.removeItem(LOCAL_QUEUE_KEY);
      }
    };

    window.addEventListener('beforeunload', handleUnload);
    return () => {
      window.removeEventListener('beforeunload', handleUnload);
      if (batchTimerRef.current) clearTimeout(batchTimerRef.current);
    };
  }, []);

  return {
    sessionId,
    hasConsent,
    requestConsent,
    recordEvent,
  };
}

/**
 * Helpers
 */
function getBrowserName(): string {
  const ua = navigator.userAgent;
  if (ua.includes('Chrome')) return 'Chrome';
  if (ua.includes('Safari')) return 'Safari';
  if (ua.includes('Firefox')) return 'Firefox';
  if (ua.includes('Edge')) return 'Edge';
  return 'Other';
}
