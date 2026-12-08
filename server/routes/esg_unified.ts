import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { requireAuthDevBypass, type AuthenticatedRequest } from '../middleware/auth.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { RustSidecarBridge } from '../services/rustBridge.js';

const router = Router();

const organizationIdSchema = z.string().uuid();
const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsedDate = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === value;
  }, 'Expected a valid ISO date');

const frameworkSchema = z.enum([
  'GRI',
  'SASB',
  'ISSB',
  'CDP',
  'EU_Taxonomy',
  'CSRD',
  'SFDR',
]);

const esgInputSchema = z
  .object({
    organization_id: organizationIdSchema,
    reporting_period_start: dateSchema,
    reporting_period_end: dateSchema,
    scope1_emissions_tonnes: z.number().finite().nonnegative().nullable().optional(),
    scope2_location_based_tonnes: z.number().finite().nonnegative().nullable().optional(),
    scope2_market_based_tonnes: z.number().finite().nonnegative().nullable().optional(),
    scope3_emissions_tonnes: z.number().finite().nonnegative().nullable().optional(),
    energy_consumption_kwh: z.number().finite().nonnegative().nullable().optional(),
    renewable_energy_kwh: z.number().finite().nonnegative().nullable().optional(),
    additional_metrics: z.record(z.string(), z.unknown()).default({}),
  })
  .refine((input) => input.reporting_period_end >= input.reporting_period_start, {
    path: ['reporting_period_end'],
    message: 'reporting_period_end must be on or after reporting_period_start',
  });

async function hasActiveOrganizationMembership(userId: string, organizationId: string) {
  const { data, error } = await supabaseAdmin
    .from('organization_members')
    .select('org_id')
    .eq('user_id', userId)
    .eq('org_id', organizationId)
    .not('accepted_at', 'is', null)
    .maybeSingle();

  if (error) throw error;
  return Boolean(data);
}

/**
 * POST /api/v1/esg/unified/ingest
 * Ingresa data unificada y genera outputs para todos los frameworks simultáneamente
 */
router.post('/ingest', requireAuthDevBypass, async (req: Request, res: Response) => {
  const inputResult = esgInputSchema.safeParse(req.body);
  if (!inputResult.success) {
    return res.status(400).json({ error: 'Invalid ESG input', details: inputResult.error.issues });
  }
  const input = inputResult.data;
  const userId = (req as AuthenticatedRequest).user!.id;
  let isActiveMember: boolean;

  try {
    isActiveMember = await hasActiveOrganizationMembership(userId, input.organization_id);
  } catch (error) {
    console.error('ESG organization membership lookup error:', error);
    return res.status(500).json({ error: 'Failed to verify organization membership' });
  }

  if (!isActiveMember) {
    return res.status(403).json({ error: 'Not an active member of this organization' });
  }

  try {
    // Rust sidecar core (:8091)
    const bridge = new RustSidecarBridge('http://127.0.0.1:8091');
    const result = await bridge.proxyRequest('POST', '/api/v1/esg/unified/ingest', input);

    return res.json(result);
  } catch (error) {
    console.error('ESG unified ingest error:', error);
    return res.status(503).json({ error: 'ESG reporting service unavailable' });
  }
});

/**
 * POST /api/v1/esg/unified/report/:framework
 * Genera un reporte de framework con datos proporcionados en esta solicitud.
 */
router.post('/report/:framework', requireAuthDevBypass, async (req: Request, res: Response) => {
  const frameworkResult = frameworkSchema.safeParse(req.params.framework);
  const inputResult = esgInputSchema.safeParse(req.body);
  if (!frameworkResult.success) {
    return res.status(400).json({
      error: 'Invalid framework',
      supported_frameworks: frameworkSchema.options,
    });
  }
  if (!inputResult.success) {
    return res.status(400).json({ error: 'Invalid ESG input', details: inputResult.error.issues });
  }
  const frameworkStr = frameworkResult.data;
  const input = inputResult.data;
  const organizationId = input.organization_id;
  const userId = (req as AuthenticatedRequest).user!.id;
  let isActiveMember: boolean;

  try {
    isActiveMember = await hasActiveOrganizationMembership(userId, organizationId);
  } catch (error) {
    console.error('ESG organization membership lookup error:', error);
    return res.status(500).json({ error: 'Failed to verify organization membership' });
  }

  if (!isActiveMember) {
    return res.status(403).json({ error: 'Not an active member of this organization' });
  }

  try {
    const bridge = new RustSidecarBridge('http://127.0.0.1:8091');
    const result = await bridge.proxyRequest(
      'POST',
      `/api/v1/esg/unified/report/${frameworkStr}`,
      input
    );

    return res.json(result);
  } catch (error) {
    console.error('ESG unified report error:', error);
    return res.status(503).json({ error: 'ESG reporting service unavailable' });
  }
});

router.get('/report/:framework', requireAuthDevBypass, (_req: Request, res: Response) =>
  res.set('Allow', 'POST').status(405).json({
    error: 'REPORT_REQUIRES_INPUT',
    message: 'Submit source data with POST /report/:framework; report history is not persisted.',
  })
);

/**
 * GET /api/v1/esg/unified/frameworks
 * Lista los frameworks soportados
 */
router.get('/frameworks', async (_req: Request, res: Response) => {
  const frameworks = [
      {
        id: 'GRI',
        name: 'Global Reporting Initiative',
        description: 'Standard global de reporte de sostenibilidad',
      },
      {
        id: 'SASB',
        name: 'Sustainability Accounting Standards Board',
        description: 'Standards industry-specific para investors',
      },
      {
        id: 'ISSB',
        name: 'International Sustainability Standards Board',
        description: 'Baseline global para disclosure ESG (IFRS S1/S2)',
      },
      {
        id: 'CDP',
        name: 'Carbon Disclosure Project',
        description: 'Plataforma de disclosure climática',
      },
      {
        id: 'EU_Taxonomy',
        name: 'EU Taxonomy Regulation',
        description: 'Clasificación de actividades ecológicas UE',
      },
      {
        id: 'CSRD',
        name: 'Corporate Sustainability Reporting Directive',
        description: 'Directiva UE de reporte sostenibilidad',
      },
      {
        id: 'SFDR',
        name: 'Sustainable Finance Disclosure Regulation',
        description: 'Divulgación financiera sostenible UE',
      },
  ];

  res.json({ frameworks });
});

export default router;
