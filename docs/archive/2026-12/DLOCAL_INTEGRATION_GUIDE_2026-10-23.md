> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# dLocal Integration Guide - Uruguay & LatAm

> **Fecha**: 2026-10-23
> **Estado**: Integración completa, lista para configurar credenciales
> **Plataforma**: <[https://dlocal.com>](https://dlocal.com>)

## Overview

ByeBut ahora soporta **dLocal** como procesador de pagos para Uruguay y Latinoamérica. dLocal permite aceptar pagos locales en Uruguay con métodos como:

- **Tarjetas**: Visa, Mastercard, OCA, Lider, American Express
- **Efectivo**: Abitab, Redpagos
- **Transferencias bancarias**

## Integración Completa

### Backend (Express)

**Archivo**: `server/services/dlocal.ts`

- Autenticación HMAC-SHA256
- Checkout Redirect API
- Webhook processing con state machine
- Integración con `paymentStateEngine` compartido

**Archivo**: `server/routes/dlocal.ts`

- `GET /api/v1/dlocal/config` - Configuración pública
- `POST /api/v1/dlocal/checkout` - Crear pago
- `GET /api/v1/dlocal/payment/:id` - Detalles de pago
- `POST /api/v1/dlocal/webhook` - Webhook receiver

### Frontend (Next.js)

**Archivo**: `landing-next/src/app/checkout/CheckoutContent.tsx`

- Selector de proveedor de pago (dLocal vs Mercado Pago)
- Checkout flow adaptativo según provider
- Redirección a dLocal hosted checkout

## Configuración de Credenciales

### Paso 1: Crear cuenta dLocal

1. Ve a <[https://dlocal.com>](https://dlocal.com>) y regístrate como merchant
2. Completa el proceso de KYC (Know Your Customer)
3. Espera aprobación de la cuenta (generalmente 1-2 días hábiles)

### Paso 2: Obtener credenciales API

1. Inicia sesión en [dLocal Dashboard](<[https://dashboard.dlocal.com](https://dashboard.dlocal.com)>)
2. Navega a **Settings > Integration**
3. Copia las siguientes credenciales:

| Variable            | Descripción                   | Dónde encontrarla                  |
| ------------------- | ----------------------------- | ---------------------------------- |
| `DLOCAL_X_LOGIN`    | API Login                     | Dashboard > Settings > Integration |
| `DLOCAL_TRANS_KEY`  | Transaction Key               | Dashboard > Settings > Integration |
| `DLOCAL_SECRET_KEY` | Secret Key (para HMAC-SHA256) | Dashboard > Settings > Integration |

### Paso 3: Configurar entorno (Sandbox)

Para pruebas en sandbox:

````env
# .env

DLOCAL_HOST=[https://sandbox.dlocal.com](https://sandbox.dlocal.com)
DLOCAL_X_LOGIN=tu_x_login_sandbox
DLOCAL_TRANS_KEY=tu_trans_key_sandbox
DLOCAL_SECRET_KEY=tu_secret_key_sandbox

```text
### Paso 4: Configurar entorno (Producción)

Para producción:

```env

DLOCAL_HOST=[https://api.dlocal.com](https://api.dlocal.com)
DLOCAL_X_LOGIN=tu_x_login_produccion
DLOCAL_TRANS_KEY=tu_trans_key_produccion
DLOCAL_SECRET_KEY=tu_secret_key_produccion

```text
## Configurar Webhooks

### Paso 1: Configurar URL en dLocal Dashboard

1. En dLocal Dashboard, ve a **Settings > Integration**
2. En la sección **Endpoint**, configura **Payins Notification URL**:

```text
[https://tu-dominio.com/api/v1/dlocal/webhook](https://tu-dominio.com/api/v1/dlocal/webhook)

```text
### Paso 2: Validar firma HMAC-SHA256

Los webhooks de dLocal incluyen un header `Authorization` con firma HMAC-SHA256. El sistema ya valida esta firma automáticamente en `server/services/dlocal.ts`.

## Flujo de Pagos

### 1. Checkout Redirect

```text
Usuario → Frontend → POST /api/v1/dlocal/checkout
         → dLocal API → redirect_url
         → Usuario redirigido a checkout dLocal
         → Usuario completa pago
         → dLocal webhook → POST /api/v1/dlocal/webhook
         → ByeBut actualiza billing_ledger
         → Activación de suscripción

```text
### 2. Estados de Pago

| Estado dLocal | Estado ByeBut | Descripción      |
| ------------- | ------------- | ---------------- |
| `PAID`        | `APPROVED`    | Pago aprobado    |
| `APPROVED`    | `APPROVED`    | Pago aprobado    |
| `PENDING`     | `PENDING`     | Pago pendiente   |
| `REJECTED`    | `REJECTED`    | Pago rechazado   |
| `CANCELLED`   | `CANCELLED`   | Pago cancelado   |
| `REFUNDED`    | `REFUNDED`    | Pago reembolsado |
| `EXPIRED`     | `EXPIRED`     | Pago expirado    |

## Pruebas en Sandbox

### Métodos de pago de prueba en Uruguay

dLocal sandbox soporta estos métodos de pago para Uruguay:

**Tarjetas (Cards)**:

- Visa: `4111111111111111`
- Mastercard: `5555555555554444`
- CVV: `123`
- Expiración: Cualquier fecha futura

**Efectivo (Ticket)**:

- Abitab: Usa cualquier referencia de pago en sandbox
- Redpagos: Usa cualquier referencia de pago en sandbox

### API de prueba

Para crear un pago de prueba:

```bash
curl -X POST [https://sandbox.dlocal.com/payments](https://sandbox.dlocal.com/payments) \
  -H 'X-Date: 2024-10-23T10:00:00.000Z' \
  -H 'X-Login: TU_X_LOGIN' \
  -H 'X-Trans-Key: TU_TRANS_KEY' \
  -H 'Content-Type: application/json' \
  -H 'X-Version: 2.1' \
  -H 'User-Agent: ByeBut/1.0' \
  -H 'Authorization: V2-HMAC-SHA256, Signature: TU_FIRMA' \
  -d '{
    "amount": 100.00,
    "currency": "USD",
    "country": "UY",
    "order_id": "TEST-001",
    "notification_url": "[https://tu-dominio.com/api/v1/dlocal/webhook",](https://tu-dominio.com/api/v1/dlocal/webhook",)
    "payer": {
      "name": "Test User",
      "email": "test@example.com",
      "document": "12345678"
    },
    "payment_method_flow": "REDIRECT"
  }'

```text
## Deploy a Producción

### Checklist

- [ ] Obtener credenciales de producción de dLocal
- [ ] Configurar `DLOCAL_HOST=[https://api.dlocal.com`](https://api.dlocal.com`)
- [ ] Configurar credenciales en `.env` de producción
- [ ] Configurar webhook URL en dLocal Dashboard
- [ ] Probar flujo completo en sandbox
- [ ] Deploy backend con nuevas credenciales
- [ ] Deploy frontend con checkout actualizado
- [ ] Monitorear primeros pagos en producción

### Variables de entorno requeridas

```env
DLOCAL_HOST=[https://api.dlocal.com](https://api.dlocal.com)
DLOCAL_X_LOGIN=produccion_x_login
DLOCAL_TRANS_KEY=produccion_trans_key
DLOCAL_SECRET_KEY=produccion_secret_key

```text
## Soporte

- **Documentación dLocal**: <[https://docs.dlocal.com>](https://docs.dlocal.com>)
- **Dashboard dLocal**: <[https://dashboard.dlocal.com>](https://dashboard.dlocal.com>)
- **Soporte dLocal**: support@dlocal.com
- **Documentación ByeBut**: `AGENTS.md`

## Comparación con Mercado Pago

| Feature              | dLocal           | Mercado Pago           |
| -------------------- | ---------------- | ---------------------- |
| País soportado       | Uruguay (sede)   | Uruguay (cross-border) |
| Tarjetas locales     | OCA, Lider       | Visa, Mastercard       |
| Efectivo             | Abitab, Redpagos | No                     |
| Suscripciones        | Sí               | Sí                     |
| Checkout redirect    | Sí               | Sí                     |
| Webhooks             | HMAC-SHA256      | HMAC-SHA256            |
| Integración backend  | ✅ Completa      | ✅ Completa            |
| Integración frontend | ✅ Completa      | ✅ Completa            |

## Proveedores Múltiples

ByeBut ahora soporta **proveedores de pago múltiples**:

1. **dLocal** (default para Uruguay)
2. **Mercado Pago** (legacy, disponible)

El usuario puede seleccionar el proveedor en el checkout:

- dLocal es seleccionado por default
- Mercado Pago está disponible como opción alternativa

## Troubleshooting

### Error: "dLocal is not configured"

**Causa**: Faltan credenciales en `.env`

**Solución**:

```env
DLOCAL_X_LOGIN=tu_x_login
DLOCAL_TRANS_KEY=tu_trans_key
DLOCAL_SECRET_KEY=tu_secret_key

```text
### Error: "Invalid signature"

**Causa**: La firma HMAC-SHA256 no coincide

**Solución**:

- Verificar que `DLOCAL_SECRET_KEY` sea correcta
- Verificar que el timestamp sea reciente (no más de 5 minutos de diferencia)

### Error: "Webhook signature validation failed"

**Causa**: Firma del webhook inválida

**Solución**:

- Verificar que la webhook URL esté configurada correctamente en dLocal Dashboard
- Verificar que el header `Authorization` sea válido

### Error: Payment status PENDING no cambia

**Causa**: Webhook no está siendo recibido

**Solución**:

- Verificar que la webhook URL sea pública (no localhost)
- Verificar que el puerto sea 443 (HTTPS estándar)
- Verificar logs del backend para ver si el webhook llega

## Seguridad

- ✅ HMAC-SHA256 signature validation para todas las requests
- ✅ Webhook signature validation
- ✅ Rate limiting en webhook endpoint
- ✅ Idempotency checking (evita doble procesamiento)
- ✅ State machine validation (transiciones legales solo)
- ✅ Audit trail en `payment_state_transitions`

## Estado de la Integración

- ✅ Backend API completa
- ✅ Frontend checkout actualizado
- ✅ Webhook processing con state machine
- ✅ Integración con billing_ledger
- ✅ Suscripción activation automática
- ⏳ Credenciales de sandbox (pendiente de configuración)
- ⏳ Credenciales de producción (pendiente de configuración)
- ⏳ Testing en sandbox (pendiente)
- ⏳ Deploy a producción (pendiente)

## Próximos Pasos

1. **Obtener credenciales de sandbox** de dLocal Dashboard
2. **Configurar `.env`** con credenciales de sandbox
3. **Probar flujo completo** en sandbox
4. **Obtener credenciales de producción** después de aprobación
5. **Configurar webhook URL** en dLocal Dashboard
6. **Deploy a producción** con credenciales reales
7. **Monitorear primeros pagos** en producción

---

**Generado para ByeBut - 2026-10-23**
**Integración dLocal para Uruguay y LatAm**
````
