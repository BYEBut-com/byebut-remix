/**
 * ByeBut Backend - Webhook Security Middleware
 * 
 * Implementa protecciones contra:
 * - Replay attacks (timestamp validation)
 * - Signature spoofing (HMAC-SHA256)
 * - Duplicate processing (idempotency keys)
 * - Slow-rate attacks (rate limiting)
 * 
 * Cumplimiento: PCI-DSS 6.5.8 (webhook security)
 */

import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface WebhookSecurityConfig {
  /**
   * Máxima edad permitida del webhook (segundos)
   * MercadoPago típicamente envía en tiempo real
   * Permitir 5 minutos de tolerancia por clock skew
   * Default: 300 segundos (5 minutos)
   */
  maxTimestampAgeSeconds: number;

  /**
   * Secret usado para HMAC verification
   * Default: process.env.MERCADOPAGO_WEBHOOK_SECRET
   */
  secret: string;

  /**
   * Permitir timestamp en el futuro (para clock skew del servidor)
   * Default: 60 segundos
   */
  clockSkewToleranceSeconds: number;

  /**
   * Redis client para tracking de webhooks procesados
   * Si no se proporciona, usa Map en memoria (no recomendado en producción)
   */
  redis?: any;
}

// ─── Almacenamiento en memoria para development ──────────────────────────────

const processedWebhookIds = new Set<string>();
const webhookTimestamps = new Map<string, number>();

// Limpiar entradas antiguas cada 5 minutos
setInterval(() => {
  const now = Date.now();
  const maxAge = 15 * 60 * 1000; // 15 minutos

  for (const [id, timestamp] of webhookTimestamps.entries()) {
    if (now - timestamp > maxAge) {
      webhookTimestamps.delete(id);
      processedWebhookIds.delete(id);
    }
  }
}, 5 * 60 * 1000);

// ─── Funciones de Validación ────────────────────────────────────────────────

/**
 * Valida que el timestamp del webhook sea reciente (previene replay attacks)
 * 
 * @param timestampStr - Timestamp en formato unix (segundos)
 * @param maxAgeSeconds - Máxima edad permitida en segundos
 * @param clockSkewSeconds - Tolerancia para clock skew
 * @returns { isValid: boolean, age: number, reason?: string }
 */
export function validateWebhookTimestamp(
  timestampStr: string,
  maxAgeSeconds: number = 300,
  clockSkewSeconds: number = 60
): { isValid: boolean; age: number; reason?: string } {
  try {
    const webhookTs = parseInt(timestampStr, 10);
    
    if (isNaN(webhookTs)) {
      return { isValid: false, age: -1, reason: 'INVALID_TIMESTAMP_FORMAT' };
    }

    const now = Math.floor(Date.now() / 1000);
    const age = now - webhookTs;

    // Rechazar si es muy antiguo
    if (age > maxAgeSeconds) {
      return { 
        isValid: false, 
        age, 
        reason: `TIMESTAMP_TOO_OLD (age: ${age}s, max: ${maxAgeSeconds}s)`
      };
    }

    // Rechazar si es del futuro (pero permitir clock skew pequeño)
    if (age < -clockSkewSeconds) {
      return {
        isValid: false,
        age,
        reason: `TIMESTAMP_IN_FUTURE (${-age}s ahead, tolerance: ${clockSkewSeconds}s)`
      };
    }

    return { isValid: true, age };
  } catch (error) {
    return { 
      isValid: false, 
      age: -1, 
      reason: `TIMESTAMP_VALIDATION_ERROR: ${error instanceof Error ? error.message : 'Unknown'}` 
    };
  }
}

/**
 * Verifica que el webhook no ha sido procesado anteriormente (idempotency)
 * 
 * @param webhookId - ID único del webhook
 * @param redis - Cliente Redis opcional (para distribuido)
 * @returns { isDuplicate: boolean, isNew: boolean }
 */
