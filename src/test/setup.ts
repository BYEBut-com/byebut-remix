import '@testing-library/jest-dom';
import { cleanup } from '@testing-library/react';
import { afterEach, vi, beforeEach } from 'vitest';

// Cleanup after each test
afterEach(() => {
  cleanup();
});

// Mock Web Crypto API for crypto tests
const mockSubtle = {
  generateKey: vi.fn(),
  importKey: vi.fn(),
  exportKey: vi.fn(),
  encrypt: vi.fn(),
  decrypt: vi.fn(),
  deriveKey: vi.fn(),
  digest: vi.fn(),
};

const mockCrypto = {
  subtle: mockSubtle,
  getRandomValues: vi.fn((array: Uint8Array) => {
    for (let i = 0; i < array.length; i++) {
      array[i] = Math.floor(Math.random() * 256);
    }
    return array;
  }),
  randomUUID: vi.fn(() => 'test-uuid-' + Math.random().toString(36).slice(2)),
};

beforeEach(() => {
  // Setup global crypto mock
  Object.defineProperty(globalThis, 'crypto', {
    value: mockCrypto,
    writable: true,
    configurable: true,
  });
});

afterEach(() => {
  vi.resetAllMocks();
});