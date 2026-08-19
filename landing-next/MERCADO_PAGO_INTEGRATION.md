# Integración Mercado Pago - ByeBut Familia

## Modelo de Negocio ByeBut

### Arquitectura Híbrida
ByeBut opera en dos modos según el tipo de cliente:
- **Cloud-First**: Familias y PYMEs (gestión web + agente opcional en dispositivo)
- **On-Prem/Local-First**: Instituciones (despliegue en infraestructura del cliente)

Esta integración Mercado Pago aplica al modo Cloud-First para familias.

### Flujo de Usuario
1. **Landing** → CTA "Probar Premium 30 Días"
2. **Registro** → Crear cuenta + suscripción en estado `trialing`
3. **Día 1-30** → Usuario con funcionalidad premium completa
4. **Día 25-30** → Aviso "tu trial termina pronto"
5. **Día 30** → Opciones:
   - Suscribirse a plan pago ($4.99/$9.99/$14.99)
   - Degración automática a modo básico gratuito

### Estados de Suscripción
- `trialing` - Usuario en trial 30 días (funcionalidad premium)
- `active` - Usuario con suscripción paga
- `past_due` - Usuario con pago fallido (período de gracia)
- `canceled` - Suscripción cancelada
- `free_degraded` - Modo básico gratuito después de trial sin pago

## Especificación Técnica Mercado Pago

### 1. Configuración Inicial

```typescript
// .env.local
MERCADO_PAGO_ACCESS_TOKEN=access_token_sandbox
MERCADO_PAGO_PUBLIC_KEY=public_key_sandbox
MERCADO_PAGO_WEBHOOK_SECRET=webhook_secret
```

### 2. Creación de Preapproval Plan

```typescript
// backend/src/payments/mercadopago.ts
import mercadopago from 'mercadopago';

mercadopago.configure({
  access_token: process.env.MERCADO_PAGO_ACCESS_TOKEN
});

export async function createPreapprovalPlan(planData: {
  reason: string;
  auto_recurring: {
    frequency: number;
    frequency_type: 'days' | 'months';
    transaction_amount: number;
    currency_id: string;
  };
}) {
  try {
    const preapproval = await mercadopago.preapproval.create(planData);
    return preapproval;
  } catch (error) {
    console.error('Error creating preapproval plan:', error);
    throw error;
  }
}
```

### 3. Planes Familia

```typescript
// backend/src/payments/plans.ts
export const FAMILY_PLANS = {
  basic: {
    id: 'family-basic-monthly',
    reason: 'Plan Básico Mensual - ByeBut Familia',
    auto_recurring: {
      frequency: 1,
      frequency_type: 'months',
      transaction_amount: 4.99,
      currency_id: 'USD'
    },
    features: {
      devices: 2,
      reports: 'weekly',
      advanced_features: false
    }
  },
  family: {
    id: 'family-standard-monthly',
    reason: 'Plan Familiar Mensual - ByeBut Familia',
    auto_recurring: {
      frequency: 1,
      frequency_type: 'months',
      transaction_amount: 9.99,
      currency_id: 'USD'
    },
    features: {
      devices: 4,
      reports: 'daily',
      advanced_features: true
    }
  },
  extended: {
    id: 'family-extended-monthly',
    reason: 'Plan Familiar Extendido Mensual - ByeBut Familia',
    auto_recurring: {
      frequency: 1,
      frequency_type: 'months',
      transaction_amount: 14.99,
      currency_id: 'USD'
    },
    features: {
      devices: 6,
      reports: 'daily',
      advanced_features: true,
      multi_household: true
    }
  }
};
```

### 4. Webhook Handler

```typescript
// backend/src/payments/webhook.ts
import crypto from 'crypto';

export async function handleMercadoPagoWebhook(req: Request, res: Response) {
  const signature = req.headers['x-signature'] as string;
  const body = req.body;

  // Verificar firma del webhook
  const expectedSignature = crypto
    .createHmac('sha256', process.env.MERCADO_PAGO_WEBHOOK_SECRET)
    .update(JSON.stringify(body))
    .digest('hex');

  if (signature !== expectedSignature) {
    return res.status(401).json({ error: 'Invalid signature' });
  }

  const { action, data } = body;

  switch (action) {
    case 'preapproval.created':
      await handlePreapprovalCreated(data);
      break;
    case 'preapproval.updated':
      await handlePreapprovalUpdated(data);
      break;
    case 'preapproval.authorized':
      await handlePreapprovalAuthorized(data);
      break;
    case 'preapproval.canceled':
      await handlePreapprovalCanceled(data);
      break;
    default:
      console.log('Unhandled webhook action:', action);
  }

  return res.status(200).json({ received: true });
}

async function handlePreapprovalCreated(data: any) {
  // Crear suscripción en tu DB con estado 'trialing'
  const subscription = await prisma.subscription.create({
    data: {
      userId: data.external_reference,
      mercadoPagoPreapprovalId: data.id,
      status: 'trialing',
      planId: data.auto_recurring.transaction_amount === 4.99 ? 'basic' : 
               data.auto_recurring.transaction_amount === 9.99 ? 'family' : 'extended',
      trialEndsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 días
    }
  });
}

async function handlePreapprovalUpdated(data: any) {
  // Actualizar estado de suscripción
  const subscription = await prisma.subscription.update({
    where: { mercadoPagoPreapprovalId: data.id },
    data: {
      status: data.status === 'authorized' ? 'active' : 
             data.status === 'paused' ? 'past_due' : 'canceled'
    }
  });
}
```

