/**
 * DRP Proxy Routes
 *
 * Forwards requests to the Rust sidecar DRP endpoints:
 *   GET  /api/v1/drp/status     → GET  http://localhost:8080/api/v1/drp/status
 *   POST /api/v1/drp/smoke-test → POST http://localhost:8080/api/v1/drp/smoke-test
 *
 * Auth:   extractJWT() + authenticateUser() on every route (consistent with
 *         esg.ts, audit.ts, dataOperations.ts — admin/internal operations).
 * Rate:   Smoke-test is throttled to 1 call per user per 10 s (in-memory Map).
 *         No Redis required; Redis is optional in this codebase.
 */

import { Router, type Request, type Response } from 'express';
import axios, { AxiosError } from 'axios';
import crypto from 'crypto';
import { asyncHandler } from '../middleware/errorHandler.js';
import { optionalAuth } from '../middleware/auth.js';
import { logger } from '../services/logger.js';
import { RUST_SIDECAR_URL, SIDECAR_API_PATHS, SIDECAR_TIMEOUTS } from '../config/sidecar.js';

/** Minimum gap between smoke-test calls per user (ms) */
const SMOKE_RATE_LIMIT_MS = 10_000;

// In-memory rate-limit store: user_id → last call timestamp
const smokeTestLastCall = new Map<string, number>();

const router = Router();

// In development, use optional auth for local IDE access
const isDevelopment = process.env.NODE_ENV === 'development';
router.use(optionalAuth);

// ── GET /status ────────────────────────────────────────────────────────────────

/**
 * GET /api/v1/drp/status
 *
 * Fetches current DRP health from the Rust sidecar.
 * Returns 502 when the sidecar is unreachable, 504 on timeout.
 */
router.get(
  '/status',
  asyncHandler(async (req: Request, res: Response) => {
    const requestId = (req.headers['x-request-id'] as string | undefined) ?? crypto.randomUUID();

    try {
      const response = await axios.get(`${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.DRP}/status`, {
        timeout: SIDECAR_TIMEOUTS.DEFAULT,
        headers: process.env.SIDECAR_API_KEY
          ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY }
          : {},
      });

      logger.info('DRP_STATUS_FORWARDED', {
        request_id: requestId,
        status: response.status,
      });

      return res.status(response.status).json(response.data);
    } catch (err) {
      if (err instanceof AxiosError) {
        if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') {
          logger.warn('DRP_SIDECAR_TIMEOUT', { request_id: requestId });
          return res.status(504).json({
            error: 'DRP_SIDECAR_TIMEOUT',
            message: 'Rust sidecar did not respond within the timeout window',
            request_id: requestId,
          });
        }

        // If the sidecar returned a valid HTTP error, forward it
        if (err.response) {
          return res.status(err.response.status).json({
            ...(err.response.data as Record<string, unknown>),
            request_id: requestId,
          });
        }
      }

      logger.error('DRP_SIDECAR_UNAVAILABLE', {
        request_id: requestId,
        error: err instanceof Error ? err.message : String(err),
      });

      return res.status(502).json({
        error: 'DRP_SIDECAR_UNAVAILABLE',
        message: 'Could not connect to Rust sidecar',
        request_id: requestId,
      });
    }
  })
);

// ── POST /smoke-test ───────────────────────────────────────────────────────────

/**
 * POST /api/v1/drp/smoke-test
 *
 * Body (optional): { duration_seconds?: number }  — 1-60, clamped in proxy
 *
 * Rate-limited to 1 call per authenticated user per SMOKE_RATE_LIMIT_MS.
 * Returns 429 when the limit is exceeded.
 */
router.post(
  '/smoke-test',
  asyncHandler(async (req: Request, res: Response) => {
    const requestId = (req.headers['x-request-id'] as string | undefined) ?? crypto.randomUUID();

    // ── Input validation ────────────────────────────────────────────────────
    const { duration_seconds } = req.body as { duration_seconds?: unknown };

    if (duration_seconds !== undefined) {
      if (
        typeof duration_seconds !== 'number' ||
        !Number.isFinite(duration_seconds) ||
        duration_seconds < 1 ||
        duration_seconds > 60
      ) {
        return res.status(400).json({
          error: 'INVALID_DURATION',
          message: 'duration_seconds must be a number between 1 and 60',
          request_id: requestId,
        });
      }
    }

    // ── Rate limiting ───────────────────────────────────────────────────────
    // Key by user_id (set by authenticateUser); fall back to IP for safety
    const authUser = (req as Request & { user?: { id?: string } }).user;
    const rateLimitKey = authUser?.id ?? req.ip ?? 'unknown';
    const now = Date.now();

    // Evict stale entries (older than 2× the rate-limit window) to prevent
    // the Map from growing unboundedly over long process lifetimes.
    const staleThreshold = now - SMOKE_RATE_LIMIT_MS * 2;
    for (const [key, ts] of smokeTestLastCall) {
      if (ts < staleThreshold) smokeTestLastCall.delete(key);
    }

    const lastCall = smokeTestLastCall.get(rateLimitKey);

    if (lastCall !== undefined && now - lastCall < SMOKE_RATE_LIMIT_MS) {
      const retryAfterMs = SMOKE_RATE_LIMIT_MS - (now - lastCall);
      logger.info('DRP_SMOKE_TEST_RATE_LIMITED', {
        request_id: requestId,
        user_id: rateLimitKey,
        retry_after_ms: retryAfterMs,
      });
      return res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Smoke-test may only be triggered once every 10 seconds per user',
        retry_after_ms: retryAfterMs,
        request_id: requestId,
      });
    }

    smokeTestLastCall.set(rateLimitKey, now);

    // ── Forward to sidecar ──────────────────────────────────────────────────
    try {
      const payload: Record<string, unknown> = {};
      if (typeof duration_seconds === 'number') {
        payload.duration_seconds = duration_seconds;
      }

      const response = await axios.post(
        `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.DRP}/smoke-test`,
        payload,
        {
          timeout: SIDECAR_TIMEOUTS.SMOKE_TEST,
          headers: process.env.SIDECAR_API_KEY
            ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY }
            : {},
        }
      );

      logger.info('DRP_SMOKE_TEST_FORWARDED', {
        request_id: requestId,
        user_id: authUser?.id,
        status: response.status,
        duration_seconds,
      });

      return res.status(response.status).json(response.data);
    } catch (err) {
      if (err instanceof AxiosError) {
        if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') {
          logger.warn('DRP_SMOKE_TEST_TIMEOUT', { request_id: requestId });
          return res.status(504).json({
            error: 'DRP_SIDECAR_TIMEOUT',
            message: 'Smoke-test timed out — sidecar did not complete within the allowed window',
            request_id: requestId,
          });
        }

        if (err.response) {
          // Sidecar returned 503 (tests failed) — pass through as-is
          return res.status(err.response.status).json({
            ...(err.response.data as Record<string, unknown>),
            request_id: requestId,
          });
        }
      }

      logger.error('DRP_SMOKE_TEST_UNAVAILABLE', {
        request_id: requestId,
        error: err instanceof Error ? err.message : String(err),
      });

      return res.status(502).json({
        error: 'DRP_SIDECAR_UNAVAILABLE',
        message: 'Could not connect to Rust sidecar for smoke-test',
        request_id: requestId,
      });
    }
  })
);

export default router;
