/**
 * Sync opcional de eventos de learning del IDE → battery canónica.
 *
 * Los 5 learning hooks (useFeedbackLoop, useMetaLearningEngine,
 * useUserStyleLearning, usePatternDetection, useCodeAnalysisAgent)
 * persisten su estado en localStorage — eso NO cruza dispositivos ni
 * alimenta la battery de entrenamiento. Este helper hace un POST
 * best-effort a `POST /api/v1/system/battery/record` (Express →
 * rust-prediction-sidecar :8087 `/api/v1/battery/record`), que appendea
 * a `.agents/training/self_generated/ide_learning.jsonl`.
 *
 * Reglas:
 * - NUNCA bloquea ni rompe el hook: cualquier error devuelve `false`.
 * - Requiere sesión autenticada (el endpoint es admin-only en Express;
 *   si el usuario no es admin recibe 403 y el sync se saltea en silencio).
 * - Usar `dedupKey` estable para eventos repetitivos (p.ej. análisis de
 *   código por archivo) — BatteryRecorder deduplica por clave.
 */

import { authenticatedFetch, hasAuthSession } from '@/lib/api';

export interface LearningBatteryEvent {
  /** Hook que origina el evento (p.ej. 'useFeedbackLoop'). */
  hook: string;
  /** Tipo de evento (p.ej. 'feedback_recorded', 'style_profile'). */
  event: string;
  /** Descripción humana del evento → `query` del battery entry. */
  query?: string;
  /** Payload del evento → `output` del battery entry (JSON). */
  output: Record<string, unknown>;
  /** Confianza [0,1] (default 0.6). */
  confidence?: number;
  /** Clave de dedup estable — evita floods de eventos idénticos. */
  dedupKey?: string;
  /** Metadata extra (se guarda verbatim en el jsonl). */
  metadata?: Record<string, unknown>;
}

const BATTERY_SYNC_TIMEOUT_MS = 4000;

export async function syncLearningEventToBattery(event: LearningBatteryEvent): Promise<boolean> {
  try {
    if (!(await hasAuthSession())) return false;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), BATTERY_SYNC_TIMEOUT_MS);

    try {
      const response = await authenticatedFetch('/api/v1/system/battery/record', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: event.query ?? `ide_learning:${event.hook}:${event.event}`,
          output: { hook: event.hook, event: event.event, ...event.output },
          domain: 'ide:learning',
          confidence: event.confidence ?? 0.6,
          source: `ide:${event.hook}`,
          file: 'ide_learning.jsonl',
          dedup_key: event.dedupKey,
          metadata: event.metadata,
        }),
        signal: controller.signal,
      });
      return response.ok;
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    // Battery sync es best-effort — nunca propagar errores al hook.
    return false;
  }
}
