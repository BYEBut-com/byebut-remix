/**
 * Landing Content Store — content auto-actualizable de la landing.
 *
 * Flujo:
 *   draft (agente/humano vía POST /draft)
 *     → pending_approval (POST /draft con submit_for_approval o /submit)
 *     → live (POST /:id/decision {decision:"approve"}) — única fila live por
 *       (section_id, segment, locale); al aprobar se archiva la live anterior.
 *     → archived (decision "deny" o reemplazo)
 *
 * Público: GET /api/v1/landing/content?segment=X&locale=es
 *   → solo status='live', merge segment-específico sobre '*' (fallback global).
 *
 * Admin (requireAdmin): /draft, /submit, /pending, /:id/decision, /seed.
 *
 * Montado en loader.ts como apiV1Router.use('/landing/content', ...).
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { pool } from '../services/dbPool.js';
import { requireAdmin } from '../middleware/auth.js';
import { ALL_SEGMENTS } from '../config/segments.js';
import { logger } from '../services/logger.js';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const router = Router();

const VALID_STATUSES = ['draft', 'pending_approval', 'live', 'archived'] as const;
const MAX_FIELDS_BYTES = 32 * 1024; // 32KB por sección — sanity cap

// ─── Validación ─────────────────────────────────────────────────────────────

const DraftSchema = z.object({
  section_id: z.string().min(1).max(64).regex(/^[a-z0-9_-]+$/),
  segment: z.string().max(40).default('*'),
  locale: z.string().max(10).default('es'),
  fields: z.record(z.string(), z.unknown()),
  source: z.string().max(60).default('human'),
  created_by: z.string().max(120).optional(),
  submit_for_approval: z.boolean().default(false),
});

const DecisionSchema = z.object({
  decision: z.enum(['approve', 'deny']),
  decided_by: z.string().max(120).optional(),
});

function validateSegment(segment: string): boolean {
  return segment === '*' || (ALL_SEGMENTS as readonly string[]).includes(segment);
}

// ─── Público: lectura de contenido live ─────────────────────────────────────

/**
 * GET /api/v1/landing/content?segment=families&locale=es
 *
 * Devuelve todas las secciones live mergeadas: primero las filas del segmento
 * pedido, encima el fallback '*' solo para keys no cubiertas por el segmento.
 * Cache-Control corto — el contenido puede cambiar sin deploy.
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const segment = typeof req.query.segment === 'string' ? req.query.segment : '*';
    const locale = typeof req.query.locale === 'string' ? req.query.locale : 'es';

    if (!validateSegment(segment)) {
      return res.status(400).json({
        success: false,
        error: `Invalid segment. Valid: *, ${ALL_SEGMENTS.join(', ')}`,
      });
    }

    const result = await pool.query(
      `SELECT section_id, segment, fields, version, updated_at
       FROM landing_content
       WHERE status = 'live' AND locale = $2
         AND segment IN ('*', $1)
       ORDER BY segment DESC`, // segmento-específico primero ('*' < cualquier nombre? no: '*' es ASCII 42, menor que letras)
      [segment === '*' ? '*' : segment, locale]
    );

    // Merge: específico gana sobre '*'
    const sections: Record<string, Record<string, unknown>> = {};
    const meta: Record<string, { segment: string; version: number; updated_at: string }> = {};

    for (const row of result.rows) {
      const sid = row.section_id as string;
      if (!sections[sid]) {
        sections[sid] = {};
        meta[sid] = {
          segment: row.segment,
          version: row.version,
          updated_at: row.updated_at,
        };
      }
      // '*' llena huecos; específico sobreescribe (viene primero por ORDER BY segment DESC?
      // '*' (42) ordena ANTES que letras en ASC; en DESC las letras van primero → correcto:
      // rows específicas llegan antes, '*' después solo rellena keys faltantes)
      sections[sid] = { ...sections[sid], ...(row.fields as Record<string, unknown>) };
      if (row.segment !== '*') {
        meta[sid] = {
          segment: row.segment,
          version: row.version,
          updated_at: row.updated_at,
        };
      }
    }

    res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    return res.json({
      success: true,
      segment,
      locale,
      sections,
      meta,
      generated_at: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('[LandingContent] GET error', { error });
    return res.status(500).json({ success: false, error: 'Failed to load landing content' });
  }
});

// ─── Admin: draft / submit / pending / decision / seed ─────────────────────

/**
 * POST /api/v1/landing/content/draft
 * Crea un borrador (o lo somete a aprobación si submit_for_approval=true).
 * Body: DraftSchema. Auth: admin.
 */
