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

export default async function AuthLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const next = safeInternalPath(params.next);
  redirect(next ? `/auth?mode=login&next=${encodeURIComponent(next)}` : '/auth?mode=login');
}
