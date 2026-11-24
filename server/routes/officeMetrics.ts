/**
 * Org Vertical Metrics Routes
 * GET /api/v1/office/metrics?organization_id= — métricas específicas de verticales organizacionales (oficina, retail, gobierno, salud): productividad, bienestar, energía y flota de dispositivos.
 * Reutiliza los cálculos org-scoped de dashboardAnalytics + datos propios
 * (screen_time_logs, carbon_logs, devices_unified) — todo real, nada demo.
 */
import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  calculateProductivityMetrics,
  calculateBurnoutMetrics,
  calculateESGMetrics,
  getRealTimeMetrics,
} from '../services/dashboardAnalytics.js';

const router = express.Router();
router.use(requireAuth);

async function getOrgMemberIds(organizationId: string): Promise<string[]> {
  const [{ data: members }, { data: org }] = await Promise.all([
    supabaseAdmin.from('organization_members').select('user_id').eq('org_id', organizationId),
    supabaseAdmin
      .from('organizations')
      .select('owner_user_id')
      .eq('id', organizationId)
      .maybeSingle(),
  ]);
  const ids = new Set<string>((members || []).map((m: any) => m.user_id));
  if (org?.owner_user_id) ids.add(org.owner_user_id);
  return [...ids];
}

router.get(
  '/metrics',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const orgIdParam = req.query.organization_id as string | undefined;

    // Resolver org: la pedida (si es miembro) o la primera del usuario
    let organizationId = orgIdParam;
    if (!organizationId) {
      const { data: membership } = await supabaseAdmin
        .from('organization_members')
        .select('org_id')
        .eq('user_id', userId)
        .limit(1)
        .maybeSingle();
      organizationId = membership?.org_id;
      if (!organizationId) {
        const { data: owned } = await supabaseAdmin
          .from('organizations')
          .select('id')
          .eq('owner_user_id', userId)
          .limit(1)
          .maybeSingle();
        organizationId = owned?.id;
      }
    }

    if (!organizationId) {
      res.status(200).json({
        available: false,
        reason: 'Sin organización asociada — configurá tu organización primero',
      });
      return;
    }

    const memberIds = await getOrgMemberIds(organizationId);
    const since30 = new Date(Date.now() - 30 * 864e5).toISOString();
    const since7 = new Date(Date.now() - 7 * 864e5).toISOString();

    const [productivity, burnout, esg, realtime, screenRows, carbonRows, devices] =
      await Promise.all([
        calculateProductivityMetrics(organizationId, 'week'),
        calculateBurnoutMetrics(organizationId, undefined, 'week'),
        calculateESGMetrics(organizationId, 'month'),
        getRealTimeMetrics(organizationId),
        memberIds.length
          ? supabaseAdmin
              .from('screen_time_logs')
              .select('minutes, date')
              .in('user_id', memberIds)
              .gte('date', new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10))
          : Promise.resolve({ data: [] as any[] }),
        memberIds.length
          ? supabaseAdmin
              .from('carbon_logs')
              .select('co2_grams, created_at')
              .in('user_id', memberIds)
              .gte('created_at', since30)
          : Promise.resolve({ data: [] as any[] }),
        memberIds.length
          ? supabaseAdmin
              .from('devices_unified')
              .select('id, status, last_heartbeat')
              .in('owner_id', memberIds)
          : Promise.resolve({ data: [] as any[] }),
      ]);

    // Screen time: minutos totales última semana + promedio diario por miembro
    const screenMinutes = (screenRows.data || []).reduce(
      (acc: number, r: any) => acc + (r.minutes || 0),
      0
    );
    const daysWithData = new Set((screenRows.data || []).map((r: any) => r.date)).size || 1;

    // Carbono: kg evitado últimos 30 días, separado semana/mes
    const carbonRowsList = (carbonRows.data || []) as any[];
    const monthKg = carbonRowsList.reduce((a, r) => a + (r.co2_grams || 0) / 1000, 0);
    const weekKg = carbonRowsList
      .filter((r) => r.created_at >= since7)
      .reduce((a, r) => a + (r.co2_grams || 0) / 1000, 0);

    // Flota: dispositivos de los miembros de la org
    const deviceList = (devices.data || []) as any[];
    const fiveMinAgo = Date.now() - 5 * 60 * 1000;
    const onlineDevices = deviceList.filter(
      (d) => d.last_heartbeat && new Date(d.last_heartbeat).getTime() > fiveMinAgo
    ).length;

    res.json({
      available: true,
      organizationId,
      members: memberIds.length,
      productivity: productivity ?? null,
      burnout: burnout ?? null,
      esg: esg ?? null,
      realtime: realtime ?? null,
      metrics: {
        screenTimeWeekMinutes: screenMinutes,
        avgDailyScreenMinutes: Math.round(screenMinutes / Math.min(daysWithData, 7)),
        membersWithScreenData: daysWithData,
        co2AvoidedMonthKg: Math.round(monthKg * 1000) / 1000,
        co2AvoidedWeekKg: Math.round(weekKg * 1000) / 1000,
        devicesTotal: deviceList.length,
        devicesOnline: onlineDevices,
      },
    });
  })
);

export default router;
