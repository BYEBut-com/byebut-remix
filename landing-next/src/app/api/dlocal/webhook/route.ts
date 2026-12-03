/**
 * ByeBut Frontend - dLocal Webhook Endpoint
 *
 * Recibe notificaciones de dLocal y las reenvía al backend Express.
 * URL canonical: {FRONTEND_URL}/api/dlocal/webhook
 * (mismo patrón que /api/mercado-pago/webhook)
 */

import { NextRequest, NextResponse } from 'next/server';
import { getBackendBaseUrl } from '@/lib/backendUrl';

const BACKEND_URL = getBackendBaseUrl();

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();

    const backendResponse = await fetch(`${BACKEND_URL}/api/dlocal/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: request.headers.get('authorization') || '',
        'X-Date': request.headers.get('x-date') || '',
        'X-Login': request.headers.get('x-login') || '',
        'X-Request-ID': request.headers.get('x-request-id') || '',
      },
      body: rawBody,
    });

    const backendText = await backendResponse.text();
    let backendData: Record<string, unknown> = {};
    try {
      backendData = JSON.parse(backendText) as Record<string, unknown>;
    } catch {
      backendData = { response: backendText };
    }

    return NextResponse.json(backendData, { status: backendResponse.status });
  } catch (error) {
    console.error('[dLocal Webhook] Proxy error:', error);
    return NextResponse.json(
      { error: 'WEBHOOK_PROXY_ERROR', message: 'Failed to forward webhook to backend' },
      { status: 502 }
    );
  }
}
