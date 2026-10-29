/**
 * Vitest config for integration & E2E tests.
 *
 * Prerequisites before running:
 *   - Express backend on localhost:3002 (`npm run dev:server`)
 *   - Rust sidecar on localhost:8080 (`cargo run` in rust-sidecar/)
 *   - Redis (optional, tests degrade gracefully)
 *   - Supabase env vars in .env.test
 *
 * Run with: npm run test:integration
 */
import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./server/vitest.setup.ts'],
    testTimeout: 30000, // Integration tests can be slow
    include: [
      'server/tests/integration.test.ts',
      'server/tests/devices-http.test.ts',
      'server/services/rustBridge.test.ts',
      'tests/e2e/**/*.test.{ts,tsx}',
      'tests/integration/**/*.test.{ts,tsx}',
    ],
    exclude: ['node_modules/**', 'rust-sidecar/**', 'device-agent/**', '.next/**'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
