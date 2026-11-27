/**
 * Carbon Org Reporting Routes — reporting agregado School/Enterprise.
 * Montado bajo /api/carbon (apiV1Router).
 *
 * Endpoints:
 *   GET  /org/:id/report          - reporte agregado de scopes/mitigación
 *   GET  /org/:id/esrs/e1         - export ESRS E1 a nivel organización
 *   GET  /org/:id/forecast        - proyección OLS de reducción mensual
 *   GET  /org/:id/factors         - catálogo de factores por actividad
 *   POST /org/:id/activities      - registrar actividad Scope 1/2/3
 *   GET  /org/:id/activities      - listar actividades
 *   POST /org/:id/eacs            - registrar certificado renovable (REC/GO)
 *   GET  /org/:id/eacs            - listar EACs
 */

import express, { Request, Response } from 'express';
import { createHash } from 'crypto';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuthDevBypass } from '../middleware/auth.js';
import { logger } from '../services/logger.js';
import { anchorOnChainAudited } from '../services/chainAnchor.js';
import { createApiKey, listApiKeys } from '../services/apiKeys.js';
import {
  assertOrgAccess,
  buildOrgCarbonReport,
  buildCarbonForecast,
  recordEmissionActivity,
  registerEac,
} from '../services/carbonOrgReport.js';
import {
  addFootprintItem,
  buildProductFootprint,
  createProductDefinition,
  getProductDefinition,
  listFootprintItems,
  listProductDefinitions,
} from '../services/carbonProductFootprint.js';
import {
  listProviderCredentials,
  revokeProviderCredential,
  upsertProviderCredential,
} from '../services/carbonProviderCredentials.js';
import { cacheGetOrSet, cacheInvalidatePattern } from '../lib/redis.js';

const router = express.Router();
router.use(requireAuthDevBypass);

// TTLs de caché (segundos): reportes agregados y export ESRS son las lecturas más pesadas.
const CACHE_TTL_REPORT_S = 60;
const CACHE_TTL_FACTORS_S = 600;

/**
 * Invalida (fire-and-forget) las cachés del reporte agregado y export ESRS
 * de una organización. Llamar tras cualquier mutación que altere actividades
 * o EACs. El TTL corto ya acota la obsolescencia; esto solo acelera la coherencia.
 */
function invalidateOrgCarbonCache(orgId: string): void {
  const patterns = [`byebut:carbon:orgreport:${orgId}:*`, `byebut:carbon:esrs:${orgId}:*`];
  for (const pattern of patterns) {
    cacheInvalidatePattern(pattern).catch((err) =>
      logger.warn('Carbon org cache invalidation failed', { pattern, error: String(err) })
    );
  }
}

function parsePeriod(req: Request): { start: string; end: string } | null {
  const { period_start, period_end } = req.query;
  // Defaults cuantizados a día UTC: la key de caché incluye start/end y debe
  // ser estable dentro del día (new Date() por request generaría keys únicas
  // y la caché nunca pegaría).
  const now = new Date();
  const defaultEnd = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999)
  );
  const defaultStart = new Date(defaultEnd.getTime() - 365 * 864e5);
  defaultStart.setUTCHours(0, 0, 0, 0);
  const end = period_end ? new Date(period_end as string) : defaultEnd;
  const start = period_start ? new Date(period_start as string) : defaultStart;
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || start >= end) return null;
  return { start: start.toISOString(), end: end.toISOString() };
}

async function guardOrg(req: Request, res: Response) {
  const org = await assertOrgAccess(String(req.params.id), req.user!.id);
  if (!org) {
    res.status(403).json({ error: 'FORBIDDEN', message: 'Access denied to organization' });
    return null;
  }
  return org;
}

// ─── Reporte agregado ────────────────────────────────────────────────────────

router.get('/org/:id/report', async (req: Request, res: Response) => {
  try {
    if (!(await guardOrg(req, res))) return;
    const period = parsePeriod(req);
    if (!period) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid period' });
      return;
    }
    const orgId = String(req.params.id);
    // La clave incluye el período: distinto rango = distinto reporte cacheado.
    const cacheKey = `byebut:carbon:orgreport:${orgId}:${period.start}:${period.end}`;
    const report = await cacheGetOrSet(
      cacheKey,
      () => buildOrgCarbonReport(orgId, period.start, period.end),
      CACHE_TTL_REPORT_S
    );
    res.json(report);
  } catch (error) {
    logger.error('Org carbon report failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to build org carbon report' });
  }
});

