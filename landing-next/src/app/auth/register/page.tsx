import { redirect } from 'next/navigation';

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

export default async function AuthRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const next = safeInternalPath(params.next);

  const typeRaw = Array.isArray(params.type) ? params.type[0] : params.type;
  const type = typeRaw && VALID_USER_TYPES.test(typeRaw) ? typeRaw : null;

  // ?plan= también viaja: /signup ahora es el form unificado y el badge +
  // checkout post-registro dependen de este parámetro.
  const planRaw = Array.isArray(params.plan) ? params.plan[0] : params.plan;
  const plan = planRaw && /^[a-z0-9-]{1,40}$/i.test(planRaw) ? planRaw : null;

  const query = new URLSearchParams();
  query.set('mode', 'register');
  if (next) query.set('next', next);
  if (type) query.set('type', type);
  if (plan) query.set('plan', plan);
  redirect(`/signup?${query.toString()}`);
}
