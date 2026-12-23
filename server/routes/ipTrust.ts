/**
 * IP Trust Layer — notice & takedown verificable.
 *
 * Superficie pública (rate-limited + honeypot + token de seguimiento):
 *  - POST /reports            denuncia de PI (good-faith requerido)
 *  - GET  /reports/:id        estado (requiere ?token=)
 *  - POST /reports/:id/withdraw  retiro por el denunciante (token)
 *  - POST /reports/:id/counter   contranotificación de la parte denunciada
 *  - GET  /score/:actorHash   trust score público del actor
 *
 * Admin (requireAdmin):
 *  - GET  /admin/reports[?status=]
 *  - GET  /admin/reports/:id
 *  - GET  /admin/reports/:id/evidence   evidence pack hasheado (barato)
 *  - POST /admin/reports/:id/triage     deep review (lentes + duo_facts)
 *  - POST /admin/reports/:id/decision   taken_down|dismissed|countered_upheld
 *  - GET  /admin/anchor/:hash           verifica attestation L1
 *
 * Spec: docs/IP_TRUST_LAYER.md · Migración: 20261221010000_ip_trust.sql
 */

import { Router, Request, Response } from 'express';
import axios from 'axios';
import { z } from 'zod';
import { createLimiter, keyGeneratorIP } from '../middleware/rate-limit.js';
import { requireAdmin } from '../middleware/auth.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { logger } from '../services/logger.js';
import { auditLog, extractIp } from '../services/auditLogger.js';
import {
  actorKeyHash,
  appendEvent,
  buildEvidencePack,
  computeActorScore,
  generateReportToken,
  hashReportToken,
  verifyReportToken,
} from '../services/ipTrust.js';
import { runAutoTriage, runDeepTriage } from '../services/ipTrustTriage.js';
import { anchorOnChainAudited, verifyAnchor } from '../services/chainAnchor.js';

const router = Router();

// 5 reportes / 10 min por IP — los reportes de PI son de baja frecuencia
// legítima; un flood solo puede gastar el cap diario del triage.
const reportLimiter = createLimiter(
  5,
  10,
  keyGeneratorIP(),
  'Demasiados reportes seguidos. Intentá más tarde.'
);
const counterLimiter = createLimiter(
  10,
  60,
  keyGeneratorIP(),
  'Demasiadas contranotificaciones. Intentá más tarde.'
);

const CORE_SIDECAR_URL = process.env.RUST_SIDECAR_CORE_URL || 'http://127.0.0.1:8091';
const SIDECAR_HEADERS = {
  ...(process.env.SIDECAR_API_KEY ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY } : {}),
};

// ─── Schemas ─────────────────────────────────────────────────────────────────

const ReportSchema = z.object({
  reporter_name: z.string().trim().min(2).max(200),
  reporter_email: z.string().trim().toLowerCase().email().max(320),
  reporter_phone: z.string().trim().max(60).optional(),
  authorized_agent: z.boolean().optional().default(false),
  right_type: z.enum(['copyright', 'trademark', 'patent', 'other']),
  right_holder: z.string().trim().min(2).max(300),
  work_description: z.string().trim().min(10).max(5000),
  work_reference_url: z.string().trim().url().max(1000).optional().or(z.literal('')),
  first_publication_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal('')),
  registration_number: z.string().trim().max(120).optional(),
  infringement_nature: z.string().trim().min(5).max(2000),
  infringing_urls: z.array(z.string().trim().url().max(1000)).min(1).max(50),
  accused: z.object({
    name: z.string().trim().max(300).optional(),
    email: z.string().trim().toLowerCase().email().max(320).optional(),
    party_ref: z.string().trim().max(300).optional(),
  }),
  supporting_details: z.string().trim().max(5000).optional(),
  good_faith_attestation: z.literal(true),
  // Honeypot: los bots lo rellenan, los humanos no lo ven.
  website: z.string().max(200).optional(),
});

const CounterSchema = z.object({
  accused_email: z.string().trim().toLowerCase().email().max(320),
  statement: z.string().trim().min(10).max(5000),
  evidence: z.record(z.string(), z.unknown()).optional().default({}),
  zkp_proof: z.record(z.string(), z.unknown()).optional(),
});

