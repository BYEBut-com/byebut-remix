import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./server/vitest.setup.ts'],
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
    include: [
      'server/tests/**/*.test.ts',
      'server/services/**/*.test.ts',
      'server/middleware/**/*.test.ts',
      'server/routes/**/*.test.ts',
      'server/scripts/**/*.test.ts',
      'server/utils/**/*.test.ts',
      'tests/**/*.test.{ts,tsx}',
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      // Reporte HTML en coverage/
      reportsDirectory: './coverage',
      // Rutas críticas: landing-next components, server services, hooks, API client, crypto
      include: [
        'landing-next/src/hooks/**/*.{ts,tsx}',
        'landing-next/src/lib/**/*.{ts,tsx}',
        'landing-next/src/components/**/*.{ts,tsx}',
        'landing-next/src/contexts/**/*.{ts,tsx}',
        'server/services/**/*.ts',
        'server/middleware/**/*.ts',
        'server/routes/**/*.ts',
        'tests/**/*.ts',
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
      '@': path.resolve(__dirname, '.'),
    },
  },
});
