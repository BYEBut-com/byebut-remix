/**
 * Webhook Security Middleware
 * 
 * Purpose:
 * - Timing-safe signature verification (prevent timing attacks)
 * - Replay attack prevention with timestamp + nonce validation
 * - Track and block suspicious webhook activity
 * 
 * Requirements: P1 - Webhook Security
 */

import { Request, Response, NextFunction } from 'express';
import { verifyHmacSha256 } from '../utils/cryptoUtils.js';
import { addTimingDelay } from '../utils/cryptoUtils.js';
import { storeNonce, hasNonce } from '../utils/nonceCache.js';
import { storeWebhookNonce, checkWebhookNonce } from '../utils/redis.js';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env['SUPABASE_URL']!;
const supabaseServiceKey = process.env['SUPABASE_SERVICE_ROLE_KEY']!;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

// Webhook secrets by provider
const WEBHOOK_SECRETS: Record<string, string> = {
  mercadopago: process.env.MERCADOPAGO_WEBHOOK_SECRET || '',
  stripe: process.env.STRIPE_WEBHOOK_SECRET || '',
};

// Timestamp validation window (5 minutes)
const TIMESTAMP_WINDOW_MS = 5 * 60 * 1000;

interface WebhookRequest extends Request {
  rawBody?: string;
  webhookProvider?: string;
  webhookTimestamp?: number;
  webhookNonce?: string;
}

/**
 * Middleware: Verify webhook signature (timing-safe)
 */
export async function verifyWebhookSignature(provider: string) {
  return async (req: WebhookRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const secret = WEBHOOK_SECRETS[provider];

      if (!secret) {
        console.error(`[Webhook] ❌ No secret configured for provider: ${provider}`);
        res.status(500).json({
          success: false,
          error: 'Webhook not configured',
        });
        return;
      }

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
      const isValid = verifyHmacSha256(secret, rawBody, signature);

      // Add random delay regardless of result (prevent timing attacks)
      await addTimingDelay(20, 100);

      if (!isValid) {
        console.error(`[Webhook] ❌ Invalid signature for ${provider}`);

        // Log security event
        await supabase.from('audit_log').insert({
          event_type: 'webhook_signature_invalid',
          event_timestamp: new Date().toISOString(),
          actor_type: 'external',
          resource_type: 'webhook',
          action: 'signature_verification_failed',
          additional_metadata: {
            provider,
            ip_address: (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.ip,
          },
        });

        res.status(401).json({
          success: false,
          error: 'Invalid webhook signature',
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
    const timestampMs = timestamp * 1000; // Convert to milliseconds
    const age = Math.abs(now - timestampMs);

    // Validate timestamp is within window (5 minutes)
    if (age > TIMESTAMP_WINDOW_MS) {
      const ageMinutes = Math.floor(age / 60000);
      console.warn(`[Webhook] ⏱️  Timestamp too old for ${provider}: ${ageMinutes} minutes`);

      // Log security event
      await supabase.from('audit_log').insert({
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

    // Generate nonce from request (signature + timestamp)
    const signature = getSignatureFromHeaders(req, provider);
    const nonce = generateNonce(signature, timestamp);

    // Check if nonce exists in cache (Redis or in-memory LRU)
    const isDuplicate = await checkWebhookNonce(provider, nonce);

    if (isDuplicate) {
      console.warn(`[Webhook] 🔄 Duplicate webhook detected for ${provider}: ${nonce}`);

      // Log security event
      await supabase.from('audit_log').insert({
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
      return req.headers['x-signature'] as string || '';
    
    case 'stripe':
      return req.headers['stripe-signature'] as string || '';
    
    default:
      return req.headers['x-webhook-signature'] as string || '';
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
      // MercadoPago sends timestamp in x-request-id or body
      const timestamp = req.headers['x-timestamp'] as string;
      return timestamp ? parseInt(timestamp, 10) : null;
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
 * Generate nonce from signature and timestamp
 */
function generateNonce(signature: string, timestamp: number): string {
  // Use first 32 chars of signature + timestamp as nonce
  const signaturePrefix = signature.substring(0, 32);
  return `${signaturePrefix}:${timestamp}`;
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
export function validateWebhookSecurity(options: {
  maxTimestampAgeSeconds?: number;
  secret?: string;
  clockSkewToleranceSeconds?: number;
  redis?: any;
} = {}) {
  return async (req: Request, res: Response, next: NextFunction) => {
    // Run all three validations in sequence
    const middlewares = [
      verifyWebhookSignature('mercadopago'),
      validateWebhookTimestamp,
      preventReplayAttack,
    ];

    let index = 0;
    const runMiddleware = async (): Promise<void> => {
      if (index >= middlewares.length) {
        return;
      }

      const middleware = middlewares[index++];
      const nextHandler = () => runMiddleware();

      try {
        await (middleware as any)(req, res, nextHandler);
      } catch (error) {
        console.error('[Webhook] Error in validation middleware:', error);
        res.status(500).json({
          success: false,
          error: 'Webhook validation error',
        });
      }
    };

    await runMiddleware();
  };
}
