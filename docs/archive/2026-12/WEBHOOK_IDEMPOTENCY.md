> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Webhook Idempotency with Redis

**Fecha:** 2026-08-02
**Estado:** ✅ IMPLEMENTADO

---

## Resumen

Sistema de idempotencia para webhooks de pago implementado con **Redis como backend principal** y **memoria como fallback**, garantizando que los webhooks de MercadoPago (y otros proveedores) se procesen exactamente una vez, incluso si son reenviados múltiples veces.

---

## Problema

Los proveedores de pago (MercadoPago, Stripe, etc.) **reenvían webhooks** automáticamente si:

- No reciben respuesta HTTP 200 a tiempo
- Detectan timeouts o errores de red
- El endpoint responde con 5xx (server error)

Sin idempotencia, esto causa:

- ❌ Pagos procesados múltiples veces
- ❌ Suscripciones duplicadas
- ❌ Errores en balance de usuarios
- ❌ Notificaciones spam

---

## Solución Implementada

### Arquitectura

````┌─────────────────┐
│  MercadoPago    │
│  Webhook Event  │
└────────┬────────┘
         │
         ▼
┌─────────────────────────────────┐
│ POST /api/payments/webhook      │
│ (webhookRateLimiter applied)    │
└────────┬────────────────────────┘
         │
         ▼
┌─────────────────────────────────┐
│ webhookIdempotency.process...() │
│                                  │
│ 1. Generate key:                │
│    webhook:idempotency:          │
│    payment:12345:event-abc       │
│                                  │
│ 2. Check Redis cache             │
│    ├─ Hit? Return cached result  │
│    └─ Miss? Continue...          │
│                                  │
│ 3. Process webhook               │
│    - handlePaymentEvent()        │
│    - Update subscriptions        │
│    - Log to payment_events       │
│                                  │
│ 4. Cache result in Redis         │
│    TTL: 24 hours                 │
│                                  │
│ 5. Also cache in memory          │
│    (fallback if Redis fails)     │
└─────────────────────────────────┘

```text
### Componentes

#### 1. WebhookIdempotencyService

**Ubicación:** `server/services/webhookIdempotency.ts`

**Características:**

- ✅ Redis como backend principal
- ✅ In-memory cache como fallback automático
- ✅ TTL configurable (default: 24 horas)
- ✅ Limpieza automática de entradas expiradas
- ✅ Reconexión automática de Redis
- ✅ Graceful degradation (continúa funcionando si Redis cae)

**Métodos:**

```typescript
// Check if event was already processed
async checkProcessed(
  eventId: string,
  topic: string,
  resource: string
): Promise<WebhookProcessingResult | null>

// Mark event as processed
async markProcessed(
  eventId: string,
  topic: string,
  resource: string,
  result: WebhookProcessingResult
): Promise<void>

// Process with idempotency guarantee
async processWithIdempotency<T>(
  eventId: string,
  topic: string,
  resource: string,
  processor: () => Promise<T>
): Promise<T & { idempotent: boolean }>

```text
#### 2. Integración con MercadoPago

**Ubicación:** `server/services/mercadoPago.ts`

**Antes:**

```typescript
// In-memory cache manual
const processedEvents = new Map();

export async function processWebhook(event) {
  const eventId = `${event.topic}-${event.resource}-${event.id}`;

  if (processedEvents.has(eventId)) {
    return cached;
  }

  const result = await handleEvent(event);
  processedEvents.set(eventId, result);

  return result;
}

```text
**Después:**

```typescript
import { webhookIdempotency } from './webhookIdempotency.js';

export async function processWebhook(event) {
  return await webhookIdempotency.processWithIdempotency(
    event.id,
    event.topic,
    event.resource,
    async () => {
      // Process webhook logic
      return await handleEvent(event);
    }
  );
}

```text
---

## Configuración

### Variables de Entorno

```bash
# Redis connection

REDIS_URL=redis://localhost:6379

# MercadoPago webhook secret for signature validation

MERCADOPAGO_WEBHOOK_SECRET=your_webhook_secret_here

# Idempotency TTL (optional, default: 24 hours)

WEBHOOK_IDEMPOTENCY_TTL=86400

```text
### Redis Setup (Local Development)

```bash
# Docker

docker run -d --name redis -p 6379:6379 redis:7-alpine

# Or install locally
# macOS

