/**
 * DRP (Disaster Recovery Protocol) Type Definitions
 *
 * Derived from the exact JSON shapes exposed by the Rust sidecar
 * handlers in rust-sidecar/src/api/esg_drp.rs:
 *  - GET  /api/v1/drp/status      → DRPStatusResponse
 *  - POST /api/v1/drp/smoke-test  → DRPSmokeTestResponse
 */

import { z } from 'zod';

// ── Enums ─────────────────────────────────────────────────────────────────────

/** Health level as reported by DrpOrchestrator */
export type DRPHealthLevel = 'Nominal' | 'Warning' | 'Critical' | 'DisasterRecovery';

/** Recovery phase under active execution */
export type DRPTestPhase = 'Smoke' | 'Core' | 'Full';

// ── Response shapes ───────────────────────────────────────────────────────────

/**
 * Response from GET /api/v1/drp/status.
 *
 * Maps directly to the Rust `DrpStatusResponse` struct.
 */
export interface DRPStatusResponse {
  /** Overall health level of the DRP subsystem */
  health_level: DRPHealthLevel;
  /** Total number of registered failures since last reset */
  failure_count: number;
  /** Whether the system has activated local-only mode */
  local_mode_active: boolean;
  /** Active or most-recent recovery phase */
  current_phase: DRPTestPhase;
  /** Whether smoke-level tests have passed */
  smoke_passed: boolean;
  /** Whether core-level tests have passed */
  core_passed: boolean;
  /** Estimated minutes until full recovery (0 when nominal) */
  estimated_recovery_minutes: number;
  /** ISO-8601 timestamp of the last status evaluation */
  timestamp: string;
  /** Human-readable status message (Spanish) */
  message: string;
}

/**
 * Request body for POST /api/v1/drp/smoke-test.
 *
 * The Rust handler currently takes an empty object; this interface is
 * forward-compatible for when duration_seconds is wired up.
 */
export interface DRPSmokeTestRequest {
  /** Optional upper bound on how long the test suite runs (seconds, 1-60) */
  duration_seconds?: number;
}

/**
 * Response from POST /api/v1/drp/smoke-test.
 *
 * Maps directly to the Rust `DrpSmokeTestResult` struct.
 */
export interface DRPSmokeTestResponse {
  /** Whether all tests passed */
  passed: boolean;
  /** Total number of tests executed */
  tests_run: number;
  /** Number of tests that failed */
  tests_failed: number;
  /** Wall-clock duration of the test run in milliseconds */
  duration_ms: number;
  /** Array of failure descriptions (empty when passed === true) */
  failures: string[];
  /** Recovery phase evaluated during the run */
  phase: DRPTestPhase;
  /** ISO-8601 timestamp of test execution */
  timestamp: string;
  /** Human-readable summary message */
  message: string;
}

// ── Zod Schemas ───────────────────────────────────────────────────────────────

/**
 * Runtime validator for DRPStatusResponse.
 * Use `DRPStatusResponseSchema.parse(json)` after fetching.
 */
export const DRPStatusResponseSchema = z.object({
  health_level: z.enum(['Nominal', 'Warning', 'Critical', 'DisasterRecovery']),
  failure_count: z.number().int().nonnegative(),
  local_mode_active: z.boolean(),
  current_phase: z.enum(['Smoke', 'Core', 'Full']),
  smoke_passed: z.boolean(),
  core_passed: z.boolean(),
  estimated_recovery_minutes: z.number().nonnegative(),
  timestamp: z.string(),
  message: z.string(),
});

/**
 * Runtime validator for DRPSmokeTestResponse.
 * Use `DRPSmokeTestResponseSchema.parse(json)` after fetching.
 */
export const DRPSmokeTestResponseSchema = z.object({
  passed: z.boolean(),
  tests_run: z.number().int().nonnegative(),
  tests_failed: z.number().int().nonnegative(),
  duration_ms: z.number().nonnegative(),
  failures: z.array(z.string()),
  phase: z.enum(['Smoke', 'Core', 'Full']),
  timestamp: z.string(),
  message: z.string(),
});
