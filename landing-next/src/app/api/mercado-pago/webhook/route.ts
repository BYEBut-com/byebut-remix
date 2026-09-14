/**
 * ByeBut Frontend - Mercado Pago Webhook Endpoint
 * 
 * Este endpoint recibe notificaciones de Mercado Pago y las reenvía al backend
 * URL canonical: {FRONTEND_URL}/api/mercado-pago/webhook
 */

import { NextRequest, NextResponse } from 'next/server';
import { getBackendBaseUrl } from '@/lib/backendUrl';

// Configuración
const BACKEND_URL = getBackendBaseUrl();

export async function POST(request: NextRequest) {
  try {
    // Obtener el cuerpo de la solicitud como texto para verificación de firma
    const rawBody = await request.text();
    const body = JSON.parse(rawBody);

    // Extraer información del evento
    const eventId = body.id || `evt-${Date.now()}`;
    const topic = body.topic || body.type || 'payment';
    const resource = body.resource || body.data?.id || '';

    console.log('[MercadoPago Webhook] Received event:', {
      id: eventId,
      topic,
      resource,
      action: body.action,
    });

    // Reenviar al backend para procesamiento
    const backendResponse = await fetch(`${BACKEND_URL}/api/v1/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Signature': request.headers.get('x-signature') || '',
        'X-Timestamp': request.headers.get('x-timestamp') || '',
        'X-Request-ID': request.headers.get('x-request-id') || eventId,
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

    console.log('[MercadoPago Webhook] Backend response:', {
      status: backendResponse.status,
      handled: backendData.handled,
      action: backendData.action,
    });

    return NextResponse.json({
      received: true,
      ...backendData,
    }, { status: backendResponse.ok ? 200 : 502 });

  } catch (error) {
    console.error('[MercadoPago Webhook] Error processing webhook:', error);
    
    return NextResponse.json({
      received: true,
      error: error instanceof Error ? error.message : 'Unknown error',
    }, { status: 500 });
  }
}

// Mercado Pago también envía peticiones HEAD para verificar el endpoint
export async function HEAD() {
  return new NextResponse(null, { status: 200 });
}

// GET para verificar que el endpoint está activo
export async function GET() {
  return NextResponse.json({
    status: 'active',
    service: 'mercadopago-webhook',
    timestamp: new Date().toISOString(),
  });
}
