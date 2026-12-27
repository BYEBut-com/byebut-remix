/**
 * Cloudflare Turnstile — verificación server-side.
 *
 * Si TURNSTILE_SECRET_KEY no está configurada, la verificación se omite
 * (dev/local). En producción la key debe estar seteada y el token es
 * obligatorio en los endpoints protegidos.
 */

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export function isTurnstileConfigured(): boolean {
  return Boolean(process.env.TURNSTILE_SECRET_KEY);
}

export async function verifyTurnstileToken(
  token: string | undefined | null,
  remoteip?: string | null
): Promise<{ ok: boolean; reason?: 'missing' | 'failed' | 'unavailable' }> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return { ok: true };

  if (!token) return { ok: false, reason: 'missing' };

  try {
    const res = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        secret,
        response: token,
        ...(remoteip ? { remoteip } : {}),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { success?: boolean };
    return data.success ? { ok: true } : { ok: false, reason: 'failed' };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}
