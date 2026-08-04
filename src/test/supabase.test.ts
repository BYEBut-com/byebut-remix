/**
 * Supabase Client Tests
 *
 * Tests Supabase authentication and client functions.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as supabaseModule from '../lib/supabase';

// Mock @supabase/supabase-js
vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    auth: {
      signUp: vi.fn(),
      signInWithPassword: vi.fn(),
      signOut: vi.fn(),
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
      refreshSession: vi.fn(),
    },
  })),
}));

describe('Supabase Client', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('exports supabase client instance', () => {
    expect(supabaseModule.supabase).toBeDefined();
    expect(supabaseModule.supabase.auth).toBeDefined();
  });

  it('exports initial auth state', () => {
    expect(supabaseModule.initialAuthState).toBeDefined();
    expect(supabaseModule.initialAuthState.session).toBeNull();
    expect(supabaseModule.initialAuthState.user).toBeNull();
    expect(supabaseModule.initialAuthState.loading).toBe(true);
  });

  it('exports signUpWithEmail function', () => {
    expect(supabaseModule.signUpWithEmail).toBeInstanceOf(Function);
  });

  it('exports signInWithEmail function', () => {
    expect(supabaseModule.signInWithEmail).toBeInstanceOf(Function);
  });

  it('exports signOut function', () => {
    expect(supabaseModule.signOut).toBeInstanceOf(Function);
  });

  it('exports getCurrentSession function', () => {
    expect(supabaseModule.getCurrentSession).toBeInstanceOf(Function);
  });
});