// ─── ESRS E1 org-level ───────────────────────────────────────────────────────

router.get('/org/:id/esrs/e1', async (req: Request, res: Response) => {
  try {
    const org = await guardOrg(req, res);
    if (!org) return;
    const period = parsePeriod(req);
    if (!period) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid period' });
      return;
    }
    const orgId = String(req.params.id);
    const cacheKey = `byebut:carbon:esrs:${orgId}:${period.start}:${period.end}`;
    const payload = await cacheGetOrSet(
      cacheKey,
      async () => {
        const report = await buildOrgCarbonReport(orgId, period.start, period.end);
        return {
          framework: 'ESRS_E1_ClimateChange',
          standard: 'Delegated Regulation (EU) 2023/2772 as amended',
          entity: { organization_id: orgId, country: org.country },
          period: report.period,
          gross_scopes: report.scopes_gross_tCO2e,
          scopes_avoided: report.scopes_avoided,
          mitigation: report.mitigation,
          eacs: report.eacs,
          members_instrumented: report.members_instrumented,
          data_quality: {
            scope_1_3_methodology: 'activity_based_declared',
            scope_2_methodology: 'location_based + market_based_eac_adjusted',
            note: 'Scope 1/3 cubiertos solo por actividades declaradas; la telemetría cubre Scope 2 (evitado).',
          },
          attestation_endpoint: `/api/carbon/verify`,
          generated_at: new Date().toISOString(),
        };
      },
      CACHE_TTL_REPORT_S
    );
    res.json(payload);
  } catch (error) {
    logger.error('Org ESRS E1 failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to build ESRS export' });
  }
});

// ─── Forecast ────────────────────────────────────────────────────────────────

router.get('/org/:id/forecast', async (req: Request, res: Response) => {
  try {
    if (!(await guardOrg(req, res))) return;
    const months = Math.min(24, Math.max(3, Number(req.query.months) || 12));
    const forecast = await buildCarbonForecast(String(req.params.id), months);
    if ('error' in forecast && forecast.error === 'NO_MEMBERS') {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Organization has no members' });
      return;
    }
    res.json(forecast);
  } catch (error) {
    logger.error('Org carbon forecast failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to build forecast' });
  }
});

// ─── Catálogo de factores ────────────────────────────────────────────────────

router.get('/org/factors', async (_req: Request, res: Response) => {
  try {
    // Catálogo casi estático: TTL largo (10 min). La query ya es liviana,
    // pero este endpoint se consulta en cada render del formulario de actividades.
    const payload = await cacheGetOrSet(
      'byebut:carbon:factors',
      async () => {
        const { data } = await supabaseAdmin
          .from('activity_emission_factors')
          .select('category, scope, unit, factor_kg_co2e_per_unit, source, methodology')
          .order('scope')
          .order('category');
        return { factors: data || [] };
      },
      CACHE_TTL_FACTORS_S
    );
    res.json(payload);
  } catch (error) {
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to list factors' });
  }
});

// ─── Actividades ─────────────────────────────────────────────────────────────

router.post('/org/:id/activities', async (req: Request, res: Response) => {
  try {
    if (!(await guardOrg(req, res))) return;
    const { scope, category, activity_value, activity_unit, activity_date, region, source, notes } =
      req.body || {};
    if (!scope || !category || activity_value === undefined || !activity_unit || !activity_date) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'scope, category, activity_value, activity_unit, activity_date required',
      });
      return;
    }
    const activity = await recordEmissionActivity(
      String(req.params.id),
      { scope, category, activity_value, activity_unit, activity_date, region, source, notes },
      req.user!.id
    );
    invalidateOrgCarbonCache(String(req.params.id));
    res.status(201).json({ activity });
  } catch (error: any) {
    const msg = String(error?.message || error);
    if (
      msg.startsWith('FACTOR_NOT_FOUND') ||
      msg.startsWith('SCOPE_2_REQUIRES') ||
      msg.startsWith('INVALID_')
    ) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: msg });
      return;
    }
    logger.error('Emission activity failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to record activity' });
  }
});

