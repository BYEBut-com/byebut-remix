import { redirect } from 'next/navigation';

/**
 * /login — URL legacy que redirige al formulario canónico /auth?mode=login.
 *
 * Antes esta página usaba AuthContext.signIn → supabase.auth.signInWithPassword
 * DIRECTO, esquivando el backend (MFA challenge, audit log, rate limiter,
 * ADMIN_EMAILS). Ahora es un redirect puro: todo el flujo pasa por
 * useAuthStore → POST /api/auth/login.
 *
 * Preserva ?next=<ruta interna> (p.ej. /login?next=/factcheck) con la misma
 * validación anti-open-redirect que los forms canónicos.
 */
function safeInternalPath(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return null;
  try {
    const decoded = decodeURIComponent(raw);
    if (decoded.startsWith('/') && !decoded.startsWith('//')) return decoded;
  } catch {
    /* noop */
  }
  return null;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const next = safeInternalPath(params.next);
  redirect(next ? `/auth?mode=login&next=${encodeURIComponent(next)}` : '/auth?mode=login');
}