brew install redis
brew services start redis

# Ubuntu/Debian

sudo apt-get install redis-server
sudo systemctl start redis

# Windows
# Use Docker or WSL

```text
### Redis Setup (Production)

**Opciones recomendadas:**

1. **Railway Redis** (más simple)
   - Add Redis plugin to project
   - Automatically sets `REDIS_URL`
   - Incluye dashboard de monitoreo

1. **Upstash Redis** (serverless)
   - Compatible con edge functions
   - Pricing: $0.20/100K requests
   - Global replication

1. **AWS ElastiCache**
   - Enterprise-grade
   - VPC isolation
   - Multi-AZ replication

---

## Cómo Funciona

### Flujo Completo

```mermaid
sequenceDiagram
    participant MP as MercadoPago
    participant API as /api/payments/webhook
    participant Idempotency as WebhookIdempotency
    participant Redis as Redis Cache
    participant DB as Supabase DB

    MP->>API: POST webhook (payment approved)
    API->>Idempotency: processWithIdempotency()

    Idempotency->>Redis: GET webhook:idempotency:payment:12345:evt-1
    Redis-->>Idempotency: null (not cached)

    Idempotency->>DB: handlePaymentEvent()
    DB-->>Idempotency: subscription activated

    Idempotency->>Redis: SETEX ... (TTL: 24h)
    Idempotency->>API: { handled: true, idempotent: false }
    API->>MP: 200 OK

    Note over MP: Network glitch, retry after 5s

    MP->>API: POST webhook (same event)
    API->>Idempotency: processWithIdempotency()

    Idempotency->>Redis: GET webhook:idempotency:payment:12345:evt-1
    Redis-->>Idempotency: { cached result }

    Idempotency->>API: { handled: true, idempotent: true }
    API->>MP: 200 OK (instant response)

```text
### Key Generation

```typescript
// Event details
{
  id: "evt-abc123",
  topic: "payment",
  resource: "12345"
}

// Generated Redis key
"webhook:idempotency:payment:12345:evt-abc123"

```text
**Ventajas:**

- ✅ Topic y resource en la key permiten queries por patrón
- ✅ Fácil debugging (`KEYS webhook:idempotency:payment:*`)
- ✅ Separación por tipo de webhook

---

## Testing

### Verificar Idempotencia

```bash
# 1. Send webhook (first time)

curl -X POST [http://localhost:3001/api/payments/webhook](http://localhost:3001/api/payments/webhook) \
  -H "Content-Type: application/json" \
  -H "x-signature: ts=123456,v1=abcdef" \
  -H "x-request-id: test-req-1" \
  -d '{
    "id": "evt-test-001",
    "topic": "payment",
    "resource": "12345",
    "action": "payment.updated"
  }'

# Response: { handled: true, idempotent: false }

# 2. Send same webhook again (should be cached)

curl -X POST [http://localhost:3001/api/payments/webhook](http://localhost:3001/api/payments/webhook) \
  -H "Content-Type: application/json" \
  -H "x-signature: ts=123456,v1=abcdef" \
  -H "x-request-id: test-req-1" \
  -d '{
    "id": "evt-test-001",
    "topic": "payment",
    "resource": "12345",
    "action": "payment.updated"
  }'

# Response: { handled: true, idempotent: true } ✅

```text
### Ver Cache en Redis

```bash
# Connect to Redis

redis-cli

# List all webhook keys

KEYS webhook:idempotency:*

# Get specific event

GET webhook:idempotency:payment:12345:evt-test-001

# Check TTL

TTL webhook:idempotency:payment:12345:evt-test-001
# Returns: 86400 (24 hours in seconds)

```text
### Test E2E Playwright

Ver `e2e/mercado-pago-webhook.spec.ts`:

```typescript
test('Webhook idempotency - duplicate events ignored', async ({ request }) => {
  const webhookPayload = createTestPaymentPayload({
    id: 'test-idempotent-001',
    external_reference: 'user-123',
  });

  // First webhook
  const result1 = await sendTestWebhook(config, webhookPayload);
  expect(result1.success).toBeTruthy();
  expect(result1.response.idempotent).toBe(false);

  // Duplicate webhook (should be idempotent)
  const result2 = await sendTestWebhook(config, webhookPayload);
  expect(result2.success).toBeTruthy();
  expect(result2.response.idempotent).toBe(true); // ✅
});

