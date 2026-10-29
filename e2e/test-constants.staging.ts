/**
 * E2E Test Constants for Staging Environment
 *
 * Shared test data for staging E2E tests.
 * Override via environment variables when needed.
 */

export const E2E_TEST_EMAIL = process.env.E2E_TEST_EMAIL || 'e2e-staging-test@byebut.com';
export const E2E_TEST_PASSWORD = process.env.E2E_TEST_PASSWORD || 'StagingTest123!';
export const E2E_FRONTEND_URL = process.env.STAGING_FRONTEND_URL || 'https://staging.byebut.com';
export const E2E_BACKEND_URL = process.env.STAGING_BACKEND_URL || 'https://staging-api.byebut.com';

// Staging-specific MercadoPago test credentials
export const MERCADOPAGO_ACCESS_TOKEN =
  process.env.STAGING_MERCADOPAGO_ACCESS_TOKEN ||
  'TEST-0000000000000000-000000-00000000000000000000000000000000-000000000';
export const MERCADOPAGO_PUBLIC_KEY =
  process.env.STAGING_MERCADOPAGO_PUBLIC_KEY || 'TEST-00000000-0000-0000-0000-000000000000';
