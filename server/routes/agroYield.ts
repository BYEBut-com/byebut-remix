import { Router, Response } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { estimateYield, loadFieldContext } from '../services/agroYield.js';
import { queryHistory } from '../services/agroHistory.js';
import { toIso3 } from '../services/agroService.js';

type ResolveOrg = (req: AuthenticatedRequest, res: Response) => Promise<{ id: string } | null>;

export function createAgroYieldRouter(
  supabaseAdmin: SupabaseClient,
  resolveOrg: ResolveOrg
): Router {
  const router = Router();

  router.get('/fields/:id/yield-estimate', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveOrg(req, res);
      if (!org) return;

      const fieldId = String(req.params.id);

      const fieldContext = await loadFieldContext(supabaseAdmin, org.id, fieldId);
      if (!fieldContext) {
        return res.status(404).json({ error: 'Campo no encontrado o sin acceso' });
      }

      const estimate = await estimateYield(supabaseAdmin, org.id, fieldId);
      return res.json(estimate);
    } catch (error: any) {
      return res.status(500).json({ error: error.message || 'Error al estimar rinde' });
    }
  });

  router.get('/yield-model/status', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const org = await resolveOrg(req, res);
      if (!org) return;

      const { data: orgData, error: orgError } = await supabaseAdmin
        .from('organizations')
        .select('country')
        .eq('id', org.id)
        .maybeSingle();

      if (orgError) {
        return res.status(500).json({ error: orgError.message });
      }

      const country = orgData?.country || 'UY';
      const iso3 = toIso3(country);
      const historyPoints = await queryHistory({
        dims: { country: iso3 },
        limit: 100,
      });

      const availableSeries = Array.from(
        new Set(historyPoints.map((p: any) => `${p.source}|${p.metric}`))
      );

      return res.json({
        country,
        iso3,
        available_series: availableSeries,
        total_points: historyPoints.length,
        status: 'active',
        checked_at: new Date().toISOString(),
      });
    } catch (error: any) {
      return res
        .status(500)
        .json({ error: error.message || 'Error al consultar estado del modelo' });
    }
  });

  return router;
}
