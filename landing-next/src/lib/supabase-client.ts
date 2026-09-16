/**
 * Supabase Client Configuration (Browser)
 * 
 * Supabase initialization for Next.js (App Router) browser client.
 * Uses NEXT_PUBLIC environment variables (safe to expose).
 * 
 * Task: 1.8 Implement Supabase Auth integration
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §6.2 API Authentication
 */

import { createClient, type Provider } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase environment variables. ' +
    'Please set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'
  );
}

/**
 * Supabase client for browser (uses anon key for client-side operations)
 * 
 * - Uses Row-Level Security (RLS) policies for security
 * - JWT from browser can be used to access data
 * - All queries respect RLS policies automatically
 */
export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
  global: {
    headers: {
      'X-Client-Info': 'byebut-dashboard/1.0.0',
    },
  },
});

/**
 * Get current authenticated user
 * 
 * @returns Current user or null if not authenticated
 */
export async function getCurrentUser() {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error) {
    if (error.name !== 'AuthSessionMissingError') {
      console.error('Error getting current user:', error);
    }
    return null;
  }

  return user;
}

/**
 * Get current session
 * 
 * @returns Current session or null if not authenticated
 */
export async function getCurrentSession() {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error) {
    console.error('Error getting session:', error);
    return null;
  }

  return session;
}

/**
 * Sign up new user with email/password
 * 
 * @param email - User email
 * @param password - User password
 * 
 * @returns Object with user, session, or error
 * 
 * @example
 * const { user, session, error } = await signUp('user@example.com', 'password123');
 */
export async function signUp(email: string, password: string) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${window.location.origin}/auth/callback`,
      data: {
        display_name: email.split('@')[0],
      },
    },
  });

  return { user: data.user, session: data.session, error };
}

/**
 * Sign in user with email/password
 * 
 * @param email - User email
 * @param password - User password
 * 
 * @returns Object with user, session, or error
 * 
 * @example
 * const { user, session, error } = await signIn('user@example.com', 'password123');
 */
export async function signIn(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  return { user: data.user, session: data.session, error };
}

/**
 * Sign in with OAuth provider
 * 
 * @param provider - OAuth provider ('google', 'github', 'discord', etc.)
 * 
 * @returns Object with URL to redirect or error
 * 
 * @example
 * const { url, error } = await signInWithOAuth('google');
 * if (url) window.location.href = url;
 */
export async function signInWithOAuth(
  provider: Provider
) {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
    },
  });

  return { url: data?.url, error };
}

/**
 * Sign out current user
 * 
 * @returns Error if sign out fails, null otherwise
 */
export async function signOut() {
  const { error } = await supabase.auth.signOut();
  return error;
}

/**
 * Reset password for user
 * 
 * @param email - User email
 * 
 * @returns Error if reset fails, null otherwise
 */
export async function resetPassword(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/auth/reset-password`,
  });

  return error;
}

/**
 * Update user password
 * 
 * @param newPassword - New password
 * 
 * @returns Error if update fails, null otherwise
 */
export async function updatePassword(newPassword: string) {
  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  });

  return error;
}

/**
 * Update user profile (metadata)
 * 
 * @param userData - User metadata to update
 * 
 * @returns Updated user data or error
 * 
 * @example
 * const { user, error } = await updateUserProfile({ 
 *   data: { display_name: 'John Doe' }
 * });
 */
export async function updateUserProfile(
  userData: Record<string, any>
) {
  const { data, error } = await supabase.auth.updateUser(userData);

  return { user: data.user, error };
}

/**
 * Listen for authentication state changes
 * 
 * @param callback - Function called when auth state changes
 * 
 * @returns Unsubscribe function
 * 
 * @example
 * const unsubscribe = onAuthStateChange((event, session) => {
 *   console.log('Auth state changed:', event, session);
 * });
 * // Call unsubscribe() to stop listening
 */
export function onAuthStateChange(
  callback: (event: string, session: any) => void
) {
  const { data: { subscription } } = supabase.auth.onAuthStateChange(
    (event, session) => {
      callback(event, session);
    }
  );

  return () => subscription?.unsubscribe();
}

/**
 * Refresh access token (called automatically by client, but available manually too)
 * 
 * @returns New session or error
 */
export async function refreshSession() {
  const { data, error } = await supabase.auth.refreshSession();

  return { session: data.session, error };
}
