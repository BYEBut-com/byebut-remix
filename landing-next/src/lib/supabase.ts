import { createClient, Session, User, AuthChangeEvent } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
// Soporta la nueva sb_publishable_ key y la legacy anon JWT key como fallback
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Validar que la URL sea válida antes de crear el cliente
const isValidUrl = (url: string | undefined): boolean => {
  if (!url) return false;
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
};

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    'Supabase environment variables are missing. ' +
      'Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to your .env file.'
  );
}

// Solo crear el cliente si tenemos una URL válida
export const supabase =
  isValidUrl(supabaseUrl) && supabaseAnonKey
    ? createClient(supabaseUrl!, supabaseAnonKey, {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: true,
        },
      })
    : null;

// ─── Auth State Types ────────────────────────────────────────────────────────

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

// ─── Session & User ──────────────────────────────────────────────────────────

/**
 * Get the current auth session (server-safe for SSR)
 */
export async function getCurrentSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session;
}

/**
 * Get the current user
 */
export async function getCurrentUser(): Promise<User | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user;
}

// ─── Email / Password ────────────────────────────────────────────────────────

/**
 * Sign up with email & password
 */
export async function signUpWithEmail(
  email: string,
  password: string,
  displayName?: string,
  userType?: 'family' | 'corporate'
) {
  if (!supabase) {
    return { data: null, error: { message: 'Supabase no está configurado' } };
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: displayName || email.split('@')[0],
        displayName: displayName || email.split('@')[0],
        user_type: userType || 'family',
        account_type: userType || 'family',
        country: 'UY',
        onboarding_completed: false,
      },
    },
  });

  if (error) {
    const status = (error as { status?: number } | null)?.status;

    // 500 — Supabase Cloud issue (SMTP unconfigured or DB trigger error)
    if (status === 500) {
      const loginAttempt = await signInWithEmail(email, password);
      if (loginAttempt.data?.session || loginAttempt.data?.user) {
        return { data: loginAttempt.data, error: null };
      }
      return {
        data: null,
        error: {
          ...error,
          message:
            'Error 500 de Supabase: El servidor de Auth tiene un problema de SMTP o Trigger SQL. Si ya te habías registrado, intenta "Iniciar sesión".',
        },
      };
    }

    // User already exists → try login automatically
    if (
      error.message?.includes('already registered') ||
      error.message?.includes('User already registered')
    ) {
      const loginAttempt = await signInWithEmail(email, password);
      if (loginAttempt.data?.session || loginAttempt.data?.user) {
        return { data: loginAttempt.data, error: null };
      }
      return {
        data: null,
        error: { ...error, message: 'Este correo ya está registrado. Por favor inicia sesión.' },
      };
    }
  }

  // Si el registro fue exitoso pero no hay sesión (email confirmation), crear perfil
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
      console.warn('Failed to create user in public.profiles:', err);
    }
  }

  return { data, error };
}

/**
 * Sign in with email & password
 */
export async function signInWithEmail(email: string, password: string) {
  if (!supabase) {
    return { data: null, error: { message: 'Supabase no está configurado' } };
  }
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  return { data, error };
}

/**
 * Sign out
 */
export async function signOut() {
  if (!supabase) {
    return { error: { message: 'Supabase no está configurado' } };
  }
  const { error } = await supabase.auth.signOut();
  return { error };
}

// ─── OAuth ───────────────────────────────────────────────────────────────────

/**
 * Sign in with Google
 * Usa el flujo OAuth estándar de Supabase Auth
 */
export async function signInWithGoogle() {
  if (!supabase) {
    return { data: null, error: { message: 'Supabase no está configurado' } };
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
      queryParams: {
        access_type: 'offline',
        prompt: 'consent',
      },
    },
  });

  return { data, error };
}

/**
 * Sign in with Google usando ID Token (Google One Tap)
 * Esta función es útil cuando usas el Google Identity Services
 */
export async function signInWithGoogleIdToken(idToken: string, nonce?: string) {
  if (!supabase) {
    return { data: null, error: { message: 'Supabase no está configurado' } };
  }

  const options: any = {
    provider: 'google',
    token: idToken,
  };

  if (nonce) {
    options.nonce = nonce;
  }

  const { data, error } = await supabase.auth.signInWithIdToken(options);

  return { data, error };
}

/**
 * Sign in with Facebook
 * Usa el flujo OAuth estándar de Supabase Auth
 */
export async function signInWithFacebook() {
  if (!supabase) {
    return { data: null, error: { message: 'Supabase no está configurado' } };
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'facebook',
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
    },
  });

  return { data, error };
}

// ─── Password Reset ──────────────────────────────────────────────────────────

/**
 * Send password reset email
 */
export async function resetPassword(email: string) {
  if (!supabase) {
    return { data: null, error: { message: 'Supabase no está configurado' } };
  }
  const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/auth/callback?mode=recovery`,
  });
  return { data, error };
}

// ─── Profile ─────────────────────────────────────────────────────────────────

/**
 * Update user profile metadata
 */
export async function updateProfile(updates: { display_name?: string; avatar_url?: string }) {
  if (!supabase) {
    return { data: null, error: { message: 'Supabase no está configurado' } };
  }
  const { data, error } = await supabase.auth.updateUser({ data: updates });
  return { data, error };
}

// ─── Phone OTP Auth ──────────────────────────────────────────────────────────

/**
 * Envía un OTP vía SMS al número de teléfono indicado.
 * El número debe incluir código de país: +54911XXXXXXXX
 *
 * Requiere que Phone Auth esté habilitado en:
 * Dashboard → Authentication → Providers → Phone
 * y un proveedor SMS configurado (Twilio / Vonage).
 */
export async function sendPhoneOTP(phone: string) {
  if (!supabase) {
    return { data: null, error: { message: 'Supabase no está configurado' } };
  }
  const { data, error } = await supabase.auth.signInWithOtp({ phone });
  return { data, error };
}

/**
 * Verifica el código OTP de 6 dígitos recibido por SMS.
 *
 * @param phone  - Número en formato E.164: +54911XXXXXXXX
 * @param token  - Código de 6 dígitos recibido por SMS
 */
export async function verifyPhoneOTP(phone: string, token: string) {
  if (!supabase) {
    return { data: null, error: { message: 'Supabase no está configurado' } };
  }
  const { data, error } = await supabase.auth.verifyOtp({ phone, token, type: 'sms' });
  return { data, error };
}

/**
 * Actualiza el número de teléfono del usuario autenticado.
 * Envía un OTP al nuevo número que debe verificarse con verifyPhoneChange().
 */
export async function updatePhone(newPhone: string) {
  if (!supabase) {
    return { data: null, error: { message: 'Supabase no está configurado' } };
  }
  const { data, error } = await supabase.auth.updateUser({ phone: newPhone });
  return { data, error };
}

/**
 * Verifica el OTP enviado al nuevo número de teléfono durante un cambio.
 */
export async function verifyPhoneChange(phone: string, token: string) {
  if (!supabase) {
    return { data: null, error: { message: 'Supabase no está configurado' } };
  }
  const { data, error } = await supabase.auth.verifyOtp({ phone, token, type: 'phone_change' });
  return { data, error };
}

// ─── Auth State Listener ─────────────────────────────────────────────────────

/**
 * Subscribe to authentication state changes.
 * Returns an unsubscribe function. No-ops when Supabase is not configured.
 */
export function onAuthStateChange(
  callback: (event: AuthChangeEvent, session: Session | null) => void
): () => void {
  if (!supabase) return () => {};
  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((event, session) => callback(event, session));
  return () => subscription.unsubscribe();
}
