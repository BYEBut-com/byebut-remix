import path from 'path';
import fs from 'fs';

const envTestPath = path.resolve(__dirname, '.env.test');
if (fs.existsSync(envTestPath)) {
  process.loadEnvFile(envTestPath);
}

/**
 * Vitest Setup File - Landing Next
 * Configures testing environment for Next.js frontend
 */

import '@testing-library/jest-dom';
import { expect, afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import React from 'react';

// Cleanup after each test
afterEach(() => {
  cleanup();
});

// Mock Next.js router
vi.mock('next/navigation', () => ({
  useRouter: vi.fn(() => ({
    push: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
    back: vi.fn(),
    pathname: '/',
    query: {},
  })),
  usePathname: vi.fn(() => '/'),
  useSearchParams: vi.fn(() => new URLSearchParams()),
  useParams: vi.fn(() => ({})),
}));

// Mock Next.js Image
vi.mock('next/image', () => ({
  default: ({ src, alt, ...rest }: any) => React.createElement('img', { src, alt, ...rest }),
}));

// Mock Supabase client for frontend
vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => Promise.resolve({ data: [], error: null })),
        single: vi.fn(() => Promise.resolve({ data: null, error: null })),
      })),
      insert: vi.fn(() => Promise.resolve({ data: [], error: null })),
      update: vi.fn(() => ({
        eq: vi.fn(() => Promise.resolve({ data: [], error: null })),
      })),
      delete: vi.fn(() => ({
        eq: vi.fn(() => Promise.resolve({ data: [], error: null })),
      })),
    })),
    auth: {
      getSession: vi.fn(() => Promise.resolve({ data: { session: null }, error: null })),
      getUser: vi.fn(() => Promise.resolve({ data: { user: null }, error: null })),
      setSession: vi.fn(() =>
        Promise.resolve({ data: { session: null, user: null }, error: null })
      ),
      signIn: vi.fn(() => Promise.resolve({ data: {}, error: null })),
      signOut: vi.fn(() => Promise.resolve({ error: null })),
    },
  })),
}));

// Mock canvas-confetti
vi.mock('canvas-confetti', () => ({
  default: vi.fn(),
}));

// Mock next-intl
vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => 'es',
  NextIntlClientProvider: ({ children }: any) => children,
}));

// Compatibility polyfill for @hookform/resolvers/zod with Zod 4 issues/errors
import { z } from 'zod';
try {
  z.string().parse(123);
} catch (e: any) {
  const proto = Object.getPrototypeOf(e);
  if (proto && !Object.getOwnPropertyDescriptor(proto, 'errors')) {
    Object.defineProperty(proto, 'errors', {
      get() {
        return this.issues ? [...this.issues] : [];
      },
      configurable: true,
    });
  }
}
