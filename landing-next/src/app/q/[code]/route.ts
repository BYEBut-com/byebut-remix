import { NextResponse } from 'next/server';
import { getBackendBaseUrl } from '@/lib/backendUrl';

/**
 * GET /q/:code — redirect de QR offline (Dogfood Ads).
 *
 * byebut.com/q/* lo sirve el landing (Next). La lógica real vive en
 * Express (`/q/:code` en server/routes/growth.ts): valida formato,
 * busca el asset, verifica firma/expiry, inserta `qr_scan` en
 * growth_attribution_events y responde 302 con UTMs.
 *
 * Este handler solo proxea: forwards al backend y devuelve su redirect.
 * Si el backend no responde, cae a la home con UTMs mínimos (nunca 500
 * al usuario que escaneó un QR físico).
 */
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const backend = getBackendBaseUrl();

  try {
    const upstream = await fetch(`${backend}/q/${encodeURIComponent(code)}`, {
      redirect: 'manual',
      signal: AbortSignal.timeout(8_000),
      headers: { 'user-agent': request.headers.get('user-agent') || '' },
    });
    const location = upstream.headers.get('location');
    if (location) {
      return NextResponse.redirect(location, 302);
    }
    // Sin location (404/410/403 del backend) → respetar status si es claro.
    if (upstream.status === 410) return new NextResponse('Código expirado', { status: 410 });
    if (upstream.status === 403) return new NextResponse('Firma inválida', { status: 403 });
  } catch {
    // backend caído — degradar a home
  }

  const fallback = new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://byebut.com/');
  fallback.searchParams.set('qr', code);
  fallback.searchParams.set('utm_source', 'qr_offline');
  fallback.searchParams.set('utm_medium', 'offline');
  return NextResponse.redirect(fallback.toString(), 302);
}
