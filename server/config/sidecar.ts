/**
 * Centralized Sidecar Configuration
 *
 * This module centralizes all sidecar-related configuration to avoid
 * code duplication across route files.
 */

export const RUST_SIDECAR_URL = process.env.RUST_SIDECAR_URL || 'http://localhost:8080';

// WebSocket sidecar (Axum ws-server binary) — /broadcast lives here, NOT on :8080.
// Production upstream matches server/services/rustWsProxy.ts ('http://rust-ws:8085').
export const RUST_WS_SIDECAR_URL =
  process.env.RUST_WS_URL ||
  process.env.RUST_WS_UPSTREAM_URL ||
  (process.env.NODE_ENV === 'production' ? 'http://rust-ws:8085' : 'http://localhost:8085');

// Remove trailing slash for consistent URL building
export const RUST_SIDECAR_URL_CLEAN = RUST_SIDECAR_URL.replace(/\/+$/, '');

// API endpoints base paths
export const SIDECAR_API_PATHS = {
  QUANTUM: '/api/v1/quantum',
  KNOWLEDGE: '/api/v1/knowledge',
  ENERGY: '/api/v1/energy',
  ESG: '/api/v1/esg',
  DRP: '/api/v1/drp',
  MEDIA: '/api/v1/media',
  BYBOTBOT: '/api/v1/bybotbot',
  LANDING: '/api/landing',
  AI: '/api/v1/ai',
  SUBAGENTS: '/api/v1/subagents',
} as const;

// Default timeouts (ms)
export const SIDECAR_TIMEOUTS = {
  DEFAULT: 10000,
  STATUS: 5000,
  SCAN: 60000,
  LLM_GENERATE: 8000,
  SMOKE_TEST: 30000,
} as const;
