/**
 * Playwright E2E Configuration
 * ByeBut Remix – Critical family loop tests
 *
 * Run: npx playwright test
 * UI mode: npx playwright test --ui
 *
 * NOTA: Este config ejecuta tests localmente SIN Docker.
 * Para tests con Docker (staging), usa playwright.config.staging.ts
 */

import { defineConfig, devices } from '@playwright/test';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FRONTEND_URL = process.env.E2E_FRONTEND_URL || 'http://localhost:3100';
const BACKEND_URL = process.env.E2E_BACKEND_URL || 'http://localhost:3102';

export default defineConfig({
  testDir: './',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 1,
  workers: 1, // Sequential to avoid auth conflicts
  reporter: [['html', { outputFolder: path.resolve(__dirname, '../playwright-report') }], ['list']],
  timeout: 120_000,
  expect: {
    timeout: 15_000,
  },
  use: {
    baseURL: FRONTEND_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    // OJO: NO re-agregar extraHTTPHeaders globales. 'x-e2e-test' se inyecta
    // en TODOS los requests del browser — incluidas las llamadas
    // cross-origin a Express (:3102), cuyo CORS no lo permite en
    // allowedHeaders → el preflight falla y todo fetch UI→API muere.
    // Los tests que lo necesitan lo envían explícito por request
    // (enforcement-fixtures, no-mocks, webhook-tester).
  },

  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--no-sandbox', '--disable-setuid-sandbox'],
        },
      },
    },
  ],

  /* Global setup for test user seeding */
  globalSetup: path.resolve(__dirname, 'global-setup.ts'),
  /* Limpieza de usuarios efímeros e2e-* en Supabase auth (post-suite) */
  globalTeardown: path.resolve(__dirname, 'global-teardown.ts'),

  /* Web servers: levanta frontend y backend automáticamente antes de los tests */
  /* NOTA: Estos servicios se inician localmente SIN Docker */
  webServer: [
    {
      command: 'npm run dev:server',
      url: `${BACKEND_URL}/api/ping`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      command: 'npm run dev',
      url: FRONTEND_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
  ],
});
