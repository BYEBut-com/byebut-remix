/**
 * Internal Broadcast Endpoint
 *
 * POST /broadcast
 *
 * Internal-only endpoint that triggers a WebSocket broadcast via the Rust
 * sidecar. Used by other Express routes (carbon log, NFT purchase, etc.) to
 * push real-time events to all dashboard clients connected to a given account.
 *
 * Security model:
 *  - Requires `x-internal-broadcast-secret` header matching
 *    process.env.INTERNAL_BROADCAST_SECRET when the env var is set.
 *  - In development (env var absent) the check is skipped so local iteration
 *    works without extra config. NEVER deploy to production without setting
 *    the secret.
 *
 * Resilience:
 *  - If the Rust sidecar is unreachable or returns an error the endpoint
 *    returns 503 and logs the failure, but does NOT crash Express.
 *
 * Task: 3.23 Create broadcast endpoint for Express
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §7.1 WebSocket Server
 * Requirements: 7.4-7.7
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { logger } from '../services/logger.js';
import { RUST_WS_SIDECAR_URL } from '../config/sidecar.js';

// ── Constants ────────────────────────────────────────────────────────────────

/** Get base URL of the Rust WebSocket sidecar (Axum ws-server, :8085 — /broadcast is NOT on :8080). */
function getRustWsUrl(): string {
  return RUST_WS_SIDECAR_URL;
}

/** Get shared secret for internal callers. If unset, auth is skipped in dev. */
function getInternalSecret(): string | undefined {
  return process.env.INTERNAL_BROADCAST_SECRET;
}

/** Timeout (ms) for forwarding a request to the Rust sidecar. */
const SIDECAR_TIMEOUT_MS = 3_000;

// ── Valid event types (mirrors the RealtimeEvent enum in the Rust sidecar) ───

// z.enum in Zod v4 requires a plain string literal union or z.literal union approach.
// We keep the const array for the exported type and build the enum with z.union + z.literal.
const VALID_EVENT_TYPES = [
  'DeviceStatusUpdate',
  'CarbonUpdate',
  'ChallengeProgress',
  'NFTPurchased',
  'WidgetDataUpdate',
] as const satisfies readonly [string, ...string[]];

export type ValidEventType = (typeof VALID_EVENT_TYPES)[number];

/** Zod schema that accepts exactly one of the valid event type strings. */
const EventTypeSchema = z.union([
  z.literal('DeviceStatusUpdate'),
  z.literal('CarbonUpdate'),
  z.literal('ChallengeProgress'),
  z.literal('NFTPurchased'),
  z.literal('WidgetDataUpdate'),
]);

// ── Zod schema ───────────────────────────────────────────────────────────────

const BroadcastBodySchema = z.object({
  /** UUID of the account whose connected clients should receive the event. */
  account_id: z.string().uuid({ message: 'account_id must be a valid UUID' }),
  /** Discriminated event type matching the Rust sidecar RealtimeEvent enum. */
  event_type: EventTypeSchema,
  /** Arbitrary event payload forwarded verbatim to the sidecar. */
  payload: z.record(z.string(), z.unknown()),
});

function requireInternalSecret(req: Request, res: Response, next: () => void): void {
  const secret = getInternalSecret();
  if (!secret) {
    // Dev mode: env var not configured → skip check, warn once per request.
    logger.warn(
      '[Broadcast] INTERNAL_BROADCAST_SECRET is not set — auth check skipped (dev mode)',
      {
        event: 'broadcast.secret_skipped',
      }
    );
    return next();
  }

  const provided = req.headers['x-internal-broadcast-secret'];
  if (!provided || provided !== secret) {
    logger.warn('[Broadcast] Rejected request with invalid or missing internal secret', {
      event: 'broadcast.secret_invalid',
    });
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Missing or invalid x-internal-broadcast-secret header',
    });
    return;
  }

  next();
}

// ── Route ─────────────────────────────────────────────────────────────────────

const router = Router();

/**
 * POST /broadcast
 *
 * Forward a real-time event to all WebSocket clients in the given account.
 *
 * Body: { account_id: string, event_type: ValidEventType, payload: object }
 *
 * Responses:
 *   200  – Rust sidecar accepted the broadcast
 *   400  – Invalid request body (Zod validation failure)
 *   401  – Missing or invalid internal secret
 *   503  – Rust sidecar unreachable or returned an error
 */