const DecisionSchema = z.object({
  decision: z.enum(['taken_down', 'dismissed', 'countered_upheld']),
  note: z.string().trim().max(2000).optional(),
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACTOR_HASH_RE = /^[0-9a-f]{64}$/i;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function publicReportView(row: Record<string, unknown>) {
  const { report_token_hash, reporter_email, reporter_phone, ...rest } = row;
  return rest;
}

interface IpReportRow {
  id: string;
  status: string;
  accused_key_hash: string | null;
  accused: unknown;
  report_token_hash: string;
  [key: string]: unknown;
}

async function getReportOr404(id: string, res: Response): Promise<IpReportRow | null> {
  if (!UUID_RE.test(id)) {
    res.status(400).json({ success: false, error: 'invalid_report_id' });
    return null;
  }
  const { data } = await supabaseAdmin.from('ip_reports').select('*').eq('id', id).maybeSingle();
  if (!data) {
    res.status(404).json({ success: false, error: 'report_not_found' });
    return null;
  }
  return data as IpReportRow;
}

function tokenOk(req: Request, report: { report_token_hash: string }): boolean {
  const token =
    typeof req.query.token === 'string'
      ? req.query.token
      : typeof req.body?.token === 'string'
        ? req.body.token
        : '';
  return token.length > 0 && verifyReportToken(token, report.report_token_hash);
}

// ─── POST /reports — denuncia pública ────────────────────────────────────────

router.post('/reports', reportLimiter, async (req: Request, res: Response) => {
  const parsed = ReportSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: 'invalid_payload',
      details: parsed.error.flatten().fieldErrors,
    });
  }
  const input = parsed.data;

  // Honeypot: fingir éxito sin persistir ni gastar triage.
  if (input.website) {
    return res.status(201).json({ success: true, report_id: null, tracking_token: null });
  }

  const { token, hash } = generateReportToken();
  const accusedEmail = input.accused.email ?? null;

  const { data: report, error } = await supabaseAdmin
    .from('ip_reports')
    .insert({
      report_token_hash: hash,
      reporter_name: input.reporter_name,
      reporter_email: input.reporter_email,
      reporter_phone: input.reporter_phone ?? null,
      authorized_agent: input.authorized_agent,
      right_type: input.right_type,
      right_holder: input.right_holder,
      work_description: input.work_description,
      work_reference_url: input.work_reference_url || null,
      first_publication_date: input.first_publication_date || null,
      registration_number: input.registration_number ?? null,
      infringement_nature: input.infringement_nature,
      infringing_urls: input.infringing_urls,
      accused: input.accused,
      accused_key_hash: actorKeyHash(accusedEmail),
      supporting_details: input.supporting_details ?? null,
      good_faith_attestation: true,
      status: 'received',
    })
    .select()
    .single();

  if (error || !report) {
    logger.error('[ipTrust] insert report falló', { error: error?.message });
    return res.status(500).json({ success: false, error: 'persist_failed' });
  }

  await appendEvent({
    reportId: report.id,
    eventType: 'report_received',
    actor: 'reporter',
    payload: {
      right_type: input.right_type,
      right_holder: input.right_holder,
      accused_key_hash: actorKeyHash(accusedEmail),
      infringing_urls_count: input.infringing_urls.length,
      good_faith_attestation: true,
    },
  });

  await auditLog(supabaseAdmin, {
    userId: null,
    eventType: 'ip_report_received',
    ipAddress: extractIp(req),
    userAgent: req.headers['user-agent'] ?? null,
    success: true,
    additionalMetadata: { route: 'ipTrust', report_id: report.id, right_type: input.right_type },
  });

  // Auto-triage fire-and-forget: el denunciante no espera al swarm.
  // Cap diario global + kill switch dentro de runAutoTriage.
  runAutoTriage(report as Record<string, unknown>).catch((err) =>
    logger.warn('[ipTrust] auto-triage falló (no bloquea)', {
      reportId: report.id,
      error: err instanceof Error ? err.message : String(err),
    })
  );

  return res.status(201).json({
    success: true,
    report_id: report.id,
    // El token se muestra UNA vez — es la llave de seguimiento/retiro.
    tracking_token: token,
    status: 'received',
    message:
      'Reporte recibido. Guardá el token de seguimiento: permite consultar el estado y retirarlo.',
  });
});

// ─── GET /reports/:id — estado público con token ─────────────────────────────

router.get('/reports/:id', async (req: Request, res: Response) => {
  const report = await getReportOr404(String(req.params.id), res);
  if (!report) return;
  if (!tokenOk(req, report)) {
    return res.status(403).json({ success: false, error: 'invalid_token' });
  }
  return res.json({ success: true, report: publicReportView(report) });
});

// ─── POST /reports/:id/withdraw — retiro del denunciante ─────────────────────

