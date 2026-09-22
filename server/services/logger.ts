/**
 * ByeBut Backend – Structured Logger
 *
 * JSON-formatted structured logging in production; readable format in development.
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 *
 * Security:
 *  - SENSITIVE_KEYS: recursive redaction of any key whose name contains a
 *    sensitive substring (case-insensitive). Values are replaced with '[REDACTED]'.
 *  - Raw nonce values are NEVER logged — callers should pass nonce_prefix only.
 *  - Stack traces are omitted in production to avoid leaking internal paths.
 *
 * Structured fields (all optional, passed via the `context` object):
 *  - deviceId       — UUID of the device involved in the operation
 *  - correlationId  — Request-scoped trace ID (set by correlationMiddleware)
 *  - userId         — Parent user UUID
 *  - commandId      — UUID of the device command being processed
 *  - event          — Machine-readable event name (e.g. "heartbeat.rejected")
 *
 * Usage:
 *   logger.info('[HeartbeatService] Request accepted', { deviceId, correlationId, event: 'heartbeat.accepted' });
 *   logger.warn('[NonceStore] Replay detected', { deviceId, nonce_prefix: nonce.slice(0, 8) });
 *   logger.error('[CommandService] Enqueue failed', err, { deviceId, commandId });
 */

// Constants
const SENSITIVE_KEY_PATTERNS = ['password', 'token', 'secret', 'key', 'auth', 'nonce'] as const;
const REDACTED_VALUE = '[REDACTED]';
const PRODUCTION_ENV = 'production';

export type LogLevel = 'info' | 'warn' | 'error' | 'debug' | 'audit';

export interface LogContext extends Record<string, unknown> {
  deviceId?: string;
  correlationId?: string;
  userId?: string;
  commandId?: string;
  event?: string;
}

export interface LogPayload {
  message: string;
  context?: LogContext;
  error?: Error | unknown;
  correlationId?: string;
  tenantId?: string;
  userId?: string;
  path?: string;
}

// ---------------------------------------------------------------------------
// Sensitive key redaction
// ---------------------------------------------------------------------------

/**
 * Substrings that trigger redaction when found (case-insensitive) in any
 * object key during log sanitization.  Keep this list minimal — add entries
 * only when a real leakage risk has been identified.
 */
const SENSITIVE_KEYS: readonly string[] = [
  'password',
  'password_hash',
  'token',           // covers: device_token, access_token, refresh_token, unlock_token …
  'access_token',
  'refresh_token',
  'authorization',
  'jwt_secret',
  'secret',
  'private_key',     // Ed25519 private key material
  'signing_key',
  'card_number',
  'cvv',
  'api_key',
  'webhook_secret',
  'nonce',           // full nonce values — callers must use nonce_prefix instead
];

/**
 * Recursively redact sensitive keys from a log context object.
 * Arrays are traversed element-by-element.
 */
function sanitizeContext(data: unknown): unknown {
  if (data === null || data === undefined) return data;
  if (typeof data !== 'object') return data;

  if (Array.isArray(data)) {
    return data.map(sanitizeContext);
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    const lowerKey = key.toLowerCase();
    if (SENSITIVE_KEYS.some((s) => lowerKey.includes(s))) {
      sanitized[key] = '[REDACTED]';
    } else if (typeof value === 'object' && value !== null) {
      sanitized[key] = sanitizeContext(value);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

// ---------------------------------------------------------------------------
// Logger implementation
// ---------------------------------------------------------------------------

class Logger {
  private readonly isProduction = process.env.NODE_ENV === 'production';

  // ── Core private method ──────────────────────────────────────────────────

  private log(level: LogLevel, payload: LogPayload): void {
    const timestamp = new Date().toISOString();
    const cleanContext = payload.context
      ? (sanitizeContext(payload.context) as Record<string, unknown>)
      : undefined;

    let serializedError: Record<string, unknown> | undefined;
    if (payload.error !== undefined && payload.error !== null) {
      if (payload.error instanceof Error) {
        serializedError = {
          name: payload.error.name,
          message: payload.error.message,
          // Omit stack in production to avoid leaking internal path structure
          stack: this.isProduction ? undefined : payload.error.stack,
        };
      } else {
        // Supabase/Postgres error objects, plain strings, etc.
        const errorRecord = typeof payload.error === 'object' && payload.error !== null
          ? payload.error as Record<string, unknown>
          : undefined;
        serializedError = {
          message: errorRecord?.message instanceof String || typeof errorRecord?.message === 'string'
            ? errorRecord.message
            : typeof payload.error === 'string' ? payload.error : 'Unknown error',
          code: typeof errorRecord?.code === 'string' ? errorRecord.code : 'UNKNOWN_ERROR',
          details: this.isProduction ? undefined : errorRecord ?? payload.error,
        };
      }
    }

    if (this.isProduction) {
      // ── Production: single-line JSON ──────────────────────────────────
      const entry = JSON.stringify({
        timestamp,
        level,
        message: payload.message,
        // Promote structured fields to top-level for easy log querying
        deviceId: cleanContext?.deviceId ?? undefined,
        correlationId: payload.correlationId ?? cleanContext?.correlationId ?? undefined,
        userId: payload.userId ?? cleanContext?.userId ?? undefined,
        event: cleanContext?.event ?? undefined,
        path: payload.path,
        context: cleanContext,
        error: serializedError,
      });

      if (level === 'error') {
        console.error(entry);
      } else if (level === 'warn') {
        console.warn(entry);
      } else {
        console.log(entry);
      }
    } else {
      // ── Development: human-readable ───────────────────────────────────
      const badge: Record<LogLevel, string> = {
        info:  'ℹ️  [INFO ]',
        warn:  '⚠️  [WARN ]',
        error: '🚨 [ERROR]',
        debug: '🔍 [DEBUG]',
        audit: '🛡️  [AUDIT]',
      };

      const deviceTag  = cleanContext?.deviceId   ? ` device=${String(cleanContext.deviceId).slice(0, 8)}…`  : '';
      const corrTag    = cleanContext?.correlationId ? ` corr=${String(cleanContext.correlationId).slice(0, 8)}…` : '';
      const eventTag   = cleanContext?.event        ? ` event=${cleanContext.event}`                            : '';
      const pathInfo   = payload.path               ? ` (${payload.path})`                                      : '';

      console.log(`${timestamp} ${badge[level]}${deviceTag}${corrTag}${eventTag} ${payload.message}${pathInfo}`);

      if (cleanContext && Object.keys(cleanContext).length > 0) {
        console.log('   Context:', JSON.stringify(cleanContext, null, 2));
      }
      if (serializedError) {
        console.error('   Error:', serializedError);
      }
    }
  }

  // ── Public API ──────────────────────────────────────────────────────────

  info(message: string, context?: LogContext): void {
    this.log('info', { message, context });
  }

  warn(message: string, context?: LogContext): void {
    this.log('warn', { message, context });
  }

  /**
   * Log an error.  Pass the raw Error/Supabase error object as the second
   * argument so it is serialized safely (no raw stack in production).
   */
  error(message: string, error?: Error | unknown, context?: LogContext): void {
    this.log('error', { message, error, context });
  }

  debug(message: string, context?: LogContext): void {
    if (!this.isProduction || process.env.DEBUG === 'true') {
      this.log('debug', { message, context });
    }
  }

  /** Compliance / security event audit trail — always emitted regardless of DEBUG flag. */
  audit(message: string, context?: LogContext): void {
    this.log('audit', { message, context });
  }
}

// ---------------------------------------------------------------------------
// Singleton export
// ---------------------------------------------------------------------------

export const logger = new Logger();
export default logger;
