import { Router, Request, Response } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import {
  attestLot,
  buildLotSummary,
  fetchLotEvents,
  verifyAttestation,
  type AgroAttestation,
} from '../services/agroAttestation.js';

type ResolveOrg = (req: AuthenticatedRequest, res: Response) => Promise<{ id: string } | null>;

/**
 * GET /public/lot/:orgId/:lotCode — verificación pública de trazabilidad.
 * Sin auth: los datos del lote ya son la prueba (hash determinista + eventos).
 */
export function createAgroPublicVerifyRouter(): Router {
  const router = Router();

  router.get('/public/lot/:orgId/:lotCode', async (req: Request, res: Response): Promise<void> => {
    try {
      const orgId = String(req.params.orgId ?? '');
      const lotCode = String(req.params.lotCode ?? '');

      if (!orgId || !lotCode) {
        res.status(400).json({ error: 'Faltan parámetros obligatorios orgId y lotCode' });
        return;
      }
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orgId)) {
        res.status(400).json({ error: 'orgId debe ser un UUID válido' });
        return;
      }

      const { data: orgData, error: orgError } = await supabaseAdmin
        .from('organizations')
        .select('name')
        .eq('id', orgId)
        .maybeSingle();

      if (orgError) {
        res.status(500).json({ error: orgError.message });
        return;
      }
      if (!orgData) {
        res.status(404).json({ error: 'Organización no encontrada' });
        return;
      }

      const events = await fetchLotEvents(supabaseAdmin, orgId, lotCode);
      if (events.length === 0) {
        res.status(404).json({ error: 'No se encontraron eventos para el lote indicado' });
        return;
      }

      const { lotHash } = buildLotSummary(events, lotCode, orgId);
      const attestation = attestLot(events, lotCode, orgId);

      res.json({
        lot_code: lotCode,
        org_name: orgData.name ?? 'Organización Desconocida',
        event_count: events.length,
        issued_at: new Date().toISOString(),
        events,
        attestation,
        lot_hash: lotHash,
      });
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Error interno del servidor';
      res.status(500).json({ error: errorMsg });
    }
  });

  return router;
}

/**
 * POST /attest/:lotCode — emite una atestación firmada para un lote de la org
 * del usuario autenticado (org resuelta por membresía, nunca por header).
 */
export function createAgroAttestRouter(resolveOrg: ResolveOrg): Router {
  const router = Router();

  router.post(
    '/attest/:lotCode',
    async (req: AuthenticatedRequest, res: Response): Promise<void> => {
      try {
        const org = await resolveOrg(req, res);
        if (!org) return;

        const lotCode = String(req.params.lotCode ?? '');
        if (!lotCode) {
          res.status(400).json({ error: 'Falta el código de lote' });
          return;
        }

        const events = await fetchLotEvents(supabaseAdmin, org.id, lotCode);
        if (events.length === 0) {
          res.status(404).json({ error: 'No se encontraron eventos para attestar' });
          return;
        }

        const attestation: AgroAttestation = attestLot(events, lotCode, org.id);
        const isValid = verifyAttestation(events, lotCode, org.id, attestation);
        if (!isValid) {
          res.status(500).json({ error: 'Fallo al generar una atestación criptográfica válida' });
          return;
        }

        res.json({
          attestation,
          lot_hash: attestation.lot_hash,
          event_count: events.length,
        });
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : 'Error interno del servidor';
        res.status(500).json({ error: errorMsg });
      }
    }
  );

  return router;
}
