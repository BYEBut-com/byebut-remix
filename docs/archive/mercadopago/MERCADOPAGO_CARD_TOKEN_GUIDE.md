# Guía de Card Tokens para ByeBut

## 📋 ¿Qué es un Card Token?

Un **Card Token** es una representación segura de los datos de la tarjeta generada por Mercado Pago. Permite procesar pagos sin que los datos sensibles de la tarjeta pasen por tu servidor, cumpliendo con los requisitos de seguridad PCI DSS.

### Características Importantes

- **Seguridad**: Los datos de tarjeta nunca pasan por tu servidor
- **Uso único**: Cada token puede usarse solo una vez
- **Expiración**: El token expira en 7 días
- **Generación**: Se genera usando MercadoPago.js CardForm
- **Acceso**: Se obtiene mediante `cardForm.getCardFormData()`

## 🎯 Relevancia para ByeBut

### Suscripciones con Plan Asociado (Planes Familiares)

**IMPORTANTE:** Las suscripciones con plan asociado **SIEMPRE** deben crearse con `card_token_id` y status `authorized`.

```typescript
// Creación de suscripción con plan asociado
const subscription = await preapproval.create({
  body: {
    preapproval_plan_id: '2c938084726fca480172750000000000',
    reason: 'ByeBut Familiar Premium',
    external_reference: 'BB-FAM-123456',
    payer_email: 'cliente@example.com',
    card_token_id: 'e3ed6f098462036dd2cbabe314b9de2a', // OBLIGATORIO
    auto_recurring: {
      frequency: 1,
      frequency_type: 'months',
      transaction_amount: 29.99,
      currency_id: 'UYU',
    },
    back_url: 'https://byebut.com/success',
    status: 'authorized', // OBLIGATORIO para planes asociados
  },
});
```

### Suscripciones sin Plan Asociado con Pago Autorizado

```typescript
// Creación de suscripción sin plan asociado con pago autorizado
const subscription = await preapproval.create({
  body: {
    reason: 'ByeBut Enterprise Personalizado',
    external_reference: 'BB-ENT-123456',
    payer_email: 'cliente@example.com',
    card_token_id: 'e3ed6f098462036dd2cbabe314b9de2a', // Requerido para pago autorizado
    auto_recurring: {
      frequency: 1,
      frequency_type: 'months',
      transaction_amount: 199.99,
      currency_id: 'UYU',
    },
    back_url: 'https://byebut.com/success',
    status: 'authorized',
  },
});
```

## 🔧 Implementación en ByeBut

### 1. Instalación de MercadoPago.js

**Opción A: CDN (Frontend directo)**

```html
<!-- landing-next/public/index.html -->
<body>
  <script src="https://sdk.mercadopago.com/js/v2"></script>
</body>
```

**Opción B: NPM (Next.js/React)**

```bash
npm install @mercadopago/sdk-js
```

```typescript
// landing-next/src/lib/mercadoPago.ts
import { loadMercadoPago } from "@mercadopago/sdk-js";

export async function initializeMercadoPago() {
  await loadMercadoPago();
  const mp = new window.MercadoPago(process.env.NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY);
  return mp;
}
```

### 2. Configuración de Credenciales

```typescript
// landing-next/src/components/PaymentForm.tsx
import { initializeMercadoPago } from '@/lib/mercadoPago';

export function PaymentForm() {
  const [mp, setMp] = useState<any>(null);

  useEffect(() => {
    initializeMercadoPago().then(setMp);
  }, []);

  return (
    // ...
  );
}
```

### 3. Formulario de Pago CardForm

