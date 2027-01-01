import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3102';

export const runtime = 'nodejs';
export const maxDuration = 10;

/**
 * PUT /api/user/profile — proxy same-origin al backend Express.
 *
 * Existe porque `auth-store.updateUserProfile` llama a `/api/user/profile`:
 * en dev resuelve a Express (:3102) pero en prod apiBase es same-origin y
 * este route handler es el que evita el 404. Reenvía Authorization y la
 * cookie `byebut_session` (requireAuth de Express acepta ambas).
 */
export async function PUT(request: NextRequest) {
  try {
    const body = await request.text();

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const authorization = request.headers.get('authorization');
    const cookie = request.headers.get('cookie');
    if (authorization) headers.Authorization = authorization;
    if (cookie) headers.Cookie = cookie;

    const response = await fetch(`${BACKEND_URL}/api/user/profile`, {
      method: 'PUT',
      headers,
      body,
    });

    const data = await response.text();
    return new NextResponse(data, {
      status: response.status,
      headers: { 'Content-Type': response.headers.get('content-type') || 'application/json' },
    });
  } catch (error) {
    console.error('[api/user/profile] Proxy error:', error);
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 502 });
  }
}
