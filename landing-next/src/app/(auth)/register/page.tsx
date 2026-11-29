import { redirect } from 'next/navigation';

/**
 * /register — URL legacy que redirige al registro canónico /signup.
 *
 * Antes esta página usaba AuthContext.signUp → supabase.auth.signUp DIRECTO
 * (sin backend: sin audit log ni metadata consistente) y además el select
 * accountType nunca se enviaba — signUp hardcodeaba user_type:'family'.
 * Ahora es un redirect puro: /signup acepta ?type=<user_type> y lo propaga
 * al backend, y ?next=<ruta interna> para post-registro.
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

const VALID_USER_TYPES = /^[a-z][a-z0-9_-]{0,31}$/i;

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const next = safeInternalPath(params.next);

  const typeRaw = Array.isArray(params.type) ? params.type[0] : params.type;
  const type = typeRaw && VALID_USER_TYPES.test(typeRaw) ? typeRaw : null;

  const query = new URLSearchParams();
  if (next) query.set('next', next);
  if (type) query.set('type', type);
  const qs = query.toString();
  redirect(`/signup${qs ? `?${qs}` : ''}`);
}