const MAX_IMPORT_ROWS = 200;

/**
 * POST /org/:id/activities/import — carga masiva de actividades Scope 1/2/3.
 * Body: { activities: [{scope, category, activity_value, activity_unit,
 *   activity_date, region?, source?, notes?}, ...] } (máx. 200 filas).
 * Cada fila pasa por recordEmissionActivity (factor real + co2e_kg server-side).
 * Respuesta: {imported, failed, results:[{index, ok, activity?|error?}]} —
 * las filas inválidas no abortan el lote; se reportan por índice.
 */
router.post('/org/:id/activities/import', async (req: Request, res: Response) => {
  try {
    const org = await guardOrg(req, res);
    if (!org) return;
    const rows = req.body?.activities;
    if (!Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'activities must be a non-empty array',
      });
      return;
    }
    if (rows.length > MAX_IMPORT_ROWS) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: `Maximum ${MAX_IMPORT_ROWS} rows per import`,
      });
      return;
    }

    const orgId = String(req.params.id);
    const results: Array<Record<string, unknown>> = [];
    let imported = 0;
    let failed = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i] || {};
      const {
        scope,
        category,
        activity_value,
        activity_unit,
        activity_date,
        region,
        source,
        notes,
      } = row;
      if (!scope || !category || activity_value === undefined || !activity_unit || !activity_date) {
        results.push({ index: i, ok: false, error: 'missing required fields' });
        failed++;
        continue;
      }
      try {
        const activity = await recordEmissionActivity(
          orgId,
          { scope, category, activity_value, activity_unit, activity_date, region, source, notes },
          req.user!.id
        );
        results.push({ index: i, ok: true, activity_id: activity.id, co2e_kg: activity.co2e_kg });
        imported++;
      } catch (err: any) {
        results.push({ index: i, ok: false, error: String(err?.message || err) });
        failed++;
      }
    }

    if (imported > 0) invalidateOrgCarbonCache(orgId);
    res.status(207).json({ imported, failed, results });
  } catch (error) {
    logger.error('Activities import failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to import activities' });
  }
});

router.get('/org/:id/activities', async (req: Request, res: Response) => {
  try {
    if (!(await guardOrg(req, res))) return;
    const { scope, category, limit = 200 } = req.query;
    let q = supabaseAdmin
      .from('emission_activities')
      .select('*')
      .eq('organization_id', String(req.params.id))
      .order('activity_date', { ascending: false })
      .limit(Math.min(1000, Number(limit)));
    if (scope) q = q.eq('scope', scope);
    if (category) q = q.eq('category', category);
    const { data, error } = await q;
    if (error) throw error;
    res.json({ activities: data || [] });
  } catch (error) {
    logger.error('List activities failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to list activities' });
  }
});

// ─── Helpers de rol ──────────────────────────────────────────────────────────

/** true si el usuario es owner de la org o member aceptado con rol owner/admin. */
async function isOrgAdmin(
  org: { id: string; owner_user_id: string | null },
  userId: string
): Promise<boolean> {
  if (org.owner_user_id === userId) return true;
  const { data: member } = await supabaseAdmin
    .from('organization_members')
    .select('role')
    .eq('org_id', org.id)
    .eq('user_id', userId)
    .not('accepted_at', 'is', null)
    .maybeSingle();
  return !!member && ['owner', 'admin'].includes(member.role);
}

// ─── Atestación del inventario organizacional ────────────────────────────────

/**
 * POST /org/:id/attest — atestación criptográfica del inventario Scope 1/2/3.
 * Snapshot del reporte agregado → SHA-256 → carbon_verifications + anclaje
 * L1 best-effort. Solo owner/admin de la org (es un acto formal, no de member).
 * NO es verificación acreditada ISO 14065 — es self-attestation etiquetada.
 */
