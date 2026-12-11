/**
 * Glyph routes — credenciales visuales densas (BYEGlyph).
 *
 *   POST /api/v1/glyphs/issue     — emitir glifo (admin / x-glyph-key)
 *   POST /api/v1/glyphs/verify    — verificar string glifo (público, rate-limited)
 *   POST /api/v1/glyphs/consume   — quemar glifo single-use (admin / x-glyph-key / scope match)
 *   POST /api/v1/glyphs/payload   — materializar capa 2 (verifica glifo primero)
 *   GET  /api/v1/glyphs/pubkey    — clave pública del emisor (verificación externa)
 *   GET  /api/v1/glyphs/:id       — metadata pública (sin payload ni firma)
 *
 * Autorización:
 *  - issue/consume: requireAdmin, o header `x-glyph-key` igual a
 *    GLYPH_ISSUE_KEY / GLYPH_CONSUME_KEY (servicios internos sin JWT).
 *  - verify/payload/meta/pubkey: públicos con rate limit — un glifo es
 *    autoverificable; exponer verify no filtra nada que el string no tenga.
 */

import express, { Request, Response } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { requireAdmin } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { userRateLimiter } from '../middleware/rateLimiter.js';
import {
  issueGlyph,
  issueRotatingGlyph,
  verifyGlyph,
  consumeGlyph,
  getPayload,
  getGlyphMeta,
  getGlyphIssuer,
  listTrustedIssuers,
  type GlyphKind,
} from '../services/glyphService.js';

const router = express.Router();

const KINDS = new Set<GlyphKind>([
  'delegation',
  'credential',
  'attestation',
  'payment_auth',
  'presence',
]);

function keyMatches(headerValue: string | undefined, envName: string): boolean {
  const expected = process.env[envName] || '';
  if (!expected || !headerValue) return false;
  const a = Buffer.from(headerValue);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Admin JWT o service key para endpoints de emisión/consumo. */
function requireIssuer(req: Request, res: Response, next: express.NextFunction) {
  const serviceKeyOk =
    keyMatches(req.headers['x-glyph-key'] as string | undefined, 'GLYPH_ISSUE_KEY') ||
    keyMatches(req.headers['x-glyph-key'] as string | undefined, 'GLYPH_CONSUME_KEY');
  if (serviceKeyOk) return next();
  return requireAdmin(req, res, next);
}

function requireConsumer(req: Request, res: Response, next: express.NextFunction) {
  const serviceKeyOk = keyMatches(
    req.headers['x-glyph-key'] as string | undefined,
    'GLYPH_CONSUME_KEY'
  );
  if (serviceKeyOk) return next();
  return requireAdmin(req, res, next);
}

const GLYPH_RE = /^BYG1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

// ── emisión ────────────────────────────────────────────────────────
router.post(
  '/issue',
  requireIssuer,
  asyncHandler(async (req: Request, res: Response) => {
    const { kind, scope, summary, payload, ttl_seconds, single_use, chain_prev } = req.body ?? {};
    if (!KINDS.has(kind)) {
      return res.status(400).json({
        error: `kind must be one of ${[...KINDS].join(',')}`,
      });
    }
    if (typeof scope !== 'string' || !scope.trim() || scope.length > 200) {
      return res.status(400).json({ error: 'scope required (<=200 chars)' });
    }
    const ttl = ttl_seconds === undefined ? undefined : Number(ttl_seconds);
    if (ttl !== undefined && (!Number.isFinite(ttl) || ttl < 0 || ttl > 30 * 24 * 3600)) {
      return res.status(400).json({ error: 'ttl_seconds out of range (0..2592000)' });
    }
    const { glyph, claims } = await issueGlyph({
      kind,
      scope: scope.trim(),
      summary: typeof summary === 'string' ? summary : undefined,
      payload,
      ttlSeconds: ttl,
      singleUse: typeof single_use === 'boolean' ? single_use : undefined,
      chainPrev: typeof chain_prev === 'string' ? chain_prev : undefined,
    });
    return res.status(201).json({ glyph, claims });
  })
);

// ── verificación (pública) ─────────────────────────────────────────
router.post(
  '/verify',
  userRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const glyph = req.body?.glyph;
    if (typeof glyph !== 'string' || glyph.length > 8192 || !GLYPH_RE.test(glyph)) {
      return res.status(400).json({ valid: false, reason: 'bad_glyph_format' });
    }
    const result = await verifyGlyph(glyph);
    return res.json(result);
  })
);

