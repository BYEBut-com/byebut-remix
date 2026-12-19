/**
 * ByeBut Backend - Device Telemetry Service
 * Wearable Bridge Fase A - docs/WEARABLE_BRIDGE_SPEC.md
 * Persistencia de series temporales de sensores.
 *
 * Usa la tabla `device_telemetry_samples` (migration 20261219000003):
 *   device_id -> devices_unified.device_id (TEXT), user_id, metric_type,
 *   metric_value NUMERIC, unit, metadata JSONB, recorded_at TIMESTAMPTZ.
 * OJO: `device_telemetry` es OTRA tabla (snapshot de salud: cpu/memory/
 * network) — no confundir. El contrato público del API usa ts/metric/
 * value/unit — el service mapea a las columnas reales.
 */

import { supabaseAdmin } from './supabaseClient.js';
import type { TelemetrySample } from '../schemas/telemetry.js';

export interface TelemetryQueryFilters {
  metric?: string;
  from?: string;
  to?: string;
  limit?: number;
}

/**
 * Ingesta un batch de samples para un device ya autenticado.
 * El caller (route) ya verificó que el device JWT matchea device_id
 * y que el device pertenece a user_id.
 */
export async function ingestTelemetryBatch(
  deviceId: string,
  ownerId: string,
  samples: TelemetrySample[]
): Promise<{ ingested: number }> {
  const rows = samples.map((s) => ({
    device_id: deviceId,
    user_id: ownerId,
    metric_type: s.metric,
    metric_value: s.value,
    unit: s.unit ?? null,
    recorded_at: typeof s.ts === 'number' ? new Date(s.ts).toISOString() : s.ts,
    metadata: { ...(s.metadata ?? {}), ...(s.unit ? { unit: s.unit } : {}) },
  }));

  const { error } = await supabaseAdmin.from('device_telemetry_samples').insert(rows);
  if (error) {
    throw new Error(`device_telemetry_samples insert failed: ${error.message}`);
  }
  return { ingested: rows.length };
}

/**
 * Query de telemetria con ownership check: solo devuelve datos si
 * el device existe y pertenece al owner. Devuelve null si no.
 */
export async function queryTelemetry(
  deviceId: string,
  ownerId: string,
  filters: TelemetryQueryFilters
): Promise<Record<string, unknown>[] | null> {
  const { data: device, error: deviceError } = await supabaseAdmin
    .from('devices_unified')
    .select('id')
    .eq('device_id', deviceId)
    .eq('owner_id', ownerId)
    .maybeSingle();

  if (deviceError || !device) return null;

  let query = supabaseAdmin
    .from('device_telemetry_samples')
    .select('id, device_id, metric_type, metric_value, unit, metadata, recorded_at')
    .eq('device_id', deviceId)
    .order('recorded_at', { ascending: false })
    .limit(filters.limit ?? 500);

  if (filters.metric) query = query.eq('metric_type', filters.metric);
  if (filters.from) query = query.gte('recorded_at', filters.from);
  if (filters.to) query = query.lte('recorded_at', filters.to);

  const { data, error } = await query;
  if (error) {
    throw new Error(`device_telemetry_samples query failed: ${error.message}`);
  }

  // Normaliza al contrato público (ts/metric/value/unit).
  return (data ?? []).map((row: Record<string, unknown>) => ({
    id: row.id,
    device_id: row.device_id,
    ts: row.recorded_at,
    metric: row.metric_type,
    value: row.metric_value,
    unit: row.unit ?? (row.metadata as Record<string, unknown> | null)?.unit ?? null,
    metadata: row.metadata,
    created_at: row.recorded_at,
  }));
}