router.post('/org/:id/attest', async (req: Request, res: Response) => {
  try {
    const org = await guardOrg(req, res);
    if (!org) return;
    const orgId = String(req.params.id);
    const userId = req.user!.id;

    // Rol mínimo: owner o admin (attestation es un acto formal del inventario)
    if (!(await isOrgAdmin(org, userId))) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Only org owner or admin can attest the inventory',
      });
      return;
    }

    const period = parsePeriod(req);
    if (!period) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid period' });
      return;
    }

    const report = await buildOrgCarbonReport(orgId, period.start, period.end);
    const grossTotalKg =
      (report.scopes_gross_tCO2e.scope_1.value +
        report.scopes_gross_tCO2e.scope_2.location_based_tCO2e +
        report.scopes_gross_tCO2e.scope_3.value) *
      1000;

    const snapshot = {
      organization_id: orgId,
      attested_at: new Date().toISOString(),
      period: report.period,
      scopes_gross_tCO2e: report.scopes_gross_tCO2e,
      scopes_avoided: report.scopes_avoided,
      mitigation: report.mitigation,
      eacs: report.eacs,
      members_instrumented: report.members_instrumented,
      methodology: {
        scope_1_3: 'activity_based_declared',
        scope_2: 'location_based + market_based_eac_adjusted',
        framework: 'GHG_PROTOCOL',
      },
      verification_type: 'org_inventory_self_attestation',
      accredited: false,
      note: 'Auto-atestación criptográfica del inventario declarado — no equivale a verificación acreditada ISO 14065.',
    };

    const attestationHash = createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');

    const { data: verification, error: verError } = await supabaseAdmin
      .from('carbon_verifications')
      .insert({
        organization_id: orgId,
        attestation_hash: attestationHash,
        snapshot,
        credits_attested: report.mitigation?.credits_retired_tCO2e ?? 0,
        co2_attested_kg: grossTotalKg,
        verification_type: 'org_inventory_self_attestation',
        accredited: false,
      })
      .select('id, attestation_hash, created_at')
      .single();

    if (verError) {
      logger.error('Org attestation record failed', verError);
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to record attestation' });
      return;
    }

    let anchoredTxHash: string | null = null;
    try {
      const anchor = await anchorOnChainAudited({
        kind: 'carbon_attestation',
        ref_id: verification.id,
        userId,
        payload: {
          attestation_hash: attestationHash,
          organization_id: orgId,
          scope: 'org_inventory',
          gross_total_kg_co2e: grossTotalKg,
          attested_at: snapshot.attested_at,
        },
      });
      anchoredTxHash = anchor?.attestation?.hash ?? null;
      if (anchoredTxHash) {
        await supabaseAdmin
          .from('carbon_verifications')
          .update({ anchored_tx_hash: anchoredTxHash })
          .eq('id', verification.id);
      }
    } catch (anchorErr) {
      logger.warn('Org attestation anchor failed (non-fatal)', { error: String(anchorErr) });
    }

    logger.info('Org carbon attestation issued', {
      organization_id: orgId,
      attestationHash,
      anchoredTxHash,
    });

    res.status(201).json({
      attestation_hash: attestationHash,
      verification_id: verification.id,
      anchored_tx_hash: anchoredTxHash,
      attested_at: snapshot.attested_at,
      period: report.period,
      gross_total_kg_co2e: grossTotalKg,
      verification_type: 'org_inventory_self_attestation',
      accredited: false,
    });
  } catch (error) {
    logger.error('Org attestation failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to attest inventory' });
  }
});

// ─── API keys B2B ────────────────────────────────────────────────────────────
// Claves para que sistemas externos (ERP, consultoras, reguladores) lean el
// reporte de carbono de la org vía /api/public/v1/* con header X-API-Key.
// La clave cruda se muestra UNA sola vez al crearla.

router.get('/org/:id/api-keys', async (req: Request, res: Response) => {
  try {
    const org = await guardOrg(req, res);
    if (!org) return;
    if (!(await isOrgAdmin(org, req.user!.id))) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'Only org owner or admin can manage API keys' });
      return;
    }
    const keys = await listApiKeys(String(req.params.id));
    res.json({ api_keys: keys });
  } catch (error) {
    logger.error('List org API keys failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to list API keys' });
  }
});