```tsx
// landing-next/src/components/CardPaymentForm.tsx
import { useState, useEffect } from 'react';

export function CardPaymentForm({ amount, onTokenGenerated }: CardPaymentFormProps) {
  const [mp, setMp] = useState<any>(null);
  const [cardForm, setCardForm] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function init() {
      await loadMercadoPago();
      const mpInstance = new window.MercadoPago(process.env.NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY);
      setMp(mpInstance);

      const cardFormInstance = mpInstance.cardForm({
        amount: amount.toString(),
        iframe: true,
        form: {
          id: "form-checkout",
          cardNumber: {
            id: "form-checkout__cardNumber",
            placeholder: "Número de tarjeta",
          },
          expirationDate: {
            id: "form-checkout__expirationDate",
            placeholder: "MM/YY",
          },
          securityCode: {
            id: "form-checkout__securityCode",
            placeholder: "Código de seguridad",
          },
          cardholderName: {
            id: "form-checkout__cardholderName",
            placeholder: "Titular de la tarjeta",
          },
          issuer: {
            id: "form-checkout__issuer",
            placeholder: "Banco emisor",
          },
          installments: {
            id: "form-checkout__installments",
            placeholder: "Cuotas",
          },
          identificationType: {
            id: "form-checkout__identificationType",
            placeholder: "Tipo de documento",
          },
          identificationNumber: {
            id: "form-checkout__identificationNumber",
            placeholder: "Número de documento",
          },
        },
      });

      cardFormInstance.mount('form-checkout');
      setCardForm(cardFormInstance);

      cardFormInstance.on('submit', async (event: any) => {
        event.preventDefault();
        setLoading(true);

        const { token } = await cardFormInstance.createCardToken();
        
        // Enviar token al backend
        onTokenGenerated(token);
        
        setLoading(false);
      });
    }

    init();
  }, [amount, onTokenGenerated]);

  return (
    <div className="card-payment-form">
      <style>{`
        #form-checkout {
          display: flex;
          flex-direction: column;
          max-width: 600px;
          gap: 1rem;
        }
        .container {
          height: 40px;
          display: block;
          border: 1px solid #ccc;
          border-radius: 4px;
          padding: 0.5rem;
        }
        #form-checkout input,
        #form-checkout select {
          height: 40px;
          border: 1px solid #ccc;
          border-radius: 4px;
          padding: 0.5rem;
        }
      `}</style>
      
      <form id="form-checkout">
        <div id="form-checkout__cardNumber" className="container"></div>
        <div id="form-checkout__expirationDate" className="container"></div>
        <div id="form-checkout__securityCode" className="container"></div>
        <input 
          type="text" 
          id="form-checkout__cardholderName" 
          placeholder="Titular de la tarjeta"
        />
        <select id="form-checkout__issuer"></select>
        <select id="form-checkout__installments"></select>
        <select id="form-checkout__identificationType"></select>
        <input 
          type="text" 
          id="form-checkout__identificationNumber" 
          placeholder="Número de documento"
        />
        <input 
          type="email" 
          id="form-checkout__cardholderEmail" 
          placeholder="Email del titular"
        />
        
        <button 
          type="submit" 
          id="form-checkout__submit"
          disabled={loading}
        >
          {loading ? 'Procesando...' : 'Pagar'}
        </button>
      </form>
    </div>
  );
}
```

### 4. Backend: Procesar Card Token

```typescript
// server/routes/payments.ts
router.post('/create-subscription-with-card', requireAuth, async (req: Request, res: Response) => {
  try {
    const { 
      cardToken, 
      planId, 
      payerEmail, 
      externalReference 
    } = req.body;

    if (!cardToken) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'cardToken is required',
      });
    }

    // Crear suscripción con card token
    const subscription = await createSubscriptionWithCardToken({
      preapprovalPlanId: planId,
      cardTokenId: cardToken,
      payerEmail,
      externalReference,
    });

    res.status(201).json({
      success: true,
      subscription,
    });
  } catch (error) {
    console.error('[Payments] Error creating subscription with card:', error);
    res.status(500).json({
      error: 'SUBSCRIPTION_CREATION_FAILED',
      message: error instanceof Error ? error.message : 'Failed to create subscription',
    });
  }
});
```

### 5. Servicio de Suscripción con Card Token

```typescript
// server/services/mercadoPago.ts
export async function createSubscriptionWithCardToken(params: {
  preapprovalPlanId: string;
  cardTokenId: string;
  payerEmail: string;
  externalReference: string;
}): Promise<SubscriptionPlanResponse> {
  try {
    const body = {
      preapproval_plan_id: params.preapprovalPlanId,
      reason: 'ByeBut Subscription',
      external_reference: params.externalReference,
      payer_email: params.payerEmail,
      card_token_id: params.cardTokenId, // OBLIGATORIO para planes asociados
      auto_recurring: {
        frequency: 1,
        frequency_type: 'months',
        transaction_amount: 29.99,
        currency_id: 'UYU',
      },
      back_url: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/success`,
      status: 'authorized', // OBLIGATORIO para planes asociados
    };

    const result = await preapproval.create({ body });

    return {
      id: result.id || '',
      preapprovalPlanId: result.preapproval_plan_id || '',
      initPoint: result.init_point || '',
      status: result.status || '',
      reason: result.reason || '',
      externalReference: result.external_reference || '',
      createdAt: result.date_created || '',
    };
  } catch (error) {
    console.error('[MercadoPago] Error creating subscription with card token:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Failed to create subscription with card token'
    );
  }
}
```

## 🔐 Seguridad y PCI DSS

### Por Qué Usar Card Tokens

1. **Cumplimiento PCI DSS**: Los datos de tarjeta nunca tocan tu servidor
2. **Seguridad**: Tokenización de datos sensibles
3. **Responsabilidad**: Mercado Pago maneja la seguridad de datos
4. **Confianza**: Los clientes confían más en pagos tokenizados

### Flujo de Seguridad

```
Cliente → Frontend (MercadoPago.js) → Card Token → Backend → Mercado Pago
          (Datos de tarjeta)      (Token seguro)    (Token)        (Procesamiento)
