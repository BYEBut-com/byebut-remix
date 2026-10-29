/**
 * Playwright E2E Configuration for Staging Environment
 * ByeBut Remix – Staging tests
 *
 * Run: npx playwright test --config=e2e/playwright.config.staging.ts
 * UI mode: npx playwright test --config=e2e/playwright.config.staging.ts --ui
 */

import { defineConfig, devices } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Staging environment URLs
const STAGING_FRONTEND_URL = process.env.STAGING_FRONTEND_URL || 'https://staging.byebut.com';
const STAGING_BACKEND_URL = process.env.STAGING_BACKEND_URL || 'https://staging-api.byebut.com';

export default defineConfig({
  testDir: './',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 3 : 2,
  workers: 1, // Sequential to avoid auth conflicts
  reporter: [
    ['html', { outputFolder: path.resolve(__dirname, '../playwright-report-staging') }],
    ['list'],
    ['json', { outputFile: path.resolve(__dirname, '../test-results-staging/results.json') }],
  ],
  timeout: 120_000,
  expect: {
    timeout: 15_000,
  },
  use: {
    baseURL: STAGING_FRONTEND_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    extraHTTPHeaders: {
      'x-e2e-test': 'true',
      'x-e2e-environment': 'staging',
    },
  },

  projects: [
    {
      name: 'chromium-staging',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--no-sandbox', '--disable-setuid-sandbox'],
        },
      },
    },
  ],

  /* Global setup for staging test user seeding */
  globalSetup: path.resolve(__dirname, 'global-setup.staging.ts'),

  /* Staging environment does not start local servers */
  webServer: [],
});
