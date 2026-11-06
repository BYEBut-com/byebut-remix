# MERCADO PAGO - SETUP PARA LAS 3 APPS

**Fecha**: 2026-11-03
**País**: Uruguay

---

## 📋 PREREQUISITOS

### 1. Cuenta Mercado Pago

1. Ir a https://www.mercadopago.com.uy/
2. Crear cuenta (gratis)
3. Verificar cuenta (requiere documento de identidad)
4. Obtener credentials:
   - ACCESS_TOKEN (del dashboard)
   - PUBLIC_KEY (del dashboard)

### 2. Crear Application en Mercado Pago

1. Ir a https://www.mercadopago.com.uy/developers
2. Crear nueva aplicación
3. Configurar redirect URLs:
   - Landing Generator: https://byebut.com/landing-generator/success
   - Code Clone Army: https://byebut.com/code-clone-army/success
   - Parental Control: https://byebut.com/parental-control/success

---

## 🔧 CONFIGURACIÓN

### Variables de Entorno (.env.local)

```env
# Mercado Pago Credentials
MERCADO_PAGO_ACCESS_TOKEN=APP_USR-XXXXXXXXXXXXX-XXXXXXXXXXXXX-XXXXXXXXXXXXX-XXXXXXXXXXXXX
MERCADO_PAGO_PUBLIC_KEY=APP_USR-XXXXXXXXXXXXX-XXXXXXXXXXXXX-XXXXXXXXXXXXX-XXXXXXXXXXXXX
MERCADO_PAGO_WEBHOOK_SECRET=your_secret_string

# App URLs
LANDING_GENERATOR_URL=https://byebut.com/landing-generator
CODE_CLONE_ARMY_URL=https://byebut.com/code-clone-army
PARENTAL_CONTROL_URL=https://byebut.com/parental-control
```

---

## 💳 CREACIÓN DE PREFERENCES

### Landing Generator - Pro Plan ($29/mo)

```typescript
// POST /api/mercado-pago/preference
const preference = {
  items: [
    {
      title: 'Landing Generator Pro',
      description: '30 landing pages procedimentales por mes con IA',
      quantity: 1,
      currency_id: 'USD',
      unit_price: 2900, // $29.00 en centavos
    },
  ],
  back_urls: {
    success: 'https://byebut.com/landing-generator/success',
    failure: 'https://byebut.com/landing-generator/failure',
    pending: 'https://byebut.com/landing-generator/pending',
  },
  auto_return: 'approved',
  metadata: {
    app: 'landing_generator',
    plan: 'pro',
    user_id: 'user_123', // ID del usuario en tu DB
  },
};
```

### Code Clone Army - Lifetime License ($49)

```typescript
// POST /api/mercado-pago/preference
const preference = {
  items: [
    {
      title: 'Code Clone Army Pro',
      description: 'Lifetime license - unlimited code variations',
      quantity: 1,
      currency_id: 'USD',
      unit_price: 4900, // $49.00 en centavos
    },
  ],
  back_urls: {
    success: 'https://byebut.com/code-clone-army/success',
    failure: 'https://byebut.com/code-clone-army/failure',
    pending: 'https://byebut.com/code-clone-army/pending',
  },
  auto_return: 'approved',
  metadata: {
    app: 'code_clone_army',
    plan: 'lifetime',
    user_id: 'user_123',
  },
};
```

### Parental Control - Family Plan ($9.99/mo)

```typescript
// POST /api/mercado-pago/preference
const preference = {
  items: [
    {
      title: 'Parental Control Family',
      description: '5 devices con AI filtering + offline sync',
      quantity: 1,
      currency_id: 'USD',
      unit_price: 999, // $9.99 en centavos
    },
  ],
  back_urls: {
    success: 'https://byebut.com/parental-control/success',
    failure: 'https://byebut.com/parental-control/failure',
    pending: 'https://byebut.com/parental-control/pending',
  },
  auto_return: 'approved',
  metadata: {
    app: 'parental_control',
    plan: 'family',
    user_id: 'user_123',
  },
};
```

---

## 🔔 WEBHOOK CONFIGURATION

### Crear Webhook en Mercado Pago

1. Ir a https://www.mercadopago.com.uy/developers
2. Seleccionar tu aplicación
3. Ir a "Webhooks"
4. Agregar URL de webhook:
   - Landing Generator: https://byebut.com/api/mercado-pago/webhook
   - Code Clone Army: https://byebut.com/api/mercado-pago/webhook
   - Parental Control: https://byebut.com/api/mercado-pago/webhook

### Configurar Eventos

Seleccionar eventos a recibir:

- ✅ payment
- ✅ payment.updated
- ✅ merchant_order

### Configurar Secret

1. Generar secret string (puede ser random)
2. Configurar en Mercado Pago
3. Guardar en `.env.local` como `MERCADO_PAGO_WEBHOOK_SECRET`

---

