import { defineConfig, type TestProjectConfiguration } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dirname = __dirname;
const storybookConfigDir = path.join(dirname, '.storybook');
const hasStorybookConfig =
  fs.existsSync(path.join(storybookConfigDir, 'main.ts')) ||
  fs.existsSync(path.join(storybookConfigDir, 'main.js')) ||
  fs.existsSync(path.join(storybookConfigDir, 'main.mts')) ||
  fs.existsSync(path.join(storybookConfigDir, 'main.mjs'));

const storybookProjects: TestProjectConfiguration[] = hasStorybookConfig
  ? [
      {
        extends: true,
        plugins: [
          // The plugin will run tests for the stories defined in your Storybook config
          // See options at: https://storybook.js.org/docs/next/writing-tests/integrations/vitest-addon#storybooktest
          storybookTest({
            configDir: storybookConfigDir,
          }),
        ],
        test: {
          name: 'storybook',
          browser: {
            enabled: true,
            headless: true,
            provider: playwright({}),
            instances: [
              {
                browser: 'chromium',
              },
            ],
          },
        },
      },
    ]
  : [];
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      reportsDirectory: './coverage',
      // Rutas críticas del frontend: componentes, hooks, lib, contexts
      include: [
        'src/components/**/*.{ts,tsx}',
        'src/hooks/**/*.{ts,tsx}',
        'src/lib/**/*.{ts,tsx}',
        'src/contexts/**/*.{ts,tsx}',
        'src/app/**/*.{ts,tsx}',
      ],
      exclude: [
        'node_modules/**',
        '**/*.d.ts',
        '**/*.config.*',
        '**/*.test.ts',
        '**/*.test.tsx',
        '**/*.spec.ts',
        '**/*.spec.tsx',
        'e2e/**',
        'src/app/**/layout.tsx',
        'src/app/**/error.tsx',
        'src/app/**/loading.tsx',
        'src/app/**/not-found.tsx',
      ],
      // Umbral mínimo: 60% en rutas críticas (frontend)
      thresholds: {
        lines: 60,
        functions: 55,
        branches: 50,
        statements: 60,
      },
    },
    projects: [
      {
        extends: true,
        test: {
          environment: 'jsdom',
          setupFiles: ['./vitest.setup.ts'],
          globals: true,
          css: true,
          // Excluir explícitamente node_modules y otros directorios
          exclude: [
            'node_modules/**',
            'dist/**',
            '.next/**',
            'out/**',
            'e2e/**',
            '**/*.config.ts',
            'tests/e2e/**',
            '**/route.test.ts',
          ],
          // Incluir solo los tests de tu código fuente
          include: [
            'src/**/*.{test,spec}.{ts,tsx,js,jsx}',
            'tests/**/*.{test,spec}.{ts,tsx,js,jsx}',
            '__tests__/**/*.{test,spec}.{ts,tsx,js,jsx}',
          ],
        },
      },
      ...storybookProjects,
    ],
  },
});