```

**IMPORTANTE:** Los datos de tarjeta NUNCA pasan por tu backend. Solo el token seguro se envía.

## ⚠️ Consideraciones Importantes

### Uso Único del Token

- Cada token es **válido solo una vez**
- Si necesitas procesar otro pago, genera un nuevo token
- El token expira en 7 días

### Suscripciones con Plan Asociado

- **OBLIGATORIO**: `card_token_id` debe incluirse
- **OBLIGATORIO**: `status` debe ser `authorized`
- Sin estos campos, la suscripción no se creará correctamente

### Suscripciones sin Plan Asociado

- **Con pago autorizado**: Requiere `card_token_id`
- **Con pago pendiente**: No requiere `card_token_id` (usuario paga después)

### Card Updater

- Card Updater puede actualizar automáticamente tokens vencidos
- No requiere generar nuevos tokens manualmente
- Configurado vía webhook `automatic-payments`

## 🧪 Testing con Card Tokens

### Tarjetas de Prueba

```typescript
// landing-next/src/components/PaymentForm.tsx
const TEST_CARDS = {
  approved: '5031755355588206', // Aprobado
  rejected: '4111111111111111',  // Rechazado
  pending: '4239405172244',     // Pendiente
};
```

### Sandbox Testing

1. Usar Public Key de sandbox
2. Probar con tarjetas de prueba
3. Verificar generación de token
4. Confirmar token en respuesta
5. Probar creación de suscripción con token

## 📊 Monitoreo de Card Tokens

### Métricas Importantes

- **Tasa de generación de tokens**: Éxito en createCardToken()
- **Tasa de rechazo de tokens**: Tokens inválidos o expirados
- **Tiempo de generación**: Performance de tokenización
- **Errores por tipo**: Análisis de errores comunes

### Logging

```typescript
// server/services/cardTokenService.ts
export async function logCardTokenGeneration(
  userId: string,
  success: boolean,
  error?: string
) {
  await supabaseAdmin.from('card_token_log').insert({
    user_id: userId,
    success,
    error,
    created_at: new Date().toISOString(),
  });
}
```

## 📝 Checklist de Implementación

### Frontend
- [ ] Instalar MercadoPago.js (CDN o NPM)
- [ ] Configurar Public Key
- [ ] Implementar CardForm
- [ ] Manejar generación de token
- [ ] Enviar token al backend
- [ ] Manejar errores de tokenización
- [ ] Testing con tarjetas de prueba

### Backend
- [ ] Crear endpoint para procesar card token
- [ ] Implementar createSubscriptionWithCardToken
- [ ] Validar token antes de usar
- [ ] Manejar tokens expirados
- [ ] Logging de tokenización
- [ ] Error handling específico

### Seguridad
- [ ] Verificar que datos de tarjeta no tocan backend
- [ ] Validar Public Key correcta
- [ ] Implementar rate limiting
- [ ] Logging de intentos de tokenización
- [ ] Monitoreo de anomalías

### Testing
- [ ] Pruebas en sandbox
- [ ] Pruebas con tarjetas aprobadas
- [ ] Pruebas con tarjetas rechazadas
- [ ] Pruebas de tokens expirados
- [ ] Tests de suscripción con token

## 🎯 Resumen de Implementación

**Para ByeBut:**
- **Planes familiares**: REQUIEREN card_token_id + status authorized
- **Enterprise personalizado**: Puede usar card_token_id para pago autorizado
- **Pagos únicos**: Opcional, Checkout Pro maneja tokenización

**Flujo:**
1. Frontend genera card token con MercadoPago.js
2. Token enviado al backend
3. Backend usa token para crear suscripción
4. Mercado Pago procesa con token seguro
5. Suscripción activa con método de pago guardado

**Seguridad:**
- Datos de tarjeta nunca tocan backend
- Cumplimiento PCI DSS
- Tokenización segura
- Confianza del cliente

La implementación correcta de card tokens es CRÍTICA para las suscripciones de ByeBut, especialmente para planes familiares que REQUIEREN card_token_id y status authorized según la documentación oficial de Mercado Pago.