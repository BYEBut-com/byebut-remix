/**
 * ByeBut Frontend - Mercado Pago Webhook Endpoint
 * 
 * Este endpoint recibe notificaciones de Mercado Pago y las reenvía al backend
 * URL canonical: {FRONTEND_URL}/api/mercado-pago/webhook
 */

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getBackendBaseUrl } from '@/lib/backendUrl';

// Configuración
const WEBHOOK_SECRET = process.env.MERCADOPAGO_WEBHOOK_SECRET || '';
const BACKEND_URL = getBackendBaseUrl();

export async function POST(request: NextRequest) {
  try {
    // Obtener el cuerpo de la solicitud como texto para verificación de firma
    const rawBody = await request.text();
    const body = JSON.parse(rawBody);

    // Verificar firma de Mercado Pago si está configurada la clave secreta
    if (WEBHOOK_SECRET) {
      const signature = request.headers.get('x-signature') || request.headers.get('x-webhook-signature');
      
      if (signature) {
        // Mercado Pago usa HMAC-SHA256 para firmar webhooks
        const expectedSignature = crypto
          .createHmac('sha256', WEBHOOK_SECRET)
          .update(rawBody)
          .digest('hex');

        // Comparación segura de timing
        if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))) {
          console.error('[MercadoPago Webhook] ❌ Invalid signature');
          return NextResponse.json(
            { error: 'Invalid signature' },
            { status: 401 }
          );
        }
        
        console.log('[MercadoPago Webhook] ✅ Signature verified');
      }
    }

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
    const backendResponse = await fetch(`${BACKEND_URL}/api/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Signature': request.headers.get('x-signature') || '',
        'X-Timestamp': request.headers.get('x-timestamp') || '',
        'X-Request-ID': request.headers.get('x-request-id') || eventId,
      },
      body: rawBody,
    });

    const backendData = await backendResponse.json();

    console.log('[MercadoPago Webhook] Backend response:', {
      status: backendResponse.status,
      handled: backendData.handled,
      action: backendData.action,
    });

    // Responder con éxito (Mercado Pago espera 200 OK)
    return NextResponse.json({
      received: true,
      ...backendData,
    });

  } catch (error) {
    console.error('[MercadoPago Webhook] Error processing webhook:', error);
    
    // Siempre retornar 200 para que Mercado Pago no reenvíe repetidamente
    return NextResponse.json({
      received: true,
      error: error instanceof Error ? error.message : 'Unknown error',
    }, { status: 200 });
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