router.post('/org/:id/api-keys', async (req: Request, res: Response) => {
  try {
    const org = await guardOrg(req, res);
    if (!org) return;
    if (!(await isOrgAdmin(org, req.user!.id))) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'Only org owner or admin can manage API keys' });
      return;
    }
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 120) {
      res
        .status(400)
        .json({ error: 'VALIDATION_ERROR', message: 'name is required (max 120 chars)' });
      return;
    }
    const permissions = Array.isArray(req.body?.permissions)
      ? req.body.permissions.filter((p: unknown) => typeof p === 'string').slice(0, 10)
      : ['read'];
    // Quota mensual opcional (billing): entero positivo o null = ilimitado.
    const rawLimit = req.body?.monthly_request_limit;
    let monthlyRequestLimit: number | null = null;
    if (rawLimit !== undefined && rawLimit !== null) {
      const n = Number(rawLimit);
      if (!Number.isInteger(n) || n <= 0) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'monthly_request_limit must be a positive integer or null',
        });
        return;
      }
      monthlyRequestLimit = n;
    }
    const created = await createApiKey(
      String(req.params.id),
      name,
      permissions,
      monthlyRequestLimit
    );
    logger.info('Org API key created', { org_id: req.params.id, name });
    res.status(201).json({ api_key: created });
  } catch (error) {
    logger.error('Create org API key failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to create API key' });
  }
});

router.delete('/org/:id/api-keys/:keyId', async (req: Request, res: Response) => {
  try {
    const org = await guardOrg(req, res);
    if (!org) return;
    if (!(await isOrgAdmin(org, req.user!.id))) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'Only org owner or admin can manage API keys' });
      return;
    }
    const { error } = await supabaseAdmin
      .from('api_keys')
      .update({ is_active: false })
      .eq('id', String(req.params.keyId))
      .eq('organization_id', String(req.params.id));
    if (error) throw error;
    res.json({ revoked: true });
  } catch (error) {
    logger.error('Revoke org API key failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to revoke API key' });
  }
});

// ─── Product carbon footprint (CBAM readiness / ISO 14067 lite) ─────────────
// Huella por unidad funcional: materiales + electricidad + proceso con
// factores snapshot. Electricity location-based usa la red regional vigente;
// market-based usa el factor declarado en el ítem (instrumento contractual).

router.post('/org/:id/products', async (req: Request, res: Response) => {
  try {
    if (!(await guardOrg(req, res))) return;
    const product = await createProductDefinition(
      String(req.params.id),
      req.body || {},
      req.user!.id
    );
    res.status(201).json({ product });
  } catch (error: any) {
    const msg = String(error?.message || error);
    if (msg.startsWith('INVALID_')) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: msg });
      return;
    }
    logger.error('Product create failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to create product' });
  }
});

router.get('/org/:id/products', async (req: Request, res: Response) => {
  try {
    if (!(await guardOrg(req, res))) return;
    const products = await listProductDefinitions(String(req.params.id));
    res.json({ products });
  } catch (error) {
    logger.error('Product list failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to list products' });
  }
});

router.post('/org/:id/products/:productId/items', async (req: Request, res: Response) => {
  try {
    if (!(await guardOrg(req, res))) return;
    const item = await addFootprintItem(
      String(req.params.id),
      String(req.params.productId),
      req.body || {},
      req.user!.id
    );
    cacheInvalidatePattern(`byebut:carbon:footprint:${String(req.params.productId)}`).catch((err) =>
      logger.warn('Footprint cache invalidation failed', { error: String(err) })
    );
    res.status(201).json({ item });
  } catch (error: any) {
    const msg = String(error?.message || error);
    if (msg === 'PRODUCT_NOT_FOUND') {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Product not found' });
      return;
    }
    if (msg.startsWith('INVALID_') || msg.startsWith('FACTOR_')) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: msg });
      return;
    }
    logger.error('Footprint item create failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to add footprint item' });
  }
});

router.get('/org/:id/products/:productId/items', async (req: Request, res: Response) => {
  try {
    if (!(await guardOrg(req, res))) return;
    const items = await listFootprintItems(String(req.params.id), String(req.params.productId));
    res.json({ items });
  } catch (error: any) {
    if (String(error?.message) === 'PRODUCT_NOT_FOUND') {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Product not found' });
      return;
    }
    logger.error('Footprint items list failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to list footprint items' });
  }
});