router.post('/reports/:id/withdraw', reportLimiter, async (req: Request, res: Response) => {
  const report = await getReportOr404(String(req.params.id), res);
  if (!report) return;
  if (!tokenOk(req, report)) {
    return res.status(403).json({ success: false, error: 'invalid_token' });
  }
  if (report.status === 'taken_down' || report.status === 'dismissed') {
    return res
      .status(409)
      .json({ success: false, error: 'already_decided', status: report.status });
  }

  await supabaseAdmin
    .from('ip_reports')
    .update({ status: 'withdrawn', updated_at: new Date().toISOString() })
    .eq('id', report.id);

  await appendEvent({
    reportId: report.id,
    eventType: 'report_withdrawn',
    actor: 'reporter',
    payload: {},
  });

  return res.json({ success: true, status: 'withdrawn' });
});

// ─── POST /reports/:id/counter — contranotificación ──────────────────────────

router.post('/reports/:id/counter', counterLimiter, async (req: Request, res: Response) => {
  const report = await getReportOr404(String(req.params.id), res);
  if (!report) return;
  if (report.status === 'withdrawn' || report.status === 'dismissed') {
    return res
      .status(409)
      .json({ success: false, error: 'report_not_actionable', status: report.status });
  }

  const parsed = CounterSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: 'invalid_payload',
      details: parsed.error.flatten().fieldErrors,
    });
  }
  const input = parsed.data;

  // La contranotificación debe venir de la parte denunciada: el email
  // declarado tiene que matchear accused.email del reporte.
  const accusedEmail =
    typeof (report.accused as Record<string, unknown>)?.email === 'string'
      ? String((report.accused as Record<string, unknown>).email).toLowerCase()
      : null;
  if (!accusedEmail || accusedEmail !== input.accused_email) {
    return res.status(403).json({ success: false, error: 'not_the_accused_party' });
  }

  // ZK proof opcional: si viene, se verifica contra el core sidecar
  // (:8091 /api/v1/zkp/verify). Best-effort — nunca bloquea ni exige.
  let zkpVerified: boolean | null = null;
  if (input.zkp_proof) {
    try {
      const verify = await axios.post(
        `${CORE_SIDECAR_URL}/api/v1/zkp/verify`,
        { proof: input.zkp_proof },
        { headers: SIDECAR_HEADERS, timeout: 10000 }
      );
      zkpVerified = Boolean(verify.data?.valid ?? verify.data?.verified);
    } catch {
      zkpVerified = null; // sidecar caído: se registra como no verificable
    }
  }

  const { data: notice, error } = await supabaseAdmin
    .from('ip_counter_notices')
    .insert({
      report_id: report.id,
      accused_email: input.accused_email,
      statement: input.statement,
      evidence: input.evidence,
      zkp_proof: input.zkp_proof ?? null,
      zkp_verified: zkpVerified,
      status: 'pending',
    })
    .select()
    .single();

  if (error || !notice) {
    logger.error('[ipTrust] counter-notice insert falló', { error: error?.message });
    return res.status(500).json({ success: false, error: 'persist_failed' });
  }

  await supabaseAdmin
    .from('ip_reports')
    .update({ status: 'countered', updated_at: new Date().toISOString() })
    .eq('id', report.id);

  await appendEvent({
    reportId: report.id,
    eventType: 'counter_notice_received',
    actor: 'accused',
    payload: {
      counter_notice_id: notice.id,
      zkp_verified: zkpVerified,
      statement_hash: hashReportToken(input.statement.slice(0, 500)),
    },
  });

  return res.status(201).json({
    success: true,
    counter_notice_id: notice.id,
    status: 'countered',
    message: 'Contranotificación recibida. Será revisada por el equipo.',
  });
});

// ─── GET /score/:actorHash — trust score público ─────────────────────────────

router.get('/score/:actorHash', async (req: Request, res: Response) => {
  const actorHash = String(req.params.actorHash);
  if (!ACTOR_HASH_RE.test(actorHash)) {
    return res.status(400).json({ success: false, error: 'invalid_actor_hash' });
  }
  const score = await computeActorScore(actorHash);
  if (!score) {
    return res.json({ success: true, score: null, message: 'Sin historial de reportes' });
  }
  return res.json({ success: true, score });
});

// ─── Admin ───────────────────────────────────────────────────────────────────

