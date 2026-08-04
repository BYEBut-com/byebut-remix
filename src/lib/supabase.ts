import { createClient, Session, User } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    'Supabase environment variables are missing. ' +
    'Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to your .env file.'
  );
}

export const supabase = createClient(supabaseUrl || '', supabaseAnonKey || '', {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});

// ─── Auth Helpers ───────────────────────────────────────────────────────────

export type AuthState = {
  session: Session | null;
  user: User | null;
  loading: boolean;
};

export const initialAuthState: AuthState = {
  session: null,
  user: null,
  loading: true,
};

/**
 * Get the current auth session (server-safe for SSR)
 */
export async function getCurrentSession(): Promise<Session | null> {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

/**
 * Get the current user
 */
export async function getCurrentUser(): Promise<User | null> {
  const { data } = await supabase.auth.getUser();
  return data.user;
}

/**
 * Sign up with email & password
 */
export async function signUpWithEmail(email: string, password: string, displayName?: string, userType?: 'family' | 'corporate') {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: displayName || email.split('@')[0],
        user_type: userType || 'family',
      },
      emailRedirectTo: undefined, // Desactivar email confirmation temporalmente
    },
  });

  // Handle common Supabase errors with actionable messages
  if (error) {
    const status = (error as any)?.status;

    // 500 — Supabase Cloud issue (SMTP unconfigured or DB trigger error)
    if (status === 500) {
      // Attempt auto-login in case user was already created in auth.users
      const loginAttempt = await signInWithEmail(email, password);
      if (loginAttempt.data?.session || loginAttempt.data?.user) {
        return { data: loginAttempt.data, error: null };
      }

      return {
        data: null,
        error: {
          ...error,
          message: 'Error 500 de Supabase: El servidor de Auth tiene un problema de SMTP o Trigger SQL. Si ya te habías registrado, intenta "Iniciar sesión".',
        },
      };
    }
    // User already exists → try login automatically
    if (error.message?.includes('already registered') || error.message?.includes('User already registered')) {
      const loginAttempt = await signInWithEmail(email, password);
      if (loginAttempt.data?.session || loginAttempt.data?.user) {
        return { data: loginAttempt.data, error: null };
      }
      return { data: null, error: { ...error, message: 'Este correo ya está registrado. Por favor inicia sesión.' } };
    }
  }

  // Si el registro fue exitoso pero no hay sesión (email confirmation), crear usuario manualmente
  if (data?.user && !data.session) {
    try {
      await supabase.from('profiles').insert({
        id: data.user.id,
        email: data.user.email,
        display_name: displayName || email.split('@')[0],
        user_type: userType || 'family',
        created_at: new Date().toISOString(),
      });
    } catch (err) {
      console.warn('Failed to create user in public.users:', err);
    }
  }

  return { data, error };
}

/**
 * Sign in with email & password
 */
export async function signInWithEmail(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  return { data, error };
}

/**
 * Sign out
 */
export async function signOut() {
  const { error } = await supabase.auth.signOut();
  return { error };
}

/**
 * Sign in with Google
 */
export async function signInWithGoogle() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
    },
  });
  return { data, error };
}

/**
 * Reset password
 */
export async function resetPassword(email: string) {
  const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/auth/callback`,
  });
  return { data, error };
}

/**
 * Update user profile
 */
export async function updateProfile(updates: { display_name?: string; avatar_url?: string }) {
  const { data, error } = await supabase.auth.updateUser({
    data: updates,
  });
  return { data, error };
}