router.get('/org/:id/products/:productId/footprint', async (req: Request, res: Response) => {
  try {
    if (!(await guardOrg(req, res))) return;
    const orgId = String(req.params.id);
    const productId = String(req.params.productId);
    const cacheKey = `byebut:carbon:footprint:${productId}`;
    const footprint = await cacheGetOrSet(
      cacheKey,
      () => buildProductFootprint(orgId, productId),
      CACHE_TTL_REPORT_S
    );
    if (!footprint) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Product not found' });
      return;
    }
    res.json(footprint);
  } catch (error) {
    logger.error('Product footprint failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to build footprint' });
  }
});

/**
 * POST /org/:id/products/:productId/attest — atestación criptográfica de la
 * huella de producto (mismo patrón que /org/:id/attest pero snapshot del
 * footprint). Solo owner/admin. Self-attestation, NO verificación CBAM.
 */
router.post('/org/:id/products/:productId/attest', async (req: Request, res: Response) => {
  try {
    const org = await guardOrg(req, res);
    if (!org) return;
    const orgId = String(req.params.id);
    const productId = String(req.params.productId);
    const userId = req.user!.id;

    if (!(await isOrgAdmin(org, userId))) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Only org owner or admin can attest a product footprint',
      });
      return;
    }

    const footprint = await buildProductFootprint(orgId, productId);
    if (!footprint) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Product not found' });
      return;
    }
    if (footprint.items_count === 0) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Cannot attest a product with no footprint items',
      });
      return;
    }

    const snapshot = {
      organization_id: orgId,
      product_id: productId,
      attested_at: new Date().toISOString(),
      product: footprint.product,
      grid_region: footprint.grid_region,
      grid_factor_source: footprint.grid_factor_source,
      emissions_kg_co2e_per_functional_unit: footprint.emissions_kg_co2e_per_functional_unit,
      embedded_emissions_kg_co2e_per_tonne: footprint.embedded_emissions_kg_co2e_per_tonne,
      breakdown: footprint.breakdown,
      items_count: footprint.items_count,
      methodology: {
        framework: 'ISO_14067_LITE',
        electricity_location: 'regional_grid_factor_live',
        electricity_market: 'declared_contractual_factor_per_item',
      },
      verification_type: 'product_footprint_self_attestation',
      accredited: false,
      note: 'Auto-atestación criptográfica de la huella declarada — no equivale a verificación acreditada ni a declaración CBAM.',
    };

    const attestationHash = createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');

    const { data: verification, error: verError } = await supabaseAdmin
      .from('carbon_verifications')
      .insert({
        organization_id: orgId,
        attestation_hash: attestationHash,
        snapshot,
        credits_attested: 0,
        co2_attested_kg:
          footprint.emissions_kg_co2e_per_functional_unit.location_based *
          (footprint.product.declared_output?.quantity ?? 1),
        verification_type: 'product_footprint_self_attestation',
        accredited: false,
      })
      .select('id, attestation_hash, created_at')
      .single();

    if (verError) {
      logger.error('Product footprint attestation record failed', verError);
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to record attestation' });
      return;
    }

    let anchoredTxHash: string | null = null;
    try {
      const anchor = await anchorOnChainAudited({
        kind: 'carbon_attestation',
        ref_id: verification.id,
        userId,
        payload: {
          attestation_hash: attestationHash,
          organization_id: orgId,
          scope: 'product_footprint',
          product_id: productId,
          emissions_per_fu_kg: footprint.emissions_kg_co2e_per_functional_unit.location_based,
          attested_at: snapshot.attested_at,
        },
      });
      anchoredTxHash = anchor?.attestation?.hash ?? null;
      if (anchoredTxHash) {
        await supabaseAdmin
          .from('carbon_verifications')
          .update({ anchored_tx_hash: anchoredTxHash })
          .eq('id', verification.id);
      }
    } catch (anchorErr) {
      logger.warn('Product footprint anchor failed (non-fatal)', { error: String(anchorErr) });
    }

    res.status(201).json({
      attestation_hash: attestationHash,
      verification_id: verification.id,
      anchored_tx_hash: anchoredTxHash,
      attested_at: snapshot.attested_at,
      product_id: productId,
      verification_type: 'product_footprint_self_attestation',
      accredited: false,
    });
  } catch (error) {
    logger.error('Product footprint attestation failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to attest footprint' });
  }
});

