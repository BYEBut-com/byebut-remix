import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright E2E Test Configuration for ByeBut Landing
 *
 * This configuration sets up automated end-to-end testing for:
 * - Landing page functionality
 * - Blog navigation and search
 * - Interactive demo scenarios
 * - Authentication flows
 * - Responsive design
 *
 * La URL base se puede overridear con PLAYWRIGHT_BASE_URL (ej. cuando la
 * landing corre en otro puerto, como el pm2 local en :3100).
 */
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3100';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['html'], ['list'], ['junit', { outputFile: 'test-results/junit.xml' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
    {
      name: 'Mobile Chrome',
      use: { ...devices['Pixel 5'] },
    },
    {
      name: 'Mobile Safari',
      use: { ...devices['iPhone 12'] },
    },
  ],

  webServer: {
    command: 'npm run dev',
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
  },
});
