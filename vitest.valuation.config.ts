import { defineConfig } from 'vitest/config';
import path from 'path';
import { fileURLToPath } from 'node:url';

const configDirectory = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    css: true,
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
    ],
    include: ['src/test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      reportsDirectory: './coverage/valuation',
      include: ['src/**/*.ts'],
      exclude: ['node_modules', '**/*.d.ts', '**/*.config.*', '**/*.test.ts'],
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
      '@': path.resolve(configDirectory, 'landing-next/src'),
    },
  },
});
