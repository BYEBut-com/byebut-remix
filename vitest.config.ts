import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts', './server/vitest.setup.ts'],
    css: true,
    exclude: ['node_modules', 'dist', '.idea', '.git', '.cache', 'rust-sidecar', 'e2e', 'landing-next'],
    include: ['**/*.{test,spec}.?(c|m)[jt]s?(x)', 'server/tests/**/*.test.ts', 'server/services/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      // Reporte HTML en coverage/
      reportsDirectory: './coverage',
      // Rutas críticas: hooks, API client, crypto, key components
      include: [
        'src/hooks/**/*.{ts,tsx}',
        'src/lib/api.ts',
        'src/lib/supabase.ts',
        'src/lib/crypto/**/*.{ts,tsx}',
        'src/components/SwarmDecisionPanel.tsx',
        'src/components/FamilyDashboard.tsx',
        'src/components/AuthModal.tsx',
        'src/components/AuthenticationSystem.tsx',
      ],
      exclude: [
        'node_modules',
        'src/test/**',
        '**/*.d.ts',
        '**/*.config.*',
        'src/main.tsx',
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
