import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default [
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        ecmaFeatures: { jsx: true },
      },
      globals: {
        ...globals.browser,
        ...globals.node,
        ...globals.es2021,
        ...globals.serviceworker,
        React: 'readonly',
      },
    },
    rules: {
      'prefer-const': 'error',
      'no-var': 'error',
      'no-console': ['error', { allow: ['warn', 'error'] }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['../landing-next/**', '../../landing-next/**'],
              message:
                '❌ FORBIDDEN: Cannot import from landing-next in backend',
            },
            {
              group: ['../rust-sidecar/**', '../../rust-sidecar/**'],
              message:
                '❌ FORBIDDEN: Cannot import from rust-sidecar in backend',
            },
            {
              group: ['landing-next/*', 'rust-sidecar/*'],
              message: '❌ FORBIDDEN: Cannot import from other modules',
            },
          ],
        },
      ],
    },
  },
  {
    ignores: [
        '**/node_modules/**',
        '**/dist/**',
        '**/build/**',
        '**/.next/**',
        '**/coverage/**',
        '**/.vercel/**',
        '**/landing-next/**',
        '**/rust-sidecar/**',
        '**/device-agent/**',
        'sdk/**',
        '.kiro/**',
        '.scripts/**',
        '.venv/**',
        'byebut-pwa/**',

        'blockchain/**',
        'dist-valuation/**',
        'htmlcov/**',
        'migrations/**',
        'scripts/**',
        'public/_next/**',
        'public/sw.js',
        'chart-export-*.js',
        'sensitivity-*.js',
        'run-migrations.js',
        'check-*.js',
        'test-*.js',
        'test-*.cjs',
        'test_*.cjs',
        'test-results/**',
        'playwright-report/**',
        '**/coverage/**',
        '**/playwright-report/**',
        '**/test-results/**',
        '**/e2e-test-results/**',
        '**/e2e/**',
        '**/*.test.ts',
        '**/*.test.tsx',
        '**/*.spec.ts',
        '**/*.spec.tsx',
        '**/server/scripts/**',
        '**/tests/**',
        '**/test-*.js',
        '**/test-*.cjs',
        '**/*-test.js',
        '**/*smoke-tests.ts',
        '**/vitest.setup.ts',
        '**/*.backup',
        'api/**',
        'supabase/**',
        'server/executeCriticalMigrations.mjs',
        'server/test_*.js',
        'server/services/mercadoPago/smoke-tests.js',
        'verify-t21.js',
      ],
    },
  {
    files: ['server/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-console': 'warn',
      'no-case-declarations': 'warn',
      'no-empty': 'warn',
      'no-useless-catch': 'warn',
      '@typescript-eslint/ban-ts-comment': 'warn',
      '@typescript-eslint/no-require-imports': 'warn',
      '@typescript-eslint/no-unsafe-function-type': 'warn',
    },
  },
  {
    files: ['landing-next/src/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': 'warn',
      '@typescript-eslint/ban-ts-comment': 'warn',
      'no-console': 'warn',
      'prefer-const': 'warn',
      'no-var': 'warn',
      'no-undef': 'warn',
      'no-empty': 'warn',
      'no-case-declarations': 'warn',
      'no-useless-catch': 'warn',
    },
  },
  prettier,
];
