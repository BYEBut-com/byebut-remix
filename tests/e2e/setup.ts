/**
 * E2E Test Setup — Device Heartbeat Verification
 * Task 2: Test infrastructure setup
 *
 * Provides global setup / teardown helpers for E2E suites.
 * Tests requiring a live backend MUST call verifyBackendAvailable() in beforeAll
 * and skip if it throws.
 */

import axios from 'axios';
import { BASE_URL } from './constants.js';

// ── Backend availability check ─────────────────────────────────────────────

/**
 * Verify that the Express backend is reachable.
 * E2E tests should call this in beforeAll and skip if unavailable.
 *
 * @throws Error if backend is not reachable within timeoutMs
 */
export async function verifyBackendAvailable(timeoutMs = 5_000): Promise<void> {
  try {
    await axios.get(`${BASE_URL}/health`, { timeout: timeoutMs });
  } catch {
    throw new Error(
      `[E2E Setup] Backend not available at ${BASE_URL}.\n` +
        'Start it with: npm run dev:server\n' +
        'E2E tests will be skipped.'
    );
  }
}

// ── Test device cleanup ────────────────────────────────────────────────────

/**
 * Attempt to clean up test devices created during a test suite.
 * Uses a privileged endpoint or logs a warning if unavailable.
 *
 * Note: Actual cleanup requires Supabase service_role_key access.
 * In CI the test DB is ephemeral, so cleanup is best-effort.
 */
export async function cleanupTestDevices(deviceIds: string[]): Promise<void> {
  if (deviceIds.length === 0) return;

  // Attempt cleanup via service endpoint if available
  for (const deviceId of deviceIds) {
    try {
      await axios.delete(`${BASE_URL}/api/child-devices/${deviceId}`, {
        headers: {
          Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY || ''}`,
        },
        timeout: 3_000,
      });
    } catch {
      // Best-effort — test DB cleanup failures are non-fatal
      console.warn(`[E2E Setup] Could not clean up test device: ${deviceId}`);
    }
  }
}

// ── Exported for use in vitest globalSetup ─────────────────────────────────

export async function globalSetup(): Promise<void> {
  await verifyBackendAvailable();
}

export async function globalTeardown(): Promise<void> {
  // No-op — cleanup is per-suite
}