// ─── EACs ────────────────────────────────────────────────────────────────────

router.post('/org/:id/eacs', async (req: Request, res: Response) => {
  try {
    if (!(await guardOrg(req, res))) return;
    const eac = await registerEac(String(req.params.id), req.body || {}, req.user!.id);
    invalidateOrgCarbonCache(String(req.params.id));
    res.status(201).json({ eac });
  } catch (error: any) {
    const msg = String(error?.message || error);
    if (msg.startsWith('INVALID_')) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: msg });
      return;
    }
    logger.error('EAC register failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to register EAC' });
  }
});

router.get('/org/:id/eacs', async (req: Request, res: Response) => {
  try {
    if (!(await guardOrg(req, res))) return;
    const { data, error } = await supabaseAdmin
      .from('energy_attribute_certificates')
      .select('*')
      .eq('organization_id', String(req.params.id))
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.json({ eacs: data || [] });
  } catch (error) {
    logger.error('List EACs failed', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to list EACs' });
  }
});

// ─── Credenciales de registries de carbono (provider keys por org) ──────────
// Credenciales de Verra/Gold Standard/ClimateTrade/Puro.earth cifradas
// AES-256-GCM. Los secretos NUNCA se devuelven: list expone solo metadata.
// Prioridad sobre env vars en /api/carbon/credits/search?organizationId=.

router.get('/org/:id/provider-credentials', async (req: Request, res: Response) => {
  try {
    const org = await guardOrg(req, res);
    if (!org) return;
    if (!(await isOrgAdmin(org, req.user!.id))) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Only org owner or admin can manage provider credentials',
      });
      return;
    }
    const credentials = await listProviderCredentials(String(req.params.id));
    res.json({ credentials });
  } catch (error) {
    logger.error('List provider credentials failed', error);
    res
      .status(500)
      .json({ error: 'INTERNAL_ERROR', message: 'Failed to list provider credentials' });
  }
});

router.post('/org/:id/provider-credentials', async (req: Request, res: Response) => {
  try {
    const org = await guardOrg(req, res);
    if (!org) return;
    if (!(await isOrgAdmin(org, req.user!.id))) {
      res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Only org owner or admin can manage provider credentials',
      });
      return;
    }
    const credential = await upsertProviderCredential(
      String(req.params.id),
      req.body || {},
      req.user!.id
    );
    logger.info('Provider credential upserted', {
      org_id: req.params.id,
      provider: credential.provider,
    });
    res.status(201).json({ credential });
  } catch (error: any) {
    const msg = String(error?.message || error);
    if (msg.startsWith('INVALID_')) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: msg });
      return;
    }
    logger.error('Provider credential upsert failed', error);
    res
      .status(500)
      .json({ error: 'INTERNAL_ERROR', message: 'Failed to save provider credential' });
  }
});

router.delete(
  '/org/:id/provider-credentials/:credentialId',
  async (req: Request, res: Response) => {
    try {
      const org = await guardOrg(req, res);
      if (!org) return;
      if (!(await isOrgAdmin(org, req.user!.id))) {
        res.status(403).json({
          error: 'FORBIDDEN',
          message: 'Only org owner or admin can manage provider credentials',
        });
        return;
      }
      const revoked = await revokeProviderCredential(
        String(req.params.id),
        String(req.params.credentialId)
      );
      if (!revoked) {
        res.status(404).json({ error: 'NOT_FOUND', message: 'Credential not found' });
        return;
      }
      res.json({ revoked: true, credential: revoked });
    } catch (error) {
      logger.error('Provider credential revoke failed', error);
      res
        .status(500)
        .json({ error: 'INTERNAL_ERROR', message: 'Failed to revoke provider credential' });
    }
  }
);

export default router;