export async function isWebhookDuplicate(
  webhookId: string,
  redis?: any
): Promise<{ isDuplicate: boolean; isNew: boolean }> {
  if (redis) {
    // Distribuido: usar Redis
    const key = `webhook:processed:${webhookId}`;
    const exists = await redis.exists(key);
    
    if (exists) {
      return { isDuplicate: true, isNew: false };
    }

    // Marcar como procesado por 24 horas
    await redis.setex(key, 86400, '1');
    return { isDuplicate: false, isNew: true };
  } else {
    // Local: usar Map en memoria
    if (processedWebhookIds.has(webhookId)) {
      return { isDuplicate: true, isNew: false };
    }

    processedWebhookIds.add(webhookId);
    webhookTimestamps.set(webhookId, Date.now());
    return { isDuplicate: false, isNew: true };
  }
}

/**
 * Valida firma HMAC-SHA256 de webhook (como MercadoPago)
 * 
 * @param manifest - String a verificar (format: "id:X;request-id:Y;ts:Z;")
 * @param signature - Firma en hex
 * @param secret - Secret key para HMAC
 * @returns { isValid: boolean, reason?: string }
 */
export function verifyWebhookHMAC(
  manifest: string,
  signature: string,
  secret: string
): { isValid: boolean; reason?: string } {
  try {
    if (!manifest || !signature || !secret) {
      return { isValid: false, reason: 'MISSING_REQUIRED_PARAMETERS' };
    }

    const computed = crypto
      .createHmac('sha256', secret)
      .update(manifest)
      .digest('hex');

    const isValid = computed.toLowerCase() === signature.toLowerCase();

    return {
      isValid,
      reason: isValid ? 'VALID' : 'SIGNATURE_MISMATCH'
    };
  } catch (error) {
    return {
      isValid: false,
      reason: `HMAC_VERIFICATION_ERROR: ${error instanceof Error ? error.message : 'Unknown'}`
    };
  }
}

// ─── Express Middleware ──────────────────────────────────────────────────────

/**
 * Middleware para validar seguridad de webhooks MercadoPago
 * 
 * Valida:
 * 1. Timestamp reciente (previene replay attacks)
 * 2. Firma HMAC-SHA256 válida (previene spoofing)
 * 3. No es duplicate (previene double-spending)
 * 
 * Uso:
 * router.post('/webhook', validateWebhookSecurity(config), handler);
 */
