import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default [
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
      },
      globals: {
        console: 'readonly',
        process: 'readonly',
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
    ],
  },
  prettier,
];
