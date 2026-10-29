/**
 * Webhook Security Middleware
 *
 * Purpose:
 * - Timing-safe signature verification (prevent timing attacks)
 * - Replay attack prevention with timestamp + nonce validation
 * - Track and block suspicious webhook activity
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 *
 * Requirements: P1 - Webhook Security
 */

import { Request, Response, NextFunction } from 'express';
import { verifyHmacSha256 } from '../utils/cryptoUtils.js';
import { addTimingDelay } from '../utils/cryptoUtils.js';
import { storeNonce, hasNonce } from '../utils/nonceCache.js';
import { storeWebhookNonce, checkWebhookNonce } from '../utils/redis.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { verifyWebhookSignature as verifyMpSignature } from '../services/mercadoPago.js';

// Constants
const MERCADOPAGO_SECRET_ENV = 'MERCADOPAGO_WEBHOOK_SECRET';
const STRIPE_SECRET_ENV = 'STRIPE_WEBHOOK_SECRET';
const TIMESTAMP_WINDOW_MS = 5 * 60 * 1000;
const PRODUCTION_ENV = 'production';

const WEBHOOK_SECRETS: Record<string, string> = {
  mercadopago: process.env[MERCADOPAGO_SECRET_ENV] || '',
  stripe: process.env[STRIPE_SECRET_ENV] || '',
};

interface WebhookRequest extends Request {
  rawBody?: string;
  webhookProvider?: string;
  webhookTimestamp?: number;
  webhookNonce?: string;
}

/**
 * Middleware: Verify webhook signature (timing-safe)
 */
export function verifyWebhookSignature(provider: string) {
  return async (req: WebhookRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const secret = WEBHOOK_SECRETS[provider] || process.env[MERCADOPAGO_SECRET_ENV] || '';

      if (!secret && process.env.NODE_ENV === PRODUCTION_ENV) {
        console.error(`[Webhook] ❌ No secret configured for provider: ${provider}`);
        res.status(500).json({
          success: false,
          error: 'Webhook not configured',
        });
        return;
      }

      let isValid = false;
      let reason: string | undefined;

      if (provider === 'mercadopago') {
        const xSignatureHeader = (req.headers['x-signature'] as string) || '';
        const xRequestIdHeader = (req.headers['x-request-id'] as string) || '';
        const dataId =
          (req.query?.['data.id'] as string) ||
          (req.body?.data?.id as string) ||
          (req.body?.id as string) ||
          (typeof req.body?.resource === 'string' ? req.body.resource.split('/').pop() : '') ||
          '';

        const verification = verifyMpSignature({
          xSignatureHeader,
          xRequestIdHeader,
          dataId,
          secret,
        });
        isValid = verification.isValid;
        reason = verification.reason;
      } else {
        // Get signature from headers (provider-specific)
        const signature = getSignatureFromHeaders(req, provider);

        if (!signature) {
          console.warn(`[Webhook] ⚠️  Missing signature for ${provider}`);
          res.status(400).json({
            success: false,
            error: 'Missing webhook signature',
          });
          return;
        }

        // Get raw body (must be preserved by body parser)
        const rawBody = req.rawBody || JSON.stringify(req.body);

        // Verify signature (timing-safe HMAC comparison)
        isValid = verifyHmacSha256(secret, rawBody, signature);
      }

      // Add random delay regardless of result (prevent timing attacks)
      await addTimingDelay(20, 100);

      if (!isValid) {
        console.error(`[Webhook] ❌ Invalid signature for ${provider}:`, reason);

        // Log security event
        try {
          await supabaseAdmin.from('audit_log').insert({
            event_type: 'webhook_signature_invalid',
            event_timestamp: new Date().toISOString(),
            actor_type: 'external',
            resource_type: 'webhook',
            action: 'signature_verification_failed',
            additional_metadata: {
              provider,
              reason,
              ip_address: (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip,
            },
          });
        } catch (auditErr) {
          console.warn('[Webhook] Audit log write failed:', auditErr);
        }

        res.status(401).json({
          success: false,
          error: 'Invalid webhook signature',
          reason: reason || 'SIGNATURE_MISMATCH',
        });
        return;
      }

      console.log(`[Webhook] ✅ Valid signature for ${provider}`);
      req.webhookProvider = provider;
      next();
    } catch (error: any) {
      console.error('[Webhook] ❌ Signature verification error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error',
      });
    }
  };
}

/**
 * Middleware: Validate webhook timestamp (prevent replay attacks)
 */
