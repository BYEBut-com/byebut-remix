import { Router, Response } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { evaluateOrgAlerts, ackAlert } from '../services/agroAlerts.js';

type ResolveOrg = (
  req: AuthenticatedRequest,
  res: Response
) => Promise<{ id: string } | null>;

export function createAgroAlertsRouter(
  supabase: SupabaseClient,
  resolveOrg: ResolveOrg
): Router {
  const router = Router();

  router.get('/alerts', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveOrg(req, res);
      if (!org) return;

      const status = typeof req.query.status === 'string' ? req.query.status : 'open';

      const { data: alerts, error } = await supabase
        .from('agro_alerts')
        .select('*, agro_fields(name)')
        .eq('org_id', org.id)
        .eq('status', status)
        .order('created_at', { ascending: false });

      if (error) {
        throw error;
      }

      return res.json({ alerts: alerts || [] });
    } catch (error: any) {
      return res.status(500).json({ error: error.message || 'Error al obtener alertas' });
    }
  });

  router.post('/alerts/evaluate', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveOrg(req, res);
      if (!org) return;

      const result = await evaluateOrgAlerts(supabase, org.id);

      return res.json({
        success: true,
        created: result.created,
        skipped: result.skipped,
        total_open: result.total_open,
      });
    } catch (error: any) {
      return res.status(500).json({ error: error.message || 'Error al evaluar alertas' });
    }
  });

  router.post('/alerts/:id/ack', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveOrg(req, res);
      if (!org) return;

      const alertId = String(req.params.id);
      const userId = req.user?.id ?? '';

      const success = await ackAlert(supabase, alertId, org.id, userId);

      if (!success) {
        return res.status(404).json({ error: 'Alerta no encontrada o ya procesada' });
      }

      return res.json({ success: true });
    } catch (error: any) {
      return res.status(500).json({ error: error.message || 'Error al reconocer alerta' });
    }
  });

  return router;
}
