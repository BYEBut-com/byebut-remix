import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    // server/vitest.setup.ts: mocks globales del backend.
    // landing-next/vitest.setup.ts: mocks de next/navigation, next/image,
    // supabase-js, canvas-confetti y next-intl — sin él, los tests de
    // landing-next que corren bajo este config fallan con "app router is
    // not mounted" (useRouter sin contexto).
    setupFiles: ['./server/vitest.setup.ts', './landing-next/vitest.setup.ts'],
    css: true,
    // Unit tests only: service logic, middleware, route handlers with mocks.
    // Tests that require a running backend (localhost:3002/4000) live in
    // vitest.config.integration.ts and run via `npm run test:integration`.
    include: [
      'server/services/**/*.test.ts',
      'server/middleware/**/*.test.ts',
      'server/routes/**/*.test.ts',
      'server/scripts/**/*.test.ts',
      'server/utils/**/*.test.ts',
      'server/tests/unit/**/*.test.ts',
      'server/tests/*.test.ts',
      'landing-next/src/**/*.test.ts',
      'landing-next/src/**/*.test.tsx',
    ],
    exclude: [
      'node_modules/**',
      'dist/**',
      '.idea/**',
      '.git/**',
      '.cache/**',
      'rust-sidecar/**',
      'e2e/**',
      '.next/**',
      'out/**',
      'device-agent/**',
      '**/*.config.ts',
      // Require backend at localhost:3002/4000 — use test:integration
      'server/tests/integration.test.ts',
      'server/tests/devices-http.test.ts',
      // Require backend at localhost:3002/4000 or live Supabase/sidecar —
      // use test:integration or run manually.
      'server/tests/rls-integration.test.ts',
      'server/tests/rust-bridge-latency.test.ts',
      'server/tests/mercadoPago.e2e.test.ts',
      // Exploración de bug de subscriptions (Phase 1): espera el error
      // "not yet implemented" que ya no existe — el subscribe ahora pasa por
      // assertOrgAccess y necesita Supabase real. Artefacto de diagnóstico,
      // no unit test.
      'server/tests/graphql-subscriptions-bug-condition.test.ts',
      // Requires a running Rust sidecar; keep it out of the mocked unit suite.
      'server/services/rustBridge.test.ts',
      'tests/e2e/**',
      'tests/integration/**',
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      reportsDirectory: './coverage',
      include: [
        'landing-next/src/hooks/**/*.{ts,tsx}',
        'landing-next/src/lib/**/*.{ts,tsx}',
        'landing-next/src/components/**/*.{ts,tsx}',
        'landing-next/src/contexts/**/*.{ts,tsx}',
        'server/services/**/*.ts',
        'server/middleware/**/*.ts',
        'server/routes/**/*.ts',
      ],
      exclude: [
        'node_modules',
        '**/*.d.ts',
        '**/*.config.*',
        '**/*.test.ts',
        '**/*.test.tsx',
        '**/*.spec.ts',
        '**/*.spec.tsx',
        'rust-sidecar/**',
        'e2e/**',
        'device-agent/**',
      ],
      // Umbral mínimo: 60% en rutas críticas (Mejora continua)
      thresholds: {
        lines: 60,
        functions: 55,
        branches: 50,
        statements: 60,
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './landing-next/src'),
    },
  },
});