### 5. Frontend Checkout Integration

```typescript
// landing-next/src/components/PaymentCheckout.tsx
'use client';

import { useState } from 'react';
import { loadMercadoPago } from '@mercadopago/sdk-js';

export default function PaymentCheckout({ planId }: { planId: string }) {
  const [loading, setLoading] = useState(false);

  const handlePayment = async () => {
    setLoading(true);
    
    try {
      // Inicializar Mercado Pago
      await loadMercadoPago();
      const mp = new (window as any).MercadoPago(process.env.NEXT_PUBLIC_MERCADO_PAGO_PUBLIC_KEY);

      // Crear preferencia de pago
      const response = await fetch('/api/payments/create-preference', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId })
      });

      const { preferenceId } = await response.json();

      // Abrir checkout
      mp.checkout({
        preference: {
          id: preferenceId
        },
        autoOpen: true
      });
    } catch (error) {
      console.error('Payment error:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      onClick={handlePayment}
      disabled={loading}
      className="bg-green-600 text-white px-8 py-4 rounded-lg font-semibold hover:bg-green-700 transition-colors"
    >
      {loading ? 'Procesando...' : 'Pagar con Mercado Pago'}
    </button>
  );
}
```

### 6. API Routes

```typescript
// landing-next/src/app/api/payments/create-preference/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createPreference } from '@/lib/mercadopago';

export async function POST(request: NextRequest) {
  const { planId } = await request.json();
  const userId = request.headers.get('x-user-id'); // Auth token

  try {
    const preference = await createPreference({
      items: [{
        title: 'ByeBut Familia Premium',
        quantity: 1,
        currency_id: 'USD',
        unit_price: planId === 'basic' ? 4.99 : planId === 'family' ? 9.99 : 14.99
      }],
      back_urls: {
        success: `${process.env.NEXT_PUBLIC_URL}/payment/success`,
        failure: `${process.env.NEXT_PUBLIC_URL}/payment/failure`,
        pending: `${process.env.NEXT_PUBLIC_URL}/payment/pending`
      },
      auto_return: 'approved',
      external_reference: userId,
      metadata: {
        planId,
        userId
      }
    });

    return NextResponse.json({ preferenceId: preference.id });
  } catch (error) {
    return NextResponse.json({ error: 'Payment creation failed' }, { status: 500 });
  }
}
```

### 7. Degradación Automática

```typescript
// backend/src/jobs/subscription-degradation.ts
import cron from 'node-cron';

// Ejecutar diariamente a las 00:00
cron.schedule('0 0 * * *', async () => {
  const expiringTrials = await prisma.subscription.findMany({
    where: {
      status: 'trialing',
      trialEndsAt: {
        lte: new Date()
      }
    }
  });

  for (const subscription of expiringTrials) {
    // Verificar si el usuario se suscribió
    if (subscription.status === 'trialing') {
      // Degradar a modo básico gratuito
      await prisma.subscription.update({
        where: { id: subscription.id },
        data: {
          status: 'free_degraded',
          planId: 'free',
          features: {
            devices: 1,
            reports: 'basic',
            advanced_features: false
          }
        }
      });

      // Notificar usuario
      await sendDegradationEmail(subscription.userId);
    }
  }
});
```

## Security Considerations

1. **Webhook Verification**: Siempre verificar la firma del webhook
2. **Rate Limiting**: Implementar rate limiting en endpoints de pago
3. **Data Encryption**: Encriptar datos sensibles en la base de datos
4. **PCI Compliance**: Usar checkout de Mercado Pago (no procesar tarjetas directamente)

## Testing

### Sandbox Environment
- Usar credenciales de sandbox para desarrollo
- Simular diferentes estados de pago
- Probar webhooks con el simulador de Mercado Pago

### Test Cases
1. Trial creation and activation
2. Successful payment processing
3. Failed payment handling
4. Subscription cancellation
5. Automatic degradation after trial
6. Webhook signature verification

## Future Enhancements

1. **Crypto Payments**: Integración con stablecoins (USDT/USDC)
2. **Token Utility**: Implementación de token propio para descuentos
3. **Multi-currency**: Soporte para ARS, BRL, MXN
4. **Annual Plans**: Descuentos por suscripción anual
5. **Promo Codes**: Sistema de códigos promocionales