router.post('/', requireInternalSecret, async (req: Request, res: Response): Promise<void> => {
  // ── 1. Validate input ──────────────────────────────────────────────────────
  const parsed = BroadcastBodySchema.safeParse(req.body);
  if (!parsed.success) {
    logger.warn('[Broadcast] Validation failed', {
      event: 'broadcast.validation_failed',
    });
    res.status(400).json({
      error: 'Bad Request',
      message: 'Invalid request payload',
      details: parsed.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
        code: issue.code,
      })),
    });
    return;
  }

  const { account_id, event_type, payload } = parsed.data;

  // ── 2. Build sidecar request ───────────────────────────────────────────────
  const sidecarUrl = `${getRustWsUrl()}/broadcast`;
  const sidecarBody = JSON.stringify({
    account_id,
    // El sidecar Rust usa serde adjacently tagged:
    // #[serde(tag = "type", content = "payload")] → {"type":"<Variante>","payload":{...}}
    event: { type: event_type, payload },
  });

  logger.info('[Broadcast] Forwarding event to Rust sidecar', {
    event: 'broadcast.forwarding',
    deviceId: undefined,
  });

  // ── 3. Forward to Rust sidecar ─────────────────────────────────────────────
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), SIDECAR_TIMEOUT_MS);

    let sidecarRes: globalThis.Response;
    try {
      sidecarRes = await fetch(sidecarUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // El ws-server (:8085) exige shared secret en /broadcast.
          ...(process.env.SIDECAR_API_KEY ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY } : {}),
        },
        body: sidecarBody,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!sidecarRes.ok) {
      const errorText = await sidecarRes.text().catch(() => '(unreadable body)');
      logger.warn('[Broadcast] Rust sidecar returned non-OK status', {
        event: 'broadcast.sidecar_error',
      });
      res.status(503).json({
        error: 'Service Unavailable',
        message: 'WebSocket server unavailable',
        detail: `Sidecar responded with ${sidecarRes.status}: ${errorText}`,
      });
      return;
    }

    logger.info('[Broadcast] Event broadcast successful', {
      event: 'broadcast.success',
    });

    res.status(200).json({
      success: true,
      account_id,
      event_type,
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === 'AbortError' || err.message.includes('abort'));
    const isNetworkError =
      err instanceof Error &&
      (err.message.includes('ECONNREFUSED') ||
        err.message.includes('ENOTFOUND') ||
        err.message.includes('fetch failed') ||
        isTimeout);

    if (isNetworkError) {
      logger.warn('[Broadcast] Rust sidecar is unreachable', {
        event: 'broadcast.sidecar_unreachable',
      });
    } else {
      logger.error('[Broadcast] Unexpected error while forwarding broadcast', err, {
        event: 'broadcast.unexpected_error',
      });
    }

    res.status(503).json({
      error: 'Service Unavailable',
      message: 'WebSocket server unavailable',
    });
  }
});

export default router;

// ── Helper: broadcastEvent ───────────────────────────────────────────────────

/**
 * Programmatic helper for other routes to fire a broadcast without making an
 * HTTP round-trip through Express.
 *
 * Directly calls the Rust sidecar `/broadcast` endpoint.
 * On failure the error is logged and the promise resolves (never rejects) so
 * callers don't need to handle broadcast failures themselves.
 *
 * @example
 * // Inside carbon-log.ts after inserting a carbon_log record:
 * await broadcastEvent(accountId, 'CarbonUpdate', {
 *   device_id: deviceId,
 *   co2_saved_kg: result.co2_saved_kg,
 *   activity_type: activityType,
 * });
 */
export async function broadcastEvent(
  accountId: string,
  eventType: ValidEventType,
  payload: Record<string, unknown>
): Promise<void> {
  const sidecarUrl = `${getRustWsUrl()}/broadcast`;

  // Log the intent before attempting so we always have a trace even on failure
  logger.info('[broadcastEvent] Sending event', {
    event: `broadcast.${eventType.toLowerCase()}`,
  });

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), SIDECAR_TIMEOUT_MS);

    let response: globalThis.Response;
    try {
      response = await fetch(sidecarUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // El ws-server (:8085) exige shared secret en /broadcast.
          ...(process.env.SIDECAR_API_KEY ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY } : {}),
        },
        body: JSON.stringify({
          account_id: accountId,
          // Mismo contrato adjacently tagged del sidecar Rust:
          // {"type":"<Variante>","payload":{...campos del struct...}}
          event: { type: eventType, payload },
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!response.ok) {
      logger.warn('[broadcastEvent] Rust sidecar returned non-OK status', {
        event: 'broadcast.helper_sidecar_error',
      });
    }
  } catch (err) {
    // Never propagate — broadcast failure must not break the caller's operation
    logger.warn('[broadcastEvent] Failed to reach Rust sidecar (non-fatal)', {
      event: 'broadcast.helper_unreachable',
    });
  }
}
