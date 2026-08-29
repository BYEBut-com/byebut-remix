/**
 * Vitest Configuration for E2E Tests
 *
 * Configuración específica para los tests E2E unificados del sistema.
 * Incluye mocks de Supabase, email service, y otras dependencias externas.
 */

import { defineConfig } from 'vitest/config'
import path from 'path'

export default defineConfig({
  test: {
    // Environment node para tests que usan HTTP/network
    environment: 'node',

    // Root dir para tests
    root: path.resolve(__dirname, '../..'),
    include: ['tests/e2e/**/*.test.ts'],
    exclude: ['node_modules', 'dist', '.idea', '.git', '.cache'],

    // Timeout de 30 segundos para tests E2E (pueden ser lentos)
    testTimeout: 30000,

    // Setup files
    setupFiles: ['./server/vitest.setup.ts'],

    // Global mocking enabled
    globals: true,

    // Coverage
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['server/**/*.ts', 'device-agent/**/*.py'],
      exclude: [
        'node_modules/',
        'dist/',
        'server/dist/',
        '**/*.test.ts',
        '**/__tests__/**',
      ],
      all: false,
      lines: 70,
      functions: 70,
      branches: 70,
      statements: 70,
    },

    // Reporters
    reporters: ['verbose'],

    // Threads (desabilitar para E2E ya que puede causar problemas de conexión)
    threads: false,
    isolate: true,
    singleThread: true,

    // Globals
    globals: true,

    // Hooks
    hookTimeout: 10000,

    // Environment variables
    env: {
      DATABASE_URL:
        process.env.DATABASE_URL ||
        'postgresql://postgres:postgres@localhost:5432/byebut_test',
      SUPABASE_URL: process.env.SUPABASE_URL || 'http://localhost:54321',
      SUPABASE_ANON_KEY:
        process.env.SUPABASE_ANON_KEY || 'test-anon-key',
      SUPABASE_SERVICE_ROLE_KEY:
        process.env.SUPABASE_SERVICE_ROLE_KEY || 'test-service-key',
      JWT_SECRET: process.env.JWT_SECRET || 'test-secret',
      DEVICE_JWT_SECRET: process.env.DEVICE_JWT_SECRET || 'test-device-secret',
      NODE_ENV: 'test',
    },
  },

  resolve: {
    alias: {
      '@': path.resolve(__dirname, '../../src'),
      '@server': path.resolve(__dirname, '../../server'),
      '@device-agent': path.resolve(__dirname, '../../device-agent'),
    },
  },
})
