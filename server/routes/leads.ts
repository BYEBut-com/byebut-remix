/**
 * Leads — funnel de conversión de la landing.
 *
 * POST /api/leads (público): recibe el payload que ya envían
 *   - landing-next/src/app/contact/page.tsx (enterprise/schools/families)
 *   - landing-next/src/lib/crmIntegration.ts (newsletter + corporate fallback)
 * Persiste en public.leads (pg pool → Postgres local) con dedupe por
 * (email, segment, source). Opcionalmente reenvía a un webhook CRM externo
 * si LEADS_CRM_WEBHOOK_URL está configurado.
 *
 * GET /api/leads (admin): lista con filtros ?segment=&status=&limit=&offset=
 * PATCH /api/leads/:id/status (admin): new → contacted → qualified → converted|lost
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { pool } from '../services/dbPool.js';
import { requireAdmin } from '../middleware/auth.js';
import { logger } from '../services/logger.js';

const router = Router();

const SEGMENTS = ['corporate', 'schools', 'school', 'families', 'family', 'enterprise'] as const;
const LEAD_STATUSES = ['new', 'contacted', 'qualified', 'converted', 'lost'] as const;

const LeadSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(320),
  name: z.string().trim().max(200).optional().default(''),
  company: z.string().trim().max(300).optional().default(''),
  role: z.string().trim().max(200).optional().default(''),
  segment: z.enum(SEGMENTS).optional().default('corporate'),
  source: z.string().trim().max(120).optional().default(''),
  interests: z.array(z.string().max(120)).max(50).optional().default([]),
  demoFeaturesViewed: z.array(z.string().max(120)).max(50).optional().default([]),
  demo_features: z.array(z.string().max(120)).max(50).optional(),
  message: z.string().max(5000).optional().default(''),
  attribution: z.record(z.string(), z.unknown()).optional(),
  timestamp: z.string().max(60).optional(),
  // Honeypot: los bots lo rellenan, los humanos no lo ven.
  website: z.string().max(200).optional(),
});

const StatusSchema = z.object({
  status: z.enum(LEAD_STATUSES),
});

function normalizeSegment(segment: string): string {
  if (segment === 'schools' || segment === 'school') return 'schools';
  if (segment === 'families' || segment === 'family') return 'families';
  return 'corporate';
}

// ─── POST / — captura pública ────────────────────────────────────────────────

router.post('/', async (req: Request, res: Response) => {
  const parsed = LeadSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: 'Payload inválido',
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const lead = parsed.data;

  // Honeypot: fingir éxito sin persistir.
  if (lead.website) {
    return res.status(201).json({ success: true, id: null, duplicate: false });
  }

  const demoFeatures = lead.demoFeaturesViewed ?? lead.demo_features ?? [];
  const segment = normalizeSegment(lead.segment);

  try {
    const result = await pool.query(
      `insert into public.leads
         (email, name, company, role, segment, source, interests, demo_features, message, attribution)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       on conflict (lower(email), segment, coalesce(source, ''))
       do update set
         name = excluded.name,
         company = excluded.company,
         role = excluded.role,
         interests = excluded.interests,
         demo_features = excluded.demo_features,
         message = excluded.message,
         attribution = excluded.attribution,
         updated_at = now()
       returning id, (xmax = 0) as inserted`,
      [
        lead.email,
        lead.name,
        lead.company,
        lead.role,
        segment,
        lead.source || null,
        lead.interests,
        demoFeatures,
        lead.message,
        lead.attribution ? JSON.stringify(lead.attribution) : null,
      ]
    );

    const row = result.rows[0];

    // Reenvío opcional a CRM externo (fire-and-forget, nunca bloquea la respuesta).
    const webhook = process.env.LEADS_CRM_WEBHOOK_URL;
    if (webhook) {
      fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...lead, segment, lead_id: row.id }),
      }).catch((err) => logger.warn('[leads] CRM webhook falló', { error: String(err) }));
    }

    return res.status(201).json({
      success: true,
      id: row.id,
      duplicate: !row.inserted,
    });
  } catch (err) {
    logger.error('[leads] insert falló', { error: String(err) });
    return res.status(500).json({ success: false, message: 'No se pudo registrar el lead' });
  }
});

// ─── GET / — listado admin ───────────────────────────────────────────────────

router.get('/', requireAdmin, async (req: Request, res: Response) => {
  const segment = typeof req.query.segment === 'string' ? req.query.segment : null;
  const status = typeof req.query.status === 'string' ? req.query.status : null;
  const limit = Math.min(Math.max(parseInt(String(req.query.limit ?? '50'), 10) || 50, 1), 200);
  const offset = Math.max(parseInt(String(req.query.offset ?? '0'), 10) || 0, 0);

  const conditions: string[] = [];
  const params: unknown[] = [];
  if (segment) {
    params.push(segment);
    conditions.push(`segment = $${params.length}`);
  }
  if (status && (LEAD_STATUSES as readonly string[]).includes(status)) {
    params.push(status);
    conditions.push(`status = $${params.length}`);
  }
  const where = conditions.length ? `where ${conditions.join(' and ')}` : '';

  try {
    const [rows, count] = await Promise.all([
      pool.query(
        `select id, email, name, company, role, segment, source, status,
                interests, demo_features, message, attribution, created_at, updated_at
           from public.leads ${where}
          order by created_at desc
          limit $${params.length + 1} offset $${params.length + 2}`,
        [...params, limit, offset]
      ),
      pool.query(`select count(*)::int as total from public.leads ${where}`, params),
    ]);

    return res.json({
      success: true,
      leads: rows.rows,
      total: count.rows[0]?.total ?? 0,
      limit,
      offset,
    });
  } catch (err) {
    logger.error('[leads] list falló', { error: String(err) });
    return res.status(500).json({ success: false, message: 'No se pudieron listar los leads' });
  }
});

// ─── PATCH /:id/status — admin ───────────────────────────────────────────────

router.patch('/:id/status', requireAdmin, async (req: Request, res: Response) => {
  const parsed = StatusSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: 'status inválido' });
  }
  const id = String(req.params.id);
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return res.status(400).json({ success: false, message: 'id inválido' });
  }

  try {
    const result = await pool.query(
      `update public.leads set status = $1, updated_at = now()
        where id = $2 returning id, status`,
      [parsed.data.status, id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Lead no encontrado' });
    }
    return res.json({ success: true, lead: result.rows[0] });
  } catch (err) {
    logger.error('[leads] status update falló', { error: String(err) });
    return res.status(500).json({ success: false, message: 'No se pudo actualizar el lead' });
  }
});

export default router;