router.post('/draft', requireAdmin, async (req: Request, res: Response) => {
  try {
    const parsed = DraftSchema.parse(req.body);

    if (!validateSegment(parsed.segment)) {
      return res.status(400).json({
        success: false,
        error: `Invalid segment. Valid: *, ${ALL_SEGMENTS.join(', ')}`,
      });
    }

    const fieldsJson = JSON.stringify(parsed.fields);
    if (Buffer.byteLength(fieldsJson, 'utf8') > MAX_FIELDS_BYTES) {
      return res.status(413).json({
        success: false,
        error: `fields exceeds ${MAX_FIELDS_BYTES} bytes`,
      });
    }

    const status = parsed.submit_for_approval ? 'pending_approval' : 'draft';

    const result = await pool.query(
      `INSERT INTO landing_content
         (section_id, segment, locale, fields, status, source, created_by)
       VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7)
       RETURNING id, section_id, segment, locale, status, version, created_at`,
      [
        parsed.section_id,
        parsed.segment,
        parsed.locale,
        fieldsJson,
        status,
        parsed.source,
        parsed.created_by || null,
      ]
    );

    return res.status(201).json({ success: true, content: result.rows[0] });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        error: 'Invalid request data',
        details: error.issues,
      });
    }
    logger.error('[LandingContent] draft error', { error });
    return res.status(500).json({ success: false, error: 'Failed to create draft' });
  }
});

/**
 * POST /api/v1/landing/content/:id/submit
 * Pasa un draft a pending_approval.
 */
router.post('/:id/submit', requireAdmin, async (req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `UPDATE landing_content
       SET status = 'pending_approval'
       WHERE id = $1 AND status = 'draft'
       RETURNING id, section_id, status`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Draft not found or not in draft status',
      });
    }

    return res.json({ success: true, content: result.rows[0] });
  } catch (error) {
    logger.error('[LandingContent] submit error', { error });
    return res.status(500).json({ success: false, error: 'Failed to submit' });
  }
});

/**
 * GET /api/v1/landing/content/pending?status=pending_approval
 * Lista borradores pendientes de aprobación (o cualquier status vía ?status=).
 */
router.get('/pending', requireAdmin, async (req: Request, res: Response) => {
  try {
    const status =
      typeof req.query.status === 'string' &&
      (VALID_STATUSES as readonly string[]).includes(req.query.status)
        ? req.query.status
        : 'pending_approval';

    const result = await pool.query(
      `SELECT id, section_id, segment, locale, fields, status, version,
              source, created_by, created_at, updated_at
       FROM landing_content
       WHERE status = $1
       ORDER BY created_at ASC
       LIMIT 200`,
      [status]
    );

    return res.json({ success: true, status, count: result.rows.length, items: result.rows });
  } catch (error) {
    logger.error('[LandingContent] pending error', { error });
    return res.status(500).json({ success: false, error: 'Failed to list pending' });
  }
});

/**
 * POST /api/v1/landing/content/:id/decision
 * {decision:"approve"|"deny", decided_by?}
 *
 * approve: la fila pasa a live; la live anterior del mismo
 * (section_id, segment, locale) se archiva atómicamente en la misma tx.
 * deny: la fila pasa a archived.
 */