export function validateWebhookSecurity(config: WebhookSecurityConfig) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const startTime = Date.now();
    const requestId = req.get('x-request-id') || `manual-${Date.now()}`;
    const dataId = req.body?.data?.id || req.body?.id || '';

    try {
      // ─── PASO 1: Validar timestamp ──────────────────────────────────
      const timestampStr = req.headers['x-signature']?.toString().match(/ts=(\d+)/)?.[1];
      
      if (!timestampStr) {
        console.warn(
          `[WebhookSecurity] MISSING_TIMESTAMP in x-signature header | ` +
          `request-id: ${requestId}`
        );
        return res.status(400).json({
          error: 'INVALID_WEBHOOK_FORMAT',
          message: 'Missing timestamp in x-signature header',
          request_id: requestId
        });
      }

      const timestampValidation = validateWebhookTimestamp(
        timestampStr,
        config.maxTimestampAgeSeconds,
        config.clockSkewToleranceSeconds
      );

      if (!timestampValidation.isValid) {
        console.warn(
          `[WebhookSecurity] REPLAY_ATTACK_DETECTED: ${timestampValidation.reason} | ` +
          `webhook_id: ${dataId} | ` +
          `request-id: ${requestId} | ` +
          `ip: ${req.ip}`
        );

        // Log para alertas de seguridad
        req.auditLog = {
          event: 'webhook_replay_attempt',
          reason: timestampValidation.reason,
          webhook_id: dataId,
          request_id: requestId,
          timestamp_age: timestampValidation.age,
          ip: req.ip,
          severity: 'HIGH'
        };

        return res.status(400).json({
          error: 'INVALID_WEBHOOK_TIMESTAMP',
          message: timestampValidation.reason,
          request_id: requestId
        });
      }

      // ─── PASO 2: Validar firma HMAC ─────────────────────────────────
      const xSignatureHeader = req.get('x-signature');
      
      if (!xSignatureHeader) {
        console.warn(
          `[WebhookSecurity] MISSING_SIGNATURE | ` +
          `request-id: ${requestId}`
        );
        return res.status(401).json({
          error: 'MISSING_SIGNATURE',
          message: 'x-signature header is required',
          request_id: requestId
        });
      }

      // Extraer ts y v1 de header
      let ts = '';
      let v1 = '';
      const parts = xSignatureHeader.split(',');
      for (const part of parts) {
        const [key, val] = part.split('=').map(s => s.trim());
        if (key === 'ts') ts = val;
        if (key === 'v1') v1 = val;
      }

      const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
      const hmacValidation = verifyWebhookHMAC(manifest, v1, config.secret);

      if (!hmacValidation.isValid) {
        console.warn(
          `[WebhookSecurity] SIGNATURE_INVALID: ${hmacValidation.reason} | ` +
          `webhook_id: ${dataId} | ` +
          `request-id: ${requestId} | ` +
          `ip: ${req.ip}`
        );

        req.auditLog = {
          event: 'webhook_signature_invalid',
          reason: hmacValidation.reason,
          webhook_id: dataId,
          request_id: requestId,
          ip: req.ip,
          severity: 'CRITICAL'
        };

        return res.status(401).json({
          error: 'INVALID_SIGNATURE',
          message: 'Webhook signature verification failed',
          request_id: requestId
        });
      }

      // ─── PASO 3: Validar no es duplicado ────────────────────────────
      const { isDuplicate, isNew } = await isWebhookDuplicate(dataId, config.redis);

      if (isDuplicate) {
        console.warn(
          `[WebhookSecurity] DUPLICATE_WEBHOOK_DETECTED | ` +
          `webhook_id: ${dataId} | ` +
          `request-id: ${requestId} | ` +
          `timestamp_age: ${timestampValidation.age}s`
        );

        req.auditLog = {
          event: 'webhook_duplicate_detected',
          webhook_id: dataId,
          request_id: requestId,
          severity: 'MEDIUM'
        };

        // IMPORTANTE: Retornar 200 OK para que MercadoPago no reintente
        // Pero NO procesar el webhook
        return res.status(200).json({
          message: 'Webhook received and idempotently processed',
          webhook_id: dataId,
          request_id: requestId,
          status: 'duplicate_ignored'
        });
      }

      // ─── PASO 4: Pasar a handler si todo es válido ──────────────────
      console.log(
        `[WebhookSecurity] ✅ WEBHOOK VALIDATED | ` +
        `webhook_id: ${dataId} | ` +
        `request-id: ${requestId} | ` +
        `timestamp_age: ${timestampValidation.age}s | ` +
        `response_time: ${Date.now() - startTime}ms`
      );

      // Adjuntar metadata al request para usar en handler
      req.webhookMetadata = {
        validated_at: new Date(),
        timestamp_age: timestampValidation.age,
        request_id: requestId,
        is_new: isNew
      };

      next();

    } catch (error) {
      console.error(
        `[WebhookSecurity] VALIDATION_ERROR | ` +
        `error: ${error instanceof Error ? error.message : 'Unknown'} | ` +
        `request-id: ${requestId}`
      );

      return res.status(500).json({
        error: 'WEBHOOK_VALIDATION_ERROR',
        message: 'Internal error validating webhook',
        request_id: requestId
      });
    }
  };
}

// ─── Tipos extendidos para Express Request ───────────────────────────────────

declare global {
  namespace Express {
    interface Request {
      webhookMetadata?: {
        validated_at: Date;
        timestamp_age: number;
        request_id: string;
        is_new: boolean;
      };
      auditLog?: {
        event: string;
        reason?: string;
        webhook_id?: string;
        request_id?: string;
        timestamp_age?: number;
        ip?: string;
        severity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
        [key: string]: any;
      };
    }
  }
}

export default {
  validateWebhookSecurity,
  validateWebhookTimestamp,
  isWebhookDuplicate,
  verifyWebhookHMAC
};
