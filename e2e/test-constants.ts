/**
 * E2E Test Constants
 *
 * Shared test data across all E2E test files.
 * Override via environment variables when needed.
 */

export const E2E_TEST_EMAIL = process.env.E2E_TEST_EMAIL || 'e2e-test-user@byebut-test.com';
export const E2E_TEST_PASSWORD = process.env.E2E_TEST_PASSWORD || 'TestPassword123!';
export const E2E_FRONTEND_URL = process.env.E2E_FRONTEND_URL || 'http://localhost:3000';
export const E2E_BACKEND_URL = process.env.E2E_BACKEND_URL || 'http://localhost:3001';

