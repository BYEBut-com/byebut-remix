/**
 * useAgentTasks - Hook para delegación async de agentes con progreso en tiempo real
 *
 * Flujo: POST /api/v1/autonomous-rust/tasks (o /engine/:engine/tasks) → 202 + task_id
 * → observa GET .../tasks/:taskId/stream (SSE) con fallback a polling cada 3s.
 *
 * Integración: rust-autonomous-sidecar (:8084) vía proxy Express.
 * Los agentes LLM tardan minutos en CPU — nunca usar /execute síncrono desde UI.
 */

'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { authenticatedFetch } from '@/lib/api';

export type AgentTaskStatus = 'running' | 'completed' | 'failed';

export interface AgentTaskRecord {
  task_id: string;
  status: AgentTaskStatus;
  agent_name?: string | null;
  response?: {
    success: boolean;
    result?: unknown;
    error?: string | null;
    execution_time_ms?: number;
    error_code?: string | null;
  } | null;
  created_at: string;
  completed_at?: string | null;
}

export interface AgentTaskSubmitPayload {
  agent_name?: string;
  task_type?: string;
  task?: string;
  task_id?: string;
  parameters?: Record<string, unknown>;
  context?: Record<string, unknown>;
}

export type EngineName = 'diana' | 'spark' | 'omni-test' | 'nexus' | 'chronos' | 'guardian';

const POLL_INTERVAL_MS = 3000;

export function useAgentTasks() {
  const [task, setTask] = useState<AgentTaskRecord | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopWatching = useCallback(() => {
    eventSourceRef.current?.close();
    eventSourceRef.current = null;
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  // Cleanup al desmontar el componente.
  useEffect(() => stopWatching, [stopWatching]);

  const applyRecord = useCallback(
    (rec: AgentTaskRecord) => {
      setTask(rec);
      if (rec.status !== 'running') stopWatching();
    },
    [stopWatching]
  );

  const startPolling = useCallback(
    (taskId: string) => {
      pollRef.current = setInterval(async () => {
        try {
          const res = await authenticatedFetch(
            `/api/v1/autonomous-rust/tasks/${encodeURIComponent(taskId)}`
          );
          if (!res.ok) return;
          const rec: AgentTaskRecord = await res.json();
          applyRecord(rec);
        } catch {
          // Transitorio: seguir polleando.
        }
      }, POLL_INTERVAL_MS);
    },
    [applyRecord]
  );

  const watchTask = useCallback(
    (taskId: string) => {
      stopWatching();
      try {
        const es = new EventSource(
          `/api/v1/autonomous-rust/tasks/${encodeURIComponent(taskId)}/stream`,
          { withCredentials: true }
        );
        eventSourceRef.current = es;
        es.addEventListener('task', (e) => {
          try {
            applyRecord(JSON.parse((e as MessageEvent<string>).data));
          } catch {
            // payload malformado: ignorar
          }
        });
        es.onerror = () => {
          // SSE no disponible (auth/proxy/red) → fallback a polling.
          es.close();
          if (eventSourceRef.current === es) eventSourceRef.current = null;
          startPolling(taskId);
        };
      } catch {
        startPolling(taskId);
      }
    },
    [applyRecord, startPolling, stopWatching]
  );

  const submitTask = useCallback(
    async (payload: AgentTaskSubmitPayload): Promise<string | null> => {
      setIsSubmitting(true);
      setError(null);
      setTask(null);
      stopWatching();
      try {
        const res = await authenticatedFetch('/api/v1/autonomous-rust/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.status !== 202) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data?.error || `HTTP ${res.status}`);
        }
        const { task_id } = await res.json();
        setTask({
          task_id,
          status: 'running',
          created_at: new Date().toISOString(),
        });
        watchTask(task_id);
        return task_id as string;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to submit task';
        setError(msg);
        console.error('[AgentTasks] submit error:', err);
        return null;
      } finally {
        setIsSubmitting(false);
      }
    },
    [stopWatching, watchTask]
  );

  const submitEngineTask = useCallback(
    async (
      engine: EngineName,
      payload: AgentTaskSubmitPayload = {}
    ): Promise<string | null> => {
      setIsSubmitting(true);
      setError(null);
      setTask(null);
      stopWatching();
      try {
        const res = await authenticatedFetch(
          `/api/v1/autonomous-rust/engine/${encodeURIComponent(engine)}/tasks`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }
        );
        if (res.status !== 202) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data?.error || `HTTP ${res.status}`);
        }
        const { task_id } = await res.json();
        setTask({
          task_id,
          status: 'running',
          agent_name: payload.agent_name ?? null,
          created_at: new Date().toISOString(),
        });
        watchTask(task_id);
        return task_id as string;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to submit engine task';
        setError(msg);
        console.error('[AgentTasks] engine submit error:', err);
        return null;
      } finally {
        setIsSubmitting(false);
      }
    },
    [stopWatching, watchTask]
  );

  const reset = useCallback(() => {
    stopWatching();
    setTask(null);
    setError(null);
  }, [stopWatching]);

  return {
    task,
    isSubmitting,
    error,
    isRunning: task?.status === 'running',
    result: task?.response?.result ?? null,
    taskError: task?.response?.error ?? null,
    submitTask,
    submitEngineTask,
    reset,
  };
}
