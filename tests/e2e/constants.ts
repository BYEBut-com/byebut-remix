/**
 * E2E Test Constants — Device Heartbeat Verification
 * Task 2: Test infrastructure setup
 */

export const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3102';
export const DRP_URL = process.env.DRP_URL || 'http://localhost:8080';

// Timeouts
export const HEARTBEAT_TIMEOUT_MS = 500;
export const DB_QUERY_TIMEOUT_MS = 100;
export const OFFLINE_THRESHOLD_SECONDS = 60;

// Endpoints
export const HEARTBEAT_ENDPOINT = '/api/child-devices';
export const DRP_STATUS_ENDPOINT = '/api/v1/drp/status';
export const DEVICE_REGISTER_ENDPOINT = '/api/v1/devices/register';

// Rate limiting
export const RATE_LIMIT_MAX = 10;
export const RATE_LIMIT_WINDOW_SECONDS = 60;

// Validation thresholds
export const MAX_TIMESTAMP_SKEW_SECONDS = 60;
export const MAX_DB_UPDATE_DELAY_MS = 5_000;

// Test config
export const E2E_TEST_TIMEOUT_MS = 30_000;