export async function validateWebhookTimestamp(
  req: WebhookRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const provider = req.webhookProvider || 'unknown';

    // Extract timestamp from signature header or body
    const timestamp = extractTimestamp(req, provider);

    if (!timestamp) {
      console.warn(`[Webhook] ⚠️  Missing timestamp for ${provider}`);
      res.status(400).json({
        success: false,
        error: 'Missing webhook timestamp',
      });
      return;
    }

    const now = Date.now();
    // Convert to milliseconds if given in seconds
    const timestampMs = timestamp < 100000000000 ? timestamp * 1000 : timestamp;
    const age = Math.abs(now - timestampMs);

    // Validate timestamp is within window (5 minutes)
    if (age > TIMESTAMP_WINDOW_MS) {
      const ageMinutes = Math.floor(age / 60000);
      console.warn(`[Webhook] ⏱️  Timestamp too old for ${provider}: ${ageMinutes} minutes`);

      // Log security event
      try {
        await supabaseAdmin.from('audit_log').insert({
          event_type: 'webhook_timestamp_invalid',
          event_timestamp: new Date().toISOString(),
          actor_type: 'external',
          resource_type: 'webhook',
          action: 'timestamp_validation_failed',
          additional_metadata: {
            provider,
            timestamp,
            age_ms: age,
            age_minutes: ageMinutes,
          },
        });
      } catch (auditErr) {
        console.warn('[Webhook] Audit log write failed:', auditErr);
      }

      res.status(400).json({
        success: false,
        error: 'Webhook timestamp too old or in future',
        details: `Timestamp age: ${ageMinutes} minutes (max: 5 minutes)`,
      });
      return;
    }

    console.log(`[Webhook] ✅ Valid timestamp for ${provider} (age: ${Math.floor(age / 1000)}s)`);
    req.webhookTimestamp = timestamp;
    next();
  } catch (error: any) {
    console.error('[Webhook] ❌ Timestamp validation error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
}

/**
 * Middleware: Detect and prevent replay attacks using nonces
 */
export async function preventReplayAttack(
  req: WebhookRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const provider = req.webhookProvider || 'unknown';
    const timestamp = req.webhookTimestamp || Date.now();

    // Generate nonce from request (signature + timestamp + id)
    const signature = getSignatureFromHeaders(req, provider);
    const nonce = generateNonce(signature, timestamp, req);

    // Check if nonce exists in cache (Redis or in-memory LRU)
    const isDuplicate = await checkWebhookNonce(provider, nonce);

    if (isDuplicate) {
      console.warn(`[Webhook] 🔄 Duplicate webhook detected for ${provider}: ${nonce}`);

      // Log security event
      try {
        await supabaseAdmin.from('audit_log').insert({
          event_type: 'webhook_replay_detected',
          event_timestamp: new Date().toISOString(),
          actor_type: 'external',
          resource_type: 'webhook',
          action: 'replay_attack_prevented',
          additional_metadata: {
            provider,
            nonce_hash: nonce.substring(0, 16),
            timestamp,
          },
        });
      } catch (auditErr) {
        console.warn('[Webhook] Audit log write failed:', auditErr);
      }

      res.status(409).json({
        success: false,
        error: 'Duplicate webhook',
        details: 'This webhook has already been processed',
      });
      return;
    }

    // Store nonce in cache (15 minutes TTL)
    await storeWebhookNonce(provider, nonce, 15 * 60);

    // Also store in LRU cache for fast local lookups
    storeNonce(provider, nonce, { timestamp });

    console.log(`[Webhook] ✅ New webhook for ${provider}, nonce stored`);
    req.webhookNonce = nonce;
    next();
  } catch (error: any) {
    console.error('[Webhook] ❌ Replay prevention error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
}

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Extract signature from headers based on provider
 */
function getSignatureFromHeaders(req: Request, provider: string): string {
  switch (provider) {
    case 'mercadopago':
      return (req.headers['x-signature'] as string) || '';

    case 'stripe':
      return (req.headers['stripe-signature'] as string) || '';

    default:
      return (req.headers['x-webhook-signature'] as string) || '';
  }
}

/**
 * Extract timestamp from headers or signature
 */
function extractTimestamp(req: Request, provider: string): number | null {
  switch (provider) {
    case 'stripe': {
      // Stripe signature format: t=timestamp,v1=signature
      const signature = req.headers['stripe-signature'] as string;
      const match = signature?.match(/t=(\d+)/);
      return match?.[1] ? parseInt(match[1], 10) : null;
    }

    case 'mercadopago': {
      // MercadoPago sends timestamp in x-signature (ts=...) or x-timestamp or body
      const signature = req.headers['x-signature'] as string;
      const match = signature?.match(/ts=(\d+)/);
      if (match?.[1]) return parseInt(match[1], 10);
      const timestamp = req.headers['x-timestamp'] as string;
      if (timestamp) return parseInt(timestamp, 10);
      const bodyTs =
        req.body?.timestamp ||
        (req.body?.receivedAt ? new Date(req.body.receivedAt).getTime() : null);
      if (typeof bodyTs === 'number') return bodyTs;
      if (typeof bodyTs === 'string') return parseInt(bodyTs, 10) || null;
      return Date.now();
    }

    default: {
      // Generic: look for x-timestamp header or body.timestamp
      const headerTimestamp = req.headers['x-timestamp'] as string;
      if (headerTimestamp) {
        return parseInt(headerTimestamp, 10);
      }

      const bodyTimestamp = (req.body as { timestamp?: string | number | null })?.timestamp;
      return bodyTimestamp ? parseInt(String(bodyTimestamp), 10) : null;
    }
  }
}

/**
 * Generate nonce from signature, timestamp and request data
 */
function generateNonce(signature: string, timestamp: number, req?: Request): string {
  if (signature) {
    const signaturePrefix = signature.substring(0, 32);
    return `${signaturePrefix}:${timestamp}`;
  }
  const eventId = req?.body?.id || req?.headers?.['x-request-id'] || req?.body?.data?.id || 'event';
  return `${eventId}:${timestamp}`;
}

export default {
  verifyWebhookSignature,
  validateWebhookTimestamp,
  preventReplayAttack,
};

/**
 * Composite middleware for complete webhook validation
 * Combines signature, timestamp, and replay attack prevention
 */
export function validateWebhookSecurity(
  options: {
    maxTimestampAgeSeconds?: number;
    secret?: string;
    clockSkewToleranceSeconds?: number;
    redis?: any;
  } = {}
) {
  return (req: Request, res: Response, next: NextFunction) => {
    const middlewares: Array<(req: Request, res: Response, next: NextFunction) => void> = [
      verifyWebhookSignature('mercadopago'),
      validateWebhookTimestamp,
      preventReplayAttack,
    ];

    let index = 0;
    const runMiddleware = (error?: unknown): void => {
      if (error) {
        next(error);
        return;
      }

      const middleware = middlewares[index++];
      if (!middleware) {
        next();
        return;
      }

      middleware(req, res, runMiddleware);
    };

    runMiddleware();
  };
}
