/**
 * Dashboard Stats Route
 *
 * GET /api/v1/dashboard/stats
 *
 * Returns aggregate stats for the authenticated user's dashboard overview:
 * - Total and online device counts (from devices_unified)
 * - Placeholder values for screen time, carbon, and eco points
 *   (real aggregation for these comes in task 2.18-2.20)
 *
 * Auth: requireAuth middleware (Supabase JWT)
 * DB:   pg pool direct (devices_unified — canonical table)
 * Error policy: never 500 for missing optional data — return 0 defaults
 */

import { Router, type Request, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { pool } from '../services/dbPool.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { logger } from '../services/logger.js';

const router = Router();

/**
 * GET /stats
 * Returns dashboard aggregate stats for the authenticated user.
 */
router.get(
  '/stats',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as AuthenticatedRequest).user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'UNAUTHORIZED', message: 'User not found in token' });
    }

    // Device counts — devices_unified is the canonical table; RLS enforced at DB level
    let totalDevices = 0;
    let onlineDevices = 0;

    try {
      const result = await pool.query<{ total_devices: string; online_devices: string }>(
        `SELECT
           COUNT(*) AS total_devices,
           COUNT(CASE WHEN last_heartbeat > NOW() - INTERVAL '5 minutes' THEN 1 END) AS online_devices
         FROM devices_unified
         WHERE owner_id = $1`,
        [userId]
      );

      totalDevices = parseInt(result.rows[0]?.total_devices ?? '0', 10);
      onlineDevices = parseInt(result.rows[0]?.online_devices ?? '0', 10);
    } catch (err) {
      // Non-fatal: devices_unified may not yet have the last_seen column in all envs.
      // Fall back to 0 — graceful degradation.
      logger.warn('[DashboardStats] Failed to query devices_unified', {
        user_id: userId,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    // Screen time real: screen_time_logs (user_id, date, minutes) — hoy y
    // promedio de los últimos 7 días. Sin filas → 0 real (no hay telemetría).
    let todayMinutes = 0;
    let weeklyAverageMinutes = 0;
    try {
      const today = new Date().toISOString().slice(0, 10);
      const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
      const { data: stRows, error: stError } = await supabaseAdmin
        .from('screen_time_logs')
        .select('date, minutes')
        .eq('user_id', userId)
        .gte('date', weekAgo)
        .lte('date', today);
      if (stError) throw stError;
      const rows = stRows || [];
      todayMinutes = rows
        .filter((r: any) => r.date === today)
        .reduce((acc: number, r: any) => acc + (r.minutes || 0), 0);
      const daysWithData = new Set(rows.map((r: any) => r.date)).size;
      const totalMinutes = rows.reduce((acc: number, r: any) => acc + (r.minutes || 0), 0);
      weeklyAverageMinutes = daysWithData > 0 ? Math.round(totalMinutes / daysWithData) : 0;
    } catch (err) {
      logger.warn('[DashboardStats] screen_time_logs query failed', {
        user_id: userId,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    // Carbon real: carbon_logs.co2_grams del usuario — últimos 7 y 30 días.
    let weekKg = 0;
    let monthKg = 0;
    try {
      const monthAgo = new Date(Date.now() - 30 * 864e5).toISOString();
      const weekAgoTs = new Date(Date.now() - 7 * 864e5).toISOString();
      const { data: clRows, error: clError } = await supabaseAdmin
        .from('carbon_logs')
        .select('co2_grams, created_at')
        .eq('user_id', userId)
        .gte('created_at', monthAgo);
      if (clError) throw clError;
      const rows = clRows || [];
      monthKg = rows.reduce((acc: number, r: any) => acc + (r.co2_grams || 0) / 1000, 0);
      weekKg = rows
        .filter((r: any) => r.created_at >= weekAgoTs)
        .reduce((acc: number, r: any) => acc + (r.co2_grams || 0) / 1000, 0);
    } catch (err) {
      logger.warn('[DashboardStats] carbon_logs query failed', {
        user_id: userId,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    // Eco points real: balance_after más reciente del usuario vía sus
    // family_members (member_id en eco_points_transactions).
    let ecoBalance: number | null = null;
    try {
      const { data: members } = await supabaseAdmin
        .from('family_members')
        .select('id')
        .eq('user_id', userId);
      const memberIds = (members || []).map((m: any) => m.id).filter(Boolean);
      if (memberIds.length > 0) {
        const { data: tx } = await supabaseAdmin
          .from('eco_points_transactions')
          .select('balance_after')
          .in('member_id', memberIds)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        ecoBalance = tx?.balance_after ?? 0;
      } else {
        ecoBalance = 0;
      }
    } catch (err) {
      logger.warn('[DashboardStats] eco_points query failed', {
        user_id: userId,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    return res.json({
      devices: {
        total: totalDevices,
        online: onlineDevices,
      },
      screenTime: {
        todayMinutes,
        weeklyAverageMinutes,
      },
      carbon: {
        weekKg: Math.round(weekKg * 1000) / 1000,
        monthKg: Math.round(monthKg * 1000) / 1000,
      },
      ecoPoints: {
        balance: ecoBalance,
        rank: null,
      },
    });
  })
);

/**
 * GET /activity
 * Feed de actividad reciente del usuario para el dashboard principal.
 *
 * Agrega fuentes reales ya instrumentadas:
 * - carbon_logs: eventos de ahorro de CO₂ reportados por device-agents
 *   (metadata.activity_type + co2_grams + created_at)
 * - devices_unified: heartbeats recientes de dispositivos propios
 *
 * Devuelve { activity: ActivityItem[] } ordenado desc por fecha, máx 12.
 * Sin datos → array vacío (el frontend muestra empty state honesto).
 */
router.get(
  '/activity',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as AuthenticatedRequest).user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'UNAUTHORIZED', message: 'User not found in token' });
    }

    interface ActivityItem {
      id: string;
      type: 'carbon' | 'device';
      title: string;
      detail: string | null;
      at: string;
    }

    const items: ActivityItem[] = [];

    // Eventos de carbono recientes (device-agents → carbon_logs)
    try {
      const { data: logs, error } = await supabaseAdmin
        .from('carbon_logs')
        .select('id, co2_grams, created_at, metadata')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(10);
      if (error) throw error;
      for (const log of logs || []) {
        const meta = (log.metadata ?? {}) as Record<string, unknown>;
        const activityType = typeof meta.activity_type === 'string' ? meta.activity_type : null;
        const grams = typeof log.co2_grams === 'number' ? log.co2_grams : 0;
        items.push({
          id: `carbon-${log.id}`,
          type: 'carbon',
          title: 'Actividad de carbono registrada',
          detail:
            activityType != null
              ? `${activityType} · ${(grams / 1000).toFixed(3)} kg CO₂`
              : `${(grams / 1000).toFixed(3)} kg CO₂`,
          at: log.created_at,
        });
      }
    } catch (err) {
      logger.warn('[DashboardActivity] carbon_logs query failed', {
        user_id: userId,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    // Heartbeats recientes de dispositivos propios
    try {
      const result = await pool.query<{
        id: string;
        device_name: string | null;
        status: string | null;
        last_heartbeat: string | null;
      }>(
        `SELECT id, device_name, status, last_heartbeat
         FROM devices_unified
         WHERE owner_id = $1 AND last_heartbeat IS NOT NULL
         ORDER BY last_heartbeat DESC
         LIMIT 5`,
        [userId]
      );
      for (const d of result.rows) {
        items.push({
          id: `device-${d.id}`,
          type: 'device',
          title: d.device_name ? `Dispositivo ${d.device_name}` : 'Dispositivo',
          detail: d.status ? `Estado: ${d.status}` : null,
          at: d.last_heartbeat as string,
        });
      }
    } catch (err) {
      logger.warn('[DashboardActivity] devices query failed', {
        user_id: userId,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
    return res.json({ activity: items.slice(0, 12) });
  })
);

/**
 * GET /healthcare
 * Métricas del vertical salud. HONESTIDAD: no existe instrumentación clínica
 * (satisfacción de pacientes, wellbeing del personal, turnover) — esas
 * categorías devuelven 503 DATA_UNAVAILABLE en vez de números inventados.
 * Lo único real disponible hoy es telemetría de dispositivos del propio
 * usuario (devices_unified.owner_id), que se expone en `telemetry`.
 */
router.get(
  '/healthcare',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as AuthenticatedRequest).user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'UNAUTHORIZED', message: 'User not found in token' });
    }

    let activeTelemetryDevices = 0;
    try {
      const result = await pool.query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM devices_unified
         WHERE owner_id = $1 AND last_heartbeat > NOW() - INTERVAL '15 minutes'`,
        [userId]
      );
      activeTelemetryDevices = parseInt(result.rows[0]?.count ?? '0', 10);
    } catch (e) {
      logger.warn('[DashboardHealthcare] Devices query fallback', { error: String(e) });
    }

    return res.status(503).json({
      error: 'DATA_UNAVAILABLE',
      message:
        'Las métricas clínicas del vertical salud aún no están instrumentadas. ' +
        `Telemetría propia disponible: ${activeTelemetryDevices} dispositivos activos.`,
      telemetry: {
        activeMonitors: activeTelemetryDevices,
        scope: 'own_devices_only',
      },
    });
  })
);

/**
 * GET /casino/:id?
 * Telemetría de casinos. HONESTIDAD: no existe instrumentación de floor
 * (máquinas, eco-dimming, cumplimiento regulatorio, feedback de jugadores)
 * — todas esas categorías estaban fabricadas con fórmulas sobre un conteo
 * global de devices_unified (que además filtraba datos de TODOS los usuarios).
 * Sin fuente de datos real → 503 DATA_UNAVAILABLE.
 */
router.get(
  '/casino/:id?',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    return res.status(503).json({
      error: 'DATA_UNAVAILABLE',
      message:
        'Las métricas de floor de casino aún no están instrumentadas. ' +
        'Se requiere integración con el sistema de gestión del casino (SAS/progresivo) antes de reportar datos reales.',
    });
  })
);

export default router;
