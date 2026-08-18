# Mercado Pago Integration Guide - ByeBut Remix

**Last Updated:** August 17, 2026  
**Status:** Production-Ready with Orders API  
**Version:** 2.0 (Modular Architecture)

---

## 📋 Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Module Structure](#module-structure)
- [Configuration](#configuration)
- [Main Flows](#main-flows)
- [Webhooks](#webhooks)
- [Security](#security)
- [Testing](#testing)
- [Troubleshooting](#troubleshooting)
- [Production vs Simulation](#production-vs-simulation)

---

## 🎯 Overview

ByeBut uses Mercado Pago for payment processing with a **modular, enterprise-grade architecture**. The integration is built on the **Orders API** (migrated from Preference API) for better control and scalability.

### Key Features

- ✅ **Orders API**: Enterprise-grade payment management
- ✅ **Modular Architecture**: Clean separation in `server/services/mercadoPago/`
- ✅ **Webhook Security**: HMAC-SHA256 signature verification
- ✅ **Idempotency**: Redis-backed with in-memory fallback
- ✅ **Card Updater**: Automatic card updates for recurring payments
- ✅ **Dunning Integration**: Automated retry logic for failed payments
- ✅ **Multi-Currency Support**: ARS, USD, BRL, UYU, and more
- ✅ **Subscription Management**: Full lifecycle support

### Deployment Architecture

```
┌─────────────────┐     ┌─────────────────────┐     ┌─────────────────┐
│  Mercado Pago   │────▶│  Next.js Webhook    │────▶│  Backend         │
│   Webhooks      │     │  /api/mercado-pago/ │     │  /api/payments/  │
└─────────────────┘     │      webhook        │     │     webhook      │
                        └─────────────────────┘     └─────────────────┘
                                                               │
                                                               ▼
                                                        ┌─────────────────┐
                                                        │   Supabase DB    │
                                                        │  subscriptions   │
                                                        │  payment_events  │
                                                        └─────────────────┘
```

---

## 🏗️ Architecture

### Module Structure

The Mercado Pago integration is modularized in `server/services/mercadoPago/`:

```
server/services/mercadoPago/
├── auth.ts              # Authentication and OAuth
├── checkout.ts          # Checkout flow orchestration
├── client.ts            # Mercado Pago SDK client
├── mappers.ts           # Data transformation utilities
├── orders.ts            # Orders API integration
├── payments.ts          # Payment processing
├── pricing.ts           # Pricing calculations and tiers
├── refunds.ts           # Refund and cancellation logic
├── subscriptions.ts     # Subscription lifecycle management
├── types.ts             # TypeScript interfaces
├── webhooks.ts          # Webhook event handling
├── *.test.ts            # Unit tests for each module
├── smoke-tests.ts       # Integration smoke tests
└── RUN_SMOKE_TESTS.md   # Smoke test instructions
```

### Module Responsibilities

| Module | Responsibility | Key Functions |
|--------|---------------|---------------|
| `auth.ts` | OAuth flow and authentication | `getAccessToken()`, `refreshToken()` |
| `checkout.ts` | Checkout orchestration | `createCheckout()`, `initiatePayment()` |
| `client.ts` | Mercado Pago SDK client | `paymentClient`, `preapprovalClient` |
| `orders.ts` | Orders API integration | `createOrder()`, `getOrder()` |
| `payments.ts` | Payment processing | `processPayment()`, `getPaymentById()` |
| `pricing.ts` | Pricing and tier calculations | `calculatePrice()`, `getTier()` |
| `refunds.ts` | Refunds and cancellations | `refundPayment()`, `cancelPayment()` |
| `subscriptions.ts` | Subscription lifecycle | `createSubscription()`, `updateSubscription()` |
| `webhooks.ts` | Webhook event handling | `handleWebhook()`, `verifySignature()` |

---

## ⚙️ Configuration

### Environment Variables

#### Backend (`.env`, `.env.railway`, `.env.railway.production`)

```env
# Mercado Pago Credentials (BACKEND ONLY - NEVER COMMIT)
MERCADOPAGO_ACCESS_TOKEN=APP_USR-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx-xxxxxxxxxxxx-xxxxxxxxxxxx
MERCADOPAGO_PUBLIC_KEY=APP_USR-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
MERCADOPAGO_WEBHOOK_SECRET=your_webhook_secret_here

# Webhook Configuration
MERCADOPAGO_WEBHOOK_URL=https://www.byebut.com/api/mercado-pago/webhook

# Frontend URL for callbacks
FRONTEND_URL=https://www.byebut.com
```

#### Frontend (`landing-next/.env.local`)

```env
# Backend URL for webhook forwarding
BACKEND_URL=https://byebut-remix-production.up.railway.app

# Mercado Pago Webhook Configuration
MERCADOPAGO_WEBHOOK_SECRET=your_webhook_secret_here
MERCADOPAGO_WEBHOOK_URL=https://www.byebut.com/api/mercado-pago/webhook

# Mercado Pago Public Key (FRONTEND ONLY - SAFE)
NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY=APP_USR-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
```

### ⚠️ Security Rules

**✅ ALLOWED:**
- `MERCADOPAGO_PUBLIC_KEY` in frontend (safe)
- `MERCADOPAGO_ACCESS_TOKEN` in backend only
- `MERCADOPAGO_WEBHOOK_SECRET` in both frontend and backend

**❌ FORBIDDEN:**
- `MERCADOPAGO_ACCESS_TOKEN` in frontend
- Any credentials committed to git
- Credentials in logs or error messages

### Database Tables

#### `subscriptions` Table

```sql
CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  status TEXT NOT NULL CHECK (status IN ('trial', 'active', 'cancelled', 'expired', 'pending')),
  plan_type TEXT NOT NULL CHECK (plan_type IN ('free', 'family', 'enterprise')),
  external_reference TEXT UNIQUE NOT NULL,
  mp_payment_id TEXT,
  mp_preapproval_id TEXT,
  amount DECIMAL(10,2),
  currency TEXT DEFAULT 'ARS',
  activated_at TIMESTAMPTZ,
  current_period_ends_at TIMESTAMPTZ,
  max_devices INTEGER DEFAULT 5,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### `payment_events` Table

```sql
CREATE TABLE payment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT UNIQUE NOT NULL,
  topic TEXT NOT NULL,
  action TEXT NOT NULL,
  payment_id TEXT,
  subscription_id UUID REFERENCES subscriptions(id),
  external_reference TEXT,
  payload JSONB NOT NULL,
  processed_at TIMESTAMPTZ DEFAULT NOW(),
  processing_time_ms INTEGER
);
```

---

## 🔄 Main Flows

### 1. Subscription Creation Flow

```mermaid
sequenceDiagram
    participant User
    participant Frontend
    participant Backend
    participant MercadoPago
    participant Database

    User->>Frontend: Selects plan & fills form
    Frontend->>Backend: POST /api/payments/subscription-plan
    Backend->>MercadoPago: Create order via Orders API
    MercadoPago-->>Backend: Order with init_point
    Backend->>Database: Create pending subscription
    Backend-->>Frontend: init_point URL
    Frontend->>User: Redirect to Mercado Pago checkout
    User->>MercadoPago: Completes payment
    MercadoPago->>Backend: Webhook notification
    Backend->>Database: Update subscription to active
    Backend-->>User: Confirmation email
```

**API Endpoint:**
```typescript
POST /api/payments/subscription-plan
{
  "reason": "Enterprise Subscription",
  "payerEmail": "client@company.com",
  "seats": 100,
  "amountPerSeat": 5.00,
  "totalAmount": 500.00,
  "currency": "ARS",
  "billingCycle": "monthly",
  "clientName": "Acme Corp",
  "segment": "enterprise",
  "taxId": "123456789"
}
```

**Response:**
```json
{
  "success": true,
  "plan": {
    "id": "mp-12345",
    "orderId": "123456789",
    "initPoint": "https://www.mercadopago.com/checkout/v1/redirect?pref_id=...",
    "status": "pending",
    "externalReference": "BB-ENT-12345678"
  },
  "pricing": {
    "usdMonthlyPerSeat": 6.0,
    "tierName": "Enterprise Tier (100+ seats)",
    "discountPct": 0
  }
}
```

### 2. Payment Processing Flow

```mermaid
sequenceDiagram
    participant MercadoPago
    participant Webhook
    participant Backend
    participant Database
    participant Supabase

    MercadoPago->>Webhook: POST /api/mercado-pago/webhook
    Webhook->>Backend: Forward to /api/payments/webhook
    Backend->>Backend: Verify signature
    Backend->>Backend: Check idempotency
    Backend->>Database: Log payment event
    Backend->>Supabase: Update subscription status
    Backend->>Backend: Trigger dunning if failed
    Backend-->>MercadoPago: 200 OK
```

**Webhook Event Structure:**
```json
{
  "id": "evt-12345",
  "topic": "payment",
  "resource": "/payments/12345",
  "action": "approved",
  "data": {
    "id": "12345"
  }
}
```

### 3. Refund Flow

```mermaid
sequenceDiagram
    participant Admin
    participant Backend
    participant MercadoPago
    participant Database

    Admin->>Backend: POST /api/payments/refund
    Backend->>Backend: Verify payment status
    Backend->>Backend: Check 180-day limit
    Backend->>MercadoPago: Refund request
    MercadoPago-->>Backend: Refund confirmation
    Backend->>Database: Log refund
    Backend->>Database: Update subscription if needed
    Backend-->>Admin: Refund confirmation
```

**API Endpoint:**
```typescript
POST /api/payments/refund
{
  "paymentId": "12345",
  "amount": 100.00,
  "reason": "Customer request"
}
```

---

## 🔔 Webhooks

### Configured Topics

| Topic | Description | Handler |
|-------|-------------|---------|
| `payment` | Payment status changes | `handlePaymentEvent()` |
| `preapproval` | Subscription changes (enterprise) | `handlePreapprovalEvent()` |
| `preapproval_plan` | Plan changes (family) | `handlePreapprovalPlanEvent()` |
| `merchant_order` | Order updates | `handleMerchantOrderEvent()` |
| `automatic-payments` | Card Updater events | `handleCardUpdaterEvent()` |

### Webhook Security

**Signature Verification:**
```typescript
// server/services/mercadoPago/webhooks.ts
export function verifyWebhookSignature({
  xSignatureHeader,
  xRequestIdHeader,
  dataId,
  secret,
}: {
  xSignatureHeader: string;
  xRequestIdHeader: string;
  dataId: string;
  secret: string;
}): { isValid: boolean; reason?: string } {
  try {
    const [ts, v1] = xSignatureHeader.split(',').map(part => part.split('=')[1]);
    
    const manifest = `id:${dataId};request-id:${xRequestIdHeader};ts:${ts}`;
    const hmac = crypto.createHmac('sha256', secret);
    hmac.update(manifest);
    const expectedSignature = hmac.digest('hex');
    
    if (v1 !== expectedSignature) {
      return { isValid: false, reason: 'SIGNATURE_MISMATCH' };
    }
    
    // Check timestamp (prevent replay attacks)
    const timestamp = parseInt(ts);
    const now = Math.floor(Date.now() / 1000);
    if (Math.abs(now - timestamp) > 300) { // 5 minutes
      return { isValid: false, reason: 'TIMESTAMP_EXPIRED' };
    }
    
    return { isValid: true };
  } catch (error) {
    return { isValid: false, reason: 'VERIFICATION_ERROR' };
  }
}
```

### Idempotency

```typescript
// Redis-backed idempotency check
export async function checkIdempotency(eventId: string): Promise<boolean> {
  const cached = await redis.get(`webhook:${eventId}`);
  if (cached) {
    return true; // Already processed
  }
  
  await redis.setex(`webhook:${eventId}`, 86400, 'processed'); // 24 hours
  return false;
}
```

### Card Updater

**Event Structure:**
```json
{
  "action": "card.updated",
  "type": "automatic-payments",
  "data": {
    "customer_id": "12345678-aluyasdhfyt",
    "new_card_id": 50000102202,
    "old_card_id": 50000006036
  }
}
```

**Handler:**
```typescript
async function handleCardUpdaterEvent(event: WebhookEvent) {
  const { customer_id, new_card_id, old_card_id } = event.data;
  
  // Update subscription with new card
  await supabaseAdmin
    .from('subscriptions')
    .update({
      mp_payment_id: new_card_id.toString(),
      old_card_id: old_card_id,
      new_card_id: new_card_id,
      updated_at: new Date().toISOString(),
    })
    .eq('mp_customer_id', customer_id);
  
  console.log(`[MercadoPago] Card updated for customer ${customer_id}: ${old_card_id} → ${new_card_id}`);
}
```

---

## 🔒 Security

### Credential Management

**Rotation Process:**
1. Generate new credentials in Mercado Pago dashboard
2. Update Railway backend variables
3. Update Vercel frontend variables (only Public Key)
4. Redeploy both services
5. Test payment flow
6. Monitor for errors

**Audit Commands:**
```bash
# Search for leaked credentials (should return nothing)
grep -r "MERCADOPAGO_ACCESS_TOKEN" --include="*.ts" --include="*.tsx" landing-next/src/
grep -r "APP_USR-" --include="*.ts" --include="*.tsx" landing-next/src/
```

### Rate Limiting

**Webhook Rate Limit:**
```typescript
// 60 requests/minute per IP
const webhookRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  message: 'Too many webhook requests from this IP',
});
```

### PCI DSS Compliance

- ✅ No card data stored in database
- ✅ All card processing via Mercado Pago
- ✅ HTTPS required in production
- ✅ Webhook signature verification
- ✅ Access token never exposed to frontend

---

## 🧪 Testing

### Unit Tests

```bash
# Run all Mercado Pago tests
npm run test:mercadopago

# Run specific module tests
npm run test -- server/services/mercadoPago/payments.test.ts
npm run test -- server/services/mercadoPago/subscriptions.test.ts
npm run test -- server/services/mercadoPago/refunds.test.ts
```

### Smoke Tests

```bash
cd server/services/mercadoPago
npm run smoke-tests
```

**Smoke Test Coverage:**
- Order creation
- Payment processing
- Webhook handling
- Subscription activation
- Refund processing

### Integration Testing

```bash
# Test in sandbox mode
curl -X POST http://localhost:3002/api/payments/subscription-plan \
  -H "Content-Type: application/json" \
  -d '{
    "reason": "Test Subscription",
    "payerEmail": "test@example.com",
    "seats": 10,
    "amountPerSeat": 5.00,
    "totalAmount": 50.00,
    "currency": "ARS",
    "billingCycle": "monthly",
    "clientName": "Test Client",
    "segment": "enterprise",
    "taxId": "123456789"
  }'
```

### Test Cards

**Sandbox Test Cards:**
- **Mastercard**: 5031 7557 3453 0604 | Code: 123 | Expiration: 11/30
- **Visa Credit**: 4509 9535 6623 3704 | Code: 123 | Expiration: 11/30
- **Visa Debit**: 4410 1036 7243 6886 | Code: 123 | Expiration: 11/30

---

## 🔧 Troubleshooting

### Common Issues

#### 1. Webhook Signature Validation Fails

**Symptoms:**
- Webhook returns 401
- Error: `SIGNATURE_MISMATCH`

**Solutions:**
1. Verify `MERCADOPAGO_WEBHOOK_SECRET` is set correctly
2. Check Mercado Pago dashboard webhook configuration
3. Ensure signature header format: `ts={timestamp},v1={signature}`
4. Check timestamp is within 5 minutes

#### 2. Subscription Not Activated After Payment

**Symptoms:**
- Payment approved but subscription remains `pending`
- No webhook received

**Solutions:**
1. Check `payment_events` table for webhook logs
2. Verify `external_reference` matches between payment and subscription
3. Check Mercado Pago webhook configuration
4. Ensure webhook URL is accessible: `https://www.byebut.com/api/mercado-pago/webhook`

#### 3. Duplicate Subscriptions Created

**Symptoms:**
- Multiple subscriptions for same payment
- Idempotency not working

**Solutions:**
1. Verify Redis is running for distributed idempotency
2. Check `external_reference` uniqueness constraint
3. Review webhook logs for duplicate events
4. Ensure idempotency cache TTL is appropriate (24 hours)

#### 4. Payment Fails with "Invalid Credentials"

**Symptoms:**
- API returns 401 or 403
- Error: `invalid_access_token`

**Solutions:**
1. Verify `MERCADOPAGO_ACCESS_TOKEN` is correct
2. Check if token is for test or production mode
3. Ensure token hasn't expired
4. Regenerate token if needed

#### 5. Card Updater Not Working

**Symptoms:**
- Recurring payments fail with expired card
- No `automatic-payments` webhook received

**Solutions:**
1. Verify `automatic-payments` topic is enabled in Mercado Pago
2. Check subscription has `customer_id` set
3. Ensure webhook handler is implemented
4. Review Card Updater configuration in Mercado Pago dashboard

### Debug Mode

**Enable Debug Logging:**
```env
# Add to .env
MERCADOPAGO_DEBUG=true
```

**Check Logs:**
```bash
# Railway logs
railway logs

# Vercel logs
vercel logs

# Local logs
tail -f logs/mercado-pago.log
```

### Health Check

```bash
# Check Mercado Pago configuration
curl http://localhost:3002/api/payments/config

# Expected response:
{
  "configured": true,
  "publicKey": "APP_USR-...",
  "supportedCurrencies": ["ARS", "USD", "BRL", "UYU"],
  "supportedSegments": ["enterprise", "family", "individual"]
}
```

---

## 🌍 Production vs Simulation

### Simulation Mode (Sandbox)

**Use Case:** Development and testing

**Configuration:**
```env
MERCADOPAGO_ACCESS_TOKEN=<SET_IN_RAILWAY_SECRETS_TEST>
MERCADOPAGO_PUBLIC_KEY=<SET_IN_RAILWAY_SECRETS_TEST>
```

**Characteristics:**
- No real payments processed
- Test cards only
- Webhook URL: `https://www.byebut.com/api/mercado-pago/webhook`
- No money transferred
- Instant feedback

### Production Mode

**Use Case:** Live payments

**Configuration:**
```env
MERCADOPAGO_ACCESS_TOKEN=PROD_ACCESS_TOKEN_HERE
MERCADOPAGO_PUBLIC_KEY=PROD_PUBLIC_KEY_HERE
```

**Characteristics:**
- Real payments processed
- Real cards only
- Webhook URL: `https://www.byebut.com/api/mercado-pago/webhook`
- Money transferred
- Requires production credentials

### Switching to Production

**Steps:**
1. Obtain production credentials from Mercado Pago dashboard
2. Update Railway backend variables
3. Update Vercel frontend variables (only Public Key)
4. Test in sandbox with production credentials
5. Enable production mode in Mercado Pago dashboard
6. Monitor first few transactions
7. Set up alerts for payment failures

**Pre-Production Checklist:**
- [ ] Production credentials obtained
- [ ] Webhook URL configured in production
- [ ] HTTPS enabled
- [ ] All tests passing
- [ ] Monitoring configured
- [ ] Error alerts set up
- [ ] Support team notified
- [ ] Rollback plan prepared

---

## 📚 Additional Resources

### Internal Documentation

- **Quick Start:** [MERCADOPAGO_QUICKSTART.md](./MERCADOPAGO_QUICKSTART.md)
- **Production Setup:** [MERCADOPAGO_PRODUCTION_SETUP.md](./MERCADOPAGO_PRODUCTION_SETUP.md)
- **Security:** [MERCADOPAGO_CREDENTIALS_SECURITY.md](./MERCADOPAGO_CREDENTIALS_SECURITY.md)
- **Notifications:** [MERCADOPAGO_NOTIFICATIONS_GUIDE.md](./MERCADOPAGO_NOTIFICATIONS_GUIDE.md)
- **Refunds:** [MERCADOPAGO_REFUNDS_CANCELLATIONS_GUIDE.md](./MERCADOPAGO_REFUNDS_CANCELLATIONS_GUIDE.md)
- **Payment Management:** [MERCADOPAGO_PAYMENT_MANAGEMENT_GUIDE.md](./MERCADOPAGO_PAYMENT_MANAGEMENT_GUIDE.md)
- **Subscription Improvements:** [MERCADOPAGO_SUBSCRIPTION_IMPROVEMENTS_GUIDE.md](./MERCADOPAGO_SUBSCRIPTION_IMPROVEMENTS_GUIDE.md)

### External Resources

- [Mercado Pago Developer Documentation](https://www.mercadopago.com/developers)
- [Orders API Documentation](https://www.mercadopago.com/developers/en/docs/checkout-api/integration/configuration/integrate-with-orders)
- [Webhook Documentation](https://www.mercadopago.com/developers/en/docs/checkout-api/integration/configuration/notifications)
- [Card Updater Documentation](https://www.mercadopago.com/developers/en/docs/checkout-api/integration/configuration/notifications/additional-info#bookmark_card_updater)

### Support

**Mercado Pago Support:**
- Email: developers@mercadopago.com
- Dashboard: https://www.mercadopago.com/developers/panel

**Internal Support:**
- Check `payment_events` table for detailed logs
- Review Railway and Vercel logs
- Check Sentry for error tracking
- Contact engineering team for API issues

---

## ✅ Implementation Checklist

### Initial Setup
- [x] Mercado Pago account created
- [x] Application configured in dashboard
- [x] Test credentials obtained
- [x] Environment variables configured
- [x] Database migrations run
- [x] Webhook URL configured
- [x] Orders API selected

### Backend Implementation
- [x] Modular architecture in `server/services/mercadoPago/`
- [x] Orders API integration
- [x] Webhook handling with signature verification
- [x] Idempotency with Redis
- [x] Card Updater support
- [x] Dunning integration
- [x] Refund and cancellation logic
- [x] Unit tests for all modules
- [x] Smoke tests

### Frontend Implementation
- [x] Checkout component
- [x] Subscription status polling
- [x] Payment method selection
- [x] Error handling
- [x] Loading states

### Security
- [x] Credential separation (frontend/backend)
- [x] Webhook signature verification
- [x] Rate limiting
- [x] HTTPS in production
- [x] No card data storage
- [x] Environment variables not committed

### Testing
- [x] Unit tests passing
- [x] Integration tests passing
- [x] Sandbox testing completed
- [x] Webhook testing completed
- [x] Refund testing completed

### Production
- [ ] Production credentials obtained
- [ ] Production webhook configured
- [ ] Production deployment completed
- [ ] Monitoring configured
- [ ] Alerts configured
- [ ] Support team trained

---

**Document Version:** 2.0  
**Last Updated:** August 17, 2026  
**Maintained By:** ByeBut Engineering Team