router.post('/:id/decision', requireAdmin, async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const parsed = DecisionSchema.parse(req.body);
    const decidedBy = parsed.decided_by || 'admin';

    await client.query('BEGIN');

    const current = await client.query(
      `SELECT id, section_id, segment, locale, status, version
       FROM landing_content WHERE id = $1 FOR UPDATE`,
      [req.params.id]
    );

    if (current.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, error: 'Content not found' });
    }

    const row = current.rows[0];
    if (!['pending_approval', 'draft', 'live'].includes(row.status)) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        success: false,
        error: `Cannot decide on content in status '${row.status}'`,
      });
    }

    if (parsed.decision === 'deny') {
      const denied = await client.query(
        `UPDATE landing_content
         SET status = 'archived', approved_by = $2, approved_at = NOW()
         WHERE id = $1 RETURNING id, status`,
        [row.id, decidedBy]
      );
      await client.query('COMMIT');
      return res.json({ success: true, decision: 'deny', content: denied.rows[0] });
    }

    // approve: archivar live anterior + promover esta a live (versión+1)
    await client.query(
      `UPDATE landing_content
       SET status = 'archived'
       WHERE section_id = $1 AND segment = $2 AND locale = $3
         AND status = 'live' AND id <> $4`,
      [row.section_id, row.segment, row.locale, row.id]
    );

    const approved = await client.query(
      `UPDATE landing_content
       SET status = 'live',
           version = COALESCE((
             SELECT MAX(version) FROM landing_content
             WHERE section_id = $2 AND segment = $3 AND locale = $4
           ), 0) + 1,
           approved_by = $5,
           approved_at = NOW()
       WHERE id = $1
       RETURNING id, section_id, segment, locale, status, version`,
      [row.id, row.section_id, row.segment, row.locale, decidedBy]
    );

    await client.query('COMMIT');
    return res.json({ success: true, decision: 'approve', content: approved.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        success: false,
        error: 'Invalid request data',
        details: error.issues,
      });
    }
    logger.error('[LandingContent] decision error', { error });
    return res.status(500).json({ success: false, error: 'Failed to apply decision' });
  } finally {
    client.release();
  }
});

/**
 * POST /api/v1/landing/content/seed
 * Upsert idempotente desde server/seed/landing-content.json.
 * Crea drafts (nunca live directo — el seed pasa por aprobación como todo).
 */
router.post('/seed', requireAdmin, async (req: Request, res: Response) => {
  try {
    const seedPath = resolve(process.cwd(), 'server', 'seed', 'landing-content.json');
    const seed = JSON.parse(await readFile(seedPath, 'utf8')) as {
      items: {
        section_id: string;
        segment: string;
        locale?: string;
        fields: Record<string, unknown>;
      }[];
    };

    let inserted = 0;
    let skipped = 0;

    for (const item of seed.items || []) {
      if (!validateSegment(item.segment)) {
        skipped++;
        continue;
      }

      // Skip si ya existe un live o pending idéntico (misma sección+segment+locale+fields)
      const existing = await pool.query(
        `SELECT id FROM landing_content
         WHERE section_id = $1 AND segment = $2 AND locale = $3
           AND status IN ('live', 'pending_approval')
           AND fields = $4::jsonb
         LIMIT 1`,
        [item.section_id, item.segment, item.locale || 'es', JSON.stringify(item.fields)]
      );

      if (existing.rows.length > 0) {
        skipped++;
        continue;
      }

      await pool.query(
        `INSERT INTO landing_content
           (section_id, segment, locale, fields, status, source, created_by)
         VALUES ($1, $2, $3, $4::jsonb, 'pending_approval', 'seed', 'landing-content-seed')`,
        [item.section_id, item.segment, item.locale || 'es', JSON.stringify(item.fields)]
      );
      inserted++;
    }

    return res.json({ success: true, inserted, skipped, total: (seed.items || []).length });
  } catch (error) {
    logger.error('[LandingContent] seed error', { error });
    return res.status(500).json({ success: false, error: 'Failed to seed landing content' });
  }
});

export default router;