router.get('/admin/reports', requireAdmin, async (req: Request, res: Response) => {
  const status = typeof req.query.status === 'string' ? req.query.status : null;
  const limit = Math.min(Math.max(parseInt(String(req.query.limit ?? '50'), 10) || 50, 1), 200);
  const offset = Math.max(parseInt(String(req.query.offset ?? '0'), 10) || 0, 0);

  let query = supabaseAdmin
    .from('ip_reports')
    .select(
      'id, status, right_type, right_holder, accused, accused_key_hash, reporter_name, reporter_email, created_at, decided_at, triage',
      { count: 'exact' }
    )
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);
  if (status) query = query.eq('status', status);

  const { data, count, error } = await query;
  if (error) {
    logger.error('[ipTrust] admin list falló', { error: error.message });
    return res.status(500).json({ success: false, error: 'list_failed' });
  }
  return res.json({ success: true, reports: data, total: count ?? 0, limit, offset });
});

router.get('/admin/reports/:id', requireAdmin, async (req: Request, res: Response) => {
  const report = await getReportOr404(String(req.params.id), res);
  if (!report) return;
  const { data: events } = await supabaseAdmin
    .from('ip_report_events')
    .select('seq, event_type, actor, payload, hash, anchor_id, anchor_hash, created_at')
    .eq('report_id', report.id)
    .order('seq', { ascending: true });
  const { data: counters } = await supabaseAdmin
    .from('ip_counter_notices')
    .select('*')
    .eq('report_id', report.id)
    .order('created_at', { ascending: false });
  return res.json({
    success: true,
    report: publicReportView(report),
    events: events ?? [],
    counter_notices: counters ?? [],
  });
});

router.get('/admin/reports/:id/evidence', requireAdmin, async (req: Request, res: Response) => {
  const pack = await buildEvidencePack(String(req.params.id));
  if (!pack) {
    return res.status(404).json({ success: false, error: 'report_not_found' });
  }
  return res.json({ success: true, evidence: pack });
});

router.post('/admin/reports/:id/triage', requireAdmin, async (req: Request, res: Response) => {
  const report = await getReportOr404(String(req.params.id), res);
  if (!report) return;
  if (report.status === 'withdrawn') {
    return res.status(409).json({ success: false, error: 'report_withdrawn' });
  }
  const deep = req.body?.deep === true;
  const result = deep ? await runDeepTriage(report) : await runAutoTriage(report);
  return res.json({ success: true, triage: result });
});

router.post('/admin/reports/:id/decision', requireAdmin, async (req: Request, res: Response) => {
  const report = await getReportOr404(String(req.params.id), res);
  if (!report) return;

  const parsed = DecisionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: 'invalid_decision' });
  }
  const { decision, note } = parsed.data;

  const statusMap: Record<string, string> = {
    taken_down: 'taken_down',
    dismissed: 'dismissed',
    countered_upheld: 'dismissed', // contranotificación aceptada → se retira el reporte
  };
  const newStatus = statusMap[decision];

  await supabaseAdmin
    .from('ip_reports')
    .update({
      status: newStatus,
      decision_note: note ?? null,
      decided_by: 'admin',
      decided_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', report.id);

  // Strike si la infracción se confirma (3 strikes = revisión admin de
  // capacidad de publicar — NUNCA baneo automático).
  let strikeApplied = false;
  if (newStatus === 'taken_down' && report.accused_key_hash) {
    const { error: strikeErr } = await supabaseAdmin.from('ip_strikes').insert({
      actor_key_hash: report.accused_key_hash,
      report_id: report.id,
      reason: note ?? 'infracción confirmada',
      created_by: 'admin',
    });
    strikeApplied = !strikeErr;
  }

  // Anclaje L1 del veredicto — best-effort, nunca bloquea la decisión.
  const pack = await buildEvidencePack(report.id);
  const anchor = await anchorOnChainAudited(
    {
      kind: 'ip_report_decision',
      ref_id: report.id,
      payload: {
        status: newStatus,
        head_hash: pack?.head_hash ?? null,
        decision,
      },
      userId: 'admin',
    },
    req
  );

  await appendEvent({
    reportId: report.id,
    eventType: 'decision',
    actor: 'admin',
    payload: { decision, note: note ?? null, strike_applied: strikeApplied },
    anchorId: anchor?.attestation?.anchor_id ?? null,
    anchorHash: anchor?.attestation?.hash ?? null,
  });

  return res.json({
    success: true,
    status: newStatus,
    strike_applied: strikeApplied,
    anchored: Boolean(anchor),
    anchor_hash: anchor?.attestation?.hash ?? null,
  });
});

router.get('/admin/anchor/:hash', requireAdmin, async (req: Request, res: Response) => {
  const result = await verifyAnchor(String(req.params.hash));
  if (!result) {
    return res.status(404).json({ success: false, error: 'anchor_not_found_or_sidecar_down' });
  }
  return res.json({ success: true, ...result });
});

export default router;
