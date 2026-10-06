/**
 * DRP API Client
 *
 * Calls the Express proxy (/api/v1/drp/*) which forwards requests to the
 * Rust sidecar.  Using a relative base URL keeps auth, CORS, and rate
 * limiting in one place — consistent with every other feature client in
 * this codebase (ESG, agent, autonomous).
 */

import {
  type DRPStatusResponse,
  type DRPSmokeTestResponse,
  DRPStatusResponseSchema,
  DRPSmokeTestResponseSchema,
} from '@/types/drp';

// ── Constants ─────────────────────────────────────────────────────────────────

/** Direct connection to Rust sidecar */
const RUST_SIDECAR_URL = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080';
const BASE_URL = `${RUST_SIDECAR_URL}/api/v1/drp`;
const TIMEOUT_MS = 30_000;
const MAX_RETRIES = 3;

// ── Error class ───────────────────────────────────────────────────────────────

/**
 * Thrown by DRPClient when a request cannot be fulfilled.
 * statusCode is present for HTTP-level errors; absent for network errors.
 */
export class DRPClientError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = 'DRPClientError';
  }
}

// ── Client ────────────────────────────────────────────────────────────────────

export class DRPClient {
  /**
   * Fetch with AbortController timeout and exponential-backoff retry.
   *
   * - 4xx  → throw immediately (no retry)
   * - 5xx  → retry up to MAX_RETRIES with 1s / 2s / 4s delays
   * - Network / timeout → same retry schedule as 5xx
   */
  private async fetchWithRetry(
    url: string,
    options?: RequestInit,
    attempt = 0,
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...options?.headers,
        },
      });
    } catch (err) {
      clearTimeout(timer);
      // Network error or AbortError (timeout)
      if (attempt < MAX_RETRIES - 1) {
        await sleep(500 * 2 ** attempt); // 500ms, 1000ms, 2000ms
        return this.fetchWithRetry(url, options, attempt + 1);
      }
      const msg = err instanceof Error ? err.message : String(err);
      throw new DRPClientError(`Network error: ${msg}`);
    }

    clearTimeout(timer);

    // Client errors → fail immediately without retrying
    if (response.status >= 400 && response.status < 500) {
      throw new DRPClientError(
        `HTTP ${response.status}: ${response.statusText}`,
        response.status,
      );
    }

    // Server errors → retry
    if (!response.ok) {
      if (attempt < MAX_RETRIES - 1) {
        await sleep(500 * 2 ** attempt);
        return this.fetchWithRetry(url, options, attempt + 1);
      }
      throw new DRPClientError(
        `HTTP ${response.status}: ${response.statusText}`,
        response.status,
      );
    }

    return response;
  }

  /**
   * GET /api/v1/drp/status
   *
   * Returns the current health state of the DRP orchestrator.
   * Response is validated at runtime using the Zod schema.
   */
  async getStatus(): Promise<DRPStatusResponse> {
    const response = await this.fetchWithRetry(`${BASE_URL}/status`);
    const json: unknown = await response.json();
    return DRPStatusResponseSchema.parse(json);
  }

  /**
   * POST /api/v1/drp/smoke-test
   *
   * Triggers a smoke-test run in the DRP orchestrator.
   * @param durationSeconds Optional upper bound for the test run (1-60s).
   */
  async runSmokeTest(durationSeconds?: number): Promise<DRPSmokeTestResponse> {
    const body: Record<string, unknown> = {};
    if (durationSeconds !== undefined) {
      body.duration_seconds = durationSeconds;
    }

    const response = await this.fetchWithRetry(`${BASE_URL}/smoke-test`, {
      method: 'POST',
      body: JSON.stringify(body),
    });

    const json: unknown = await response.json();
    return DRPSmokeTestResponseSchema.parse(json);
  }
}

/** Shared singleton — import this in components and hooks */
export const drpClient = new DRPClient();

// ── Helpers ───────────────────────────────────────────────────────────────────

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