```text
---

## Monitoring

### Métricas

```typescript
// Get idempotency stats
const stats = webhookIdempotency.getStats();

console.log({
  redisAvailable: stats.redisAvailable, // true/false
  memoryCacheSize: stats.memoryCacheSize, // number of entries
  memoryCacheMaxSize: stats.memoryCacheMaxSize, // 10000
});

```text
### Logs

```[Idempotency] Redis initialized successfully
[Idempotency] Event already processed (Redis): webhook:idempotency:payment:12345:evt-1
[Idempotency] Event marked as processed (Redis): webhook:idempotency:payment:12345:evt-2
[Idempotency] Redis error: ECONNREFUSED, falling back to memory
[Idempotency] Cleaned 42 expired entries from memory cache

```text
### Alertas Recomendadas

1. **Redis Down** → Webhook processing continúa con memoria pero sin persistencia
2. **Memory cache > 8000 entries** → Indica problema con Redis
3. **Idempotent rate > 30%** → MercadoPago reintentando mucho (investigar timeouts)

---

## Troubleshooting

### Redis no conecta

```bash
# Check Redis is running

redis-cli ping
# Expected: PONG

# Check connection

telnet localhost 6379

# Check logs

docker logs redis

```text
**Solución:** El sistema funciona con fallback de memoria, pero:

- ⚠️ No hay persistencia entre reinicios
- ⚠️ Múltiples instancias del servidor no comparten cache

### Cache no funciona

```typescript
// Enable debug logs
process.env.LOG_LEVEL = 'debug';

// Check stats
const stats = webhookIdempotency.getStats();
console.log('Redis available:', stats.redisAvailable);
console.log('Memory cache size:', stats.memoryCacheSize);

```text
### Limpiar cache manualmente

```typescript
// Clear all cached webhooks (use with caution)
await webhookIdempotency.clearAll();

```text
```bash
# Or via Redis CLI

redis-cli
> KEYS webhook:idempotency:*
> DEL webhook:idempotency:payment:12345:evt-1

```text
---

## Compliance & Auditoría

### Audit Trail

Todos los eventos de webhook se registran en `payment_events`:

```sql
SELECT
  event_id,
  payment_id,
  external_reference,
  status,
  amount,
  received_at,
  processed_at
FROM payment_events
WHERE external_reference = 'BB-TEST-12345'
ORDER BY received_at DESC;

```text
### Reconciliación

Script de reconciliación diaria para detectar discrepancias:

```sql
-- Payments in MercadoPago but not in subscriptions
SELECT
  pe.payment_id,
  pe.external_reference,
  pe.status,
  pe.amount,
  s.id IS NULL as missing_subscription
FROM payment_events pe
LEFT JOIN subscriptions s ON s.external_reference = pe.external_reference
WHERE pe.status = 'approved'
  AND s.id IS NULL
  AND pe.received_at > NOW() - INTERVAL '7 days';

```text
---

## Seguridad

### Signature Validation

Siempre valida la firma de MercadoPago:

```typescript
const validation = verifyWebhookSignature({
  xSignatureHeader: req.headers['x-signature'],
  xRequestIdHeader: req.headers['x-request-id'],
  dataId: req.body.data.id,
});

if (!validation.isValid) {
  // Reject webhook
  return res.status(401).json({ error: 'INVALID_SIGNATURE' });
}

```text
### Rate Limiting

```typescript
// Configured in server/middleware/rateLimiter.ts
export const webhookRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 100, // 100 requests per minute per IP
  standardHeaders: true,
  legacyHeaders: false,
});

```text
---

## Referencias

- [MercadoPago Webhooks]([https://www.mercadopago.com.ar/developers/es/docs/your-integrations/notifications/webhooks](https://www.mercadopago.com.ar/developers/es/docs/your-integrations/notifications/webhooks))
- [Idempotency Best Practices]([https://stripe.com/docs/api/idempotent_requests](https://stripe.com/docs/api/idempotent_requests))
- [Redis Docs]([https://redis.io/docs/](https://redis.io/docs/))
- Tests E2E: `e2e/mercado-pago-webhook.spec.ts`
- Servicio: `server/services/webhookIdempotency.ts`

---

**Estado:** Sistema en producción con fallback automático. Redis recomendado pero no requerido.
````
