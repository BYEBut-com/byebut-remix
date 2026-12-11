/**
 * Market Reports — informes de mercado verificables (BYEGlyph attestations).
 *
 *   POST /api/v1/market-reports          — generar informe (admin JWT o API key)
 *   GET  /api/v1/market-reports          — índice público de informes recientes
 *   GET  /api/v1/market-reports/:id      — JSON del informe (público)
 *   GET  /api/v1/market-reports/:id/html — HTML standalone (público)
 *
 * Billing: con API key se cobra 1 crédito por claim atestiguado
 * (mínimo 1) vía consume_api_key_credits. El path admin (JWT) es interno y no cobra.
 *
 * El informe es el envoltorio; el producto es la verificabilidad:
 * cada claim lleva un BYEGlyph `attestation` resoluble en /g/<glyph>.
 */

import express, { Request, Response } from 'express';
import { requireAdmin } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { userRateLimiter } from '../middleware/rateLimiter.js';
import {
  generateMarketReport,
  getMarketReport,
  listMarketReports,
} from '../services/marketReportService.js';
import {
  validateApiKey,
  consumeApiKeyCredits,
  getApiKeyCreditBalance,
} from '../services/apiKeys.js';

const router = express.Router();

/** Créditos cobrados por informe generado vía API key: 1 por claim (mín. 1). */
const CREDITS_PER_CLAIM = 1;

/** Auth dual: admin JWT interno O API key de organización (billing). */
async function requireReportAuth(
  req: Request,
  res: Response
): Promise<{
  organizationId?: string;
  apiKeyId?: string;
  apiKeyRaw?: string;
  isApiKey: boolean;
} | null> {
  const apiKey = req.headers['x-api-key'];
  if (typeof apiKey === 'string' && apiKey.length > 0) {
    const validation = await validateApiKey(apiKey);
    if (!validation.valid) {
      res.status(401).json({ error: 'invalid_api_key' });
      return null;
    }
    return {
      organizationId: validation.organizationId,
      apiKeyId: validation.apiKeyId,
      apiKeyRaw: apiKey,
      isApiKey: true,
    };
  }

  // Path admin: delega en requireAdmin (JWT o bypass dev).
  return new Promise((resolve) => {
    requireAdmin(req, res, (err?: unknown) => {
      if (err || res.headersSent) return resolve(null);
      resolve({ isApiKey: false });
    });
  });
}

router.post(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const auth = await requireReportAuth(req, res);
    if (!auth) return;

    const topic = String(req.body?.topic || '');
    const depth = req.body?.depth === 'deep' ? 'deep' : 'fast';
    const synthesize = req.body?.synthesize === true;
    const vertical = req.body?.vertical ? String(req.body.vertical) : undefined;

    // Pre-gate de créditos (barato): si la key tiene límite y está agotado,
    // rechazamos ANTES de gastar el research + emisión de glyphs.
    if (auth.isApiKey && auth.apiKeyRaw) {
      const balance = await getApiKeyCreditBalance(auth.apiKeyRaw);
      if (
        balance &&
        balance.monthlyCreditLimit !== null &&
        balance.creditsUsedThisMonth >= balance.monthlyCreditLimit
      ) {
        return res.status(402).json({
          error: 'insufficient_credits',
          reason: 'credits_exceeded',
          credits_required: 1,
          credits_used: balance.creditsUsedThisMonth,
          credit_limit: balance.monthlyCreditLimit,
        });
      }
    }

    try {
      const report = await generateMarketReport({
        topic,
        depth,
        synthesize,
        vertical,
        organizationId: auth.organizationId,
        apiKeyId: auth.apiKeyId,
      });

      // Billing: cobra créditos solo en path API key. 1 por claim, mín. 1.
      let creditsUsed: number | null = null;
      if (auth.isApiKey && auth.apiKeyRaw) {
        const credits = Math.max(1, report.claims_count * CREDITS_PER_CLAIM);
        const charge = await consumeApiKeyCredits(auth.apiKeyRaw, credits);
        if (!charge.ok) {
          return res.status(402).json({
            error: 'insufficient_credits',
            reason: charge.reason,
            credits_required: credits,
            credits_used: charge.creditsUsed,
            credit_limit: charge.creditLimit,
            usage_resets_at: charge.usageResetsAt,
          });
        }
        creditsUsed = credits;
      }

      return res.status(201).json({
        report_id: report.report_id,
        topic: report.topic,
        vertical: report.vertical,
        claims_count: report.claims_count,
        sources_retrieved: report.sources_retrieved,
        credits_used: creditsUsed,
        html_url: `/api/v1/market-reports/${report.report_id}/html`,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'generation_failed';
      const status =
        msg === 'research_returned_no_claims' ? 422 : msg.includes('topic') ? 400 : 502;
      return res.status(status).json({ error: msg });
    }
  })
);

router.get(
  '/',
  userRateLimiter,
  asyncHandler(async (_req: Request, res: Response) => {
    const reports = await listMarketReports(50);
    return res.json({ reports, count: reports.length });
  })
);

router.get(
  '/:id/html',
  userRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const report = await getMarketReport(String(req.params.id || ''));
    if (!report) return res.status(404).json({ error: 'report_not_found' });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(report.html);
  })
);

router.get(
  '/:id',
  userRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const report = await getMarketReport(String(req.params.id || ''));
    if (!report) return res.status(404).json({ error: 'report_not_found' });
    return res.json(report);
  })
);

export default router;