// ── consumo single-use ─────────────────────────────────────────────
router.post(
  '/consume',
  requireConsumer,
  asyncHandler(async (req: Request, res: Response) => {
    const glyph = req.body?.glyph;
    if (typeof glyph !== 'string' || glyph.length > 8192 || !GLYPH_RE.test(glyph)) {
      return res.status(400).json({ consumed: false, reason: 'bad_glyph_format' });
    }
    const actor =
      (req.body?.actor as string | undefined) ??
      (req.headers['x-glyph-actor'] as string | undefined) ??
      null;
    const result = await consumeGlyph(glyph, actor ?? undefined);
    if (!result.consumed) {
      const status = result.reason === 'already_consumed' ? 409 : 403;
      return res.status(status).json(result);
    }
    return res.json(result);
  })
);

// ── capa 2 (payload remoto) ────────────────────────────────────────
router.post(
  '/payload',
  userRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const glyph = req.body?.glyph;
    if (typeof glyph !== 'string' || glyph.length > 8192 || !GLYPH_RE.test(glyph)) {
      return res.status(400).json({ error: 'bad_glyph_format' });
    }
    const v = await verifyGlyph(glyph);
    if (!v.usable || !v.claims) {
      return res.status(403).json({ error: v.reason ?? 'invalid_glyph' });
    }
    if (v.claims.p !== undefined) {
      return res.json({ payload: v.claims.p, inline: true });
    }
    if (v.claims.pr === 'store') {
      const payload = await getPayload(v.claims.id);
      if (payload === null) {
        return res.status(404).json({ error: 'payload_expired_or_missing' });
      }
      return res.json({ payload, inline: false });
    }
    return res.json({ payload: null });
  })
);

// ── rotación por ventana (TOTP asimétrico + cadena cp) ─────────────
// GET /api/v1/glyphs/rotating/current?scope=X&window=30&kind=credential
// Emite el glifo vigente para la ventana actual; cada emisión encadena
// al head previo del scope. Solo emisores (admin/service key).
router.get(
  '/rotating/current',
  requireIssuer,
  asyncHandler(async (req: Request, res: Response) => {
    const scope = String(req.query.scope || '');
    if (!scope || scope.length > 200) {
      return res.status(400).json({ error: 'scope query param required (<=200 chars)' });
    }
    const windowSecs = Math.min(Math.max(Number(req.query.window) || 30, 5), 300);
    const kindParam = String(req.query.kind || 'credential');
    if (!KINDS.has(kindParam as GlyphKind)) {
      return res.status(400).json({ error: `kind must be one of ${[...KINDS].join(',')}` });
    }
    const { glyph, claims, windowStart, windowEnd } = await issueRotatingGlyph({
      scope,
      kind: kindParam as GlyphKind,
      windowSecs,
      summary: typeof req.query.summary === 'string' ? req.query.summary : undefined,
      singleUse: req.query.su === 'true' ? true : undefined,
    });
    return res.json({ glyph, claims, window_start: windowStart, window_end: windowEnd });
  })
);

// ── clave pública del emisor (verificación externa / frontend) ────
router.get('/pubkey', (_req: Request, res: Response) => {
  const issuer = getGlyphIssuer();
  res.json({ node_id: issuer.nodeId, public_key_pem: issuer.publicKeyPem, prefix: 'BYG1' });
});

// ── directorio de emisores confiables (descubrimiento para terceros) ──
router.get('/issuers', (_req: Request, res: Response) => {
  res.json({ prefix: 'BYG1', issuers: listTrustedIssuers() });
});

// ── metadata pública por id ────────────────────────────────────────
router.get(
  '/:id',
  userRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    if (!/^[0-9a-f]{32}$/.test(id)) {
      return res.status(400).json({ error: 'bad_glyph_id' });
    }
    const meta = await getGlyphMeta(id);
    if (!meta) {
      return res.status(404).json({ error: 'glyph_not_found' });
    }
    return res.json(meta);
  })
);

export default router;