## 🔐 VERIFICACIÓN DE WEBHOOK

### Implementación de verificación de firma

```typescript
// lib/mercadopago-webhook.ts
import crypto from 'crypto';

export function verifyWebhookSignature(
  payload: string,
  signature: string,
  timestamp: string,
  secret: string
): boolean {
  const data = `id=${timestamp}${payload}`;
  const expectedSignature = crypto.createHmac('sha256', secret).update(data).digest('hex');

  return signature === expectedSignature;
}
```

### Uso en webhook handler

```typescript
// POST /api/mercado-pago/webhook
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get('x-signature');
  const timestamp = request.headers.get('x-timestamp');
  const secret = process.env.MERCADO_PAGO_WEBHOOK_SECRET;

  // Verificar firma
  if (!verifyWebhookSignature(rawBody, signature, timestamp, secret)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  // Procesar webhook
  const body = JSON.parse(rawBody);
  // ... procesar evento

  return NextResponse.json({ received: true });
}
```

---

## 📊 MANEJO DE ESTADOS DE PAGO

### Estados posibles de Mercado Pago

- **pending**: Pago pendiente (esperando confirmación)
- **approved**: Pago aprobado (éxito)
- **authorized**: Pago autorizado (pendiente de captura)
- **in_process**: Pago en proceso
- **rejected**: Pago rechazado
- **cancelled**: Pago cancelado
- **refunded**: Pago reembolsado
- **charged_back**: Pago con chargeback

### Manejo en tu DB

```typescript
// Schema de tabla de pagos
interface Payment {
  id: string;
  user_id: string;
  app: string;
  plan: string;
  amount: number;
  currency: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  mercado_pago_payment_id: string;
  mercado_pago_preference_id: string;
  created_at: Date;
  updated_at: Date;
}

// Actualizar estado en webhook
async function updatePaymentStatus(paymentId: string, status: string) {
  await db.payments.update({
    where: { mercado_pago_payment_id: paymentId },
    data: {
      status,
      updated_at: new Date(),
    },
  });

  // Si aprobado, activar feature
  if (status === 'approved') {
    const payment = await db.payments.findUnique({
      where: { mercado_pago_payment_id: paymentId },
    });

    await activateUserFeature(payment.user_id, payment.app, payment.plan);
  }
}
```

---

## 🧪 TESTING

### 1. Test de creación de preference

```bash
curl -X POST https://api.mercadopago.com/checkout/preferences \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "items": [{
      "title": "Test Product",
      "quantity": 1,
      "currency_id": "USD",
      "unit_price": 100
    }],
    "back_urls": {
      "success": "https://yourdomain.com/success",
      "failure": "https://yourdomain.com/failure",
      "pending": "https://yourdomain.com/pending"
    },
    "auto_return": "approved"
  }'
```

### 2. Test de webhook (simulado)

```bash
curl -X POST https://yourdomain.com/api/mercado-pago/webhook \
  -H "Content-Type: application/json" \
  -H "X-Signature: test_signature" \
  -H "X-Timestamp: 1234567890" \
  -d '{
    "id": "evt_123",
    "topic": "payment",
    "resource": "payment_id_123",
    "data": {
      "id": "payment_id_123"
    }
  }'
```

### 3. Test en modo sandbox

Mercado Pago tiene modo sandbox para testing:

1. Ir a https://www.mercadopago.com.uy/developers
2. Usar credenciales de sandbox
3. Usar tarjetas de prueba de Mercado Pago

---

## 🚀 DEPLOYMENT

### 1. Vercel (Landing Generator)

```bash
# Install dependencies
cd generated_apps/landing_generator/frontend
npm install

# Setup environment variables en Vercel
vercel env add MERCADO_PAGO_ACCESS_TOKEN
vercel env add MERCADO_PAGO_PUBLIC_KEY
vercel env add MERCADO_PAGO_WEBHOOK_SECRET

# Deploy
vercel --prod
```

### 2. GitHub Releases (Code Clone Army)

```bash
# Build executable
cd generated_apps/code_clone_army/cli
cargo build --release

# Create release
gh release create v1.0.0 \
  target/release/code-clone-army.exe \
  target/release/code-clone-army \
  --notes "First release of Code Clone Army CLI"
```

### 3. Google Play Store (Parental Control)

```bash
# Build APK
cd generated_apps/parental_control_lite/android
./gradlew assembleRelease

# Upload to Google Play Console
# Requires Google Play Developer account ($25 one-time fee)
```

---

## 📞 SOPORTE MERCADO PAGO

### Documentación

- https://www.mercadopago.com.uy/developers/es/
- https://www.mercadopago.com.uy/developers/es/reference/payments/_checkout_preferences/post/

### Soporte

- Email: soporte@mercadopago.com.uy
- Teléfono: (Uruguay) +598 2900 0000

---

**Fin del Setup de Mercado Pago**
**Generado por**: Devin AI Agent
**Fecha**: 2026-11-03
