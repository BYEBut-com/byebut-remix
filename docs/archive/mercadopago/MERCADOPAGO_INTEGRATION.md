# Mercado Pago Integration - Webhook & Reconciliation

## Overview

This implementation provides a robust Mercado Pago integration with webhook handling, payment reconciliation, and subscription management for the ByeBut platform using **Orders API** for enterprise robustness.

## Features

- ✅ **Orders API Integration**: Enterprise-grade payment management with Orders API
- ✅ **Webhook Signature Validation**: HMAC-SHA256 signature verification for security
- ✅ **Idempotency Handling**: Prevents duplicate event processing
- ✅ **Rate Limiting**: 60 requests/minute per IP for webhook endpoint
- ✅ **Payment Reconciliation**: Automatic subscription provisioning on approved payments
- ✅ **Status Tracking**: Real-time subscription status via polling
- ✅ **Audit Trail**: Complete payment event logging
- ✅ **Error Handling**: Graceful fallbacks and comprehensive logging
- ✅ **Card Updater Support**: Automatic card updates for recurring payments
- ✅ **Merchant Order Handling**: Advanced order management and tracking

## Architecture

```
┌─────────────────┐     ┌─────────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│  Mercado Pago   │────▶│  Next.js Webhook    │────▶│  Backend         │────▶│  Reconciliation │
│   Webhooks      │     │  /api/mercado-pago/ │     │  /api/payments/  │     │     Service     │
└─────────────────┘     │      webhook        │     │     webhook      │     └─────────────────┘
                        └─────────────────────┘     └─────────────────┘             │
                                                               │                      ▼
                                                               │               ┌─────────────────┐
                                                               │               │   Supabase DB    │
                                                               └──────────────▶│  subscriptions   │
                                                                               │  payment_events  │
                                                                               └─────────────────┘
```

**Updated Architecture (August 2026):**
- **Next.js Proxy**: `https://byebut.vercel.app/api/mercado-pago/webhook` receives webhooks from Mercado Pago
- **Backend Processing**: Forwards to Railway backend for business logic
- **Orders API**: Enterprise-grade payment management using Mercado Pago Orders API
- **Signature Validation**: Double-layer security (Next.js + Backend)
- **Idempotency**: Redis-backed with in-memory fallback

## API Migration: Preference API → Orders API

### Why Orders API for ByeBut Enterprise?

**Preference API (Legacy):**
- Simple checkout creation
- Limited order management
- Basic webhook integration
- Good for simple use cases

**Orders API (Current - Enterprise):**
- Advanced order lifecycle management
- Better control and consistency
- Enhanced webhook integration
- Improved reconciliation
- Better for enterprise scalability
- Support for complex payment flows

### Migration Benefits

1. **Robustness**: Better error handling and state management
2. **Scalability**: Handles high-volume transactions efficiently
3. **Control**: Granular control over order lifecycle
4. **Integration**: Better webhook and notification handling
5. **Enterprise**: Designed for enterprise-level operations

### API Changes

**Before (Preference API):**
```typescript
const preference = await createCheckoutPreference({
  items: [...],
  payerEmail: '...',
  externalReference: '...',
  backUrls: {...},
  autoReturn: 'approved',
});
```

**After (Orders API):**
```typescript
const order = await createOrder({
  items: [...],
  payerEmail: '...',
  externalReference: '...',
  backUrls: {...},
  autoReturn: 'approved',
});
// Returns additional orderStatus field
```

### Enhanced Features with Orders API

1. **Order Status Tracking**: Real-time order status updates
2. **Expiration Management**: Built-in order expiration (24 hours)
3. **Metadata Support**: Enhanced metadata for enterprise tracking
4. **Network Preferences**: Control over payment networks
5. **Notification URLs**: Dedicated webhook configuration per order

## Setup Instructions

### 1. Environment Variables

**⚠️ SECURITY CRITICAL**: Never commit real credentials to version control. Always use environment variables.

For detailed security guidelines, see [MERCADOPAGO_CREDENTIALS_SECURITY.md](MERCADOPAGO_CREDENTIALS_SECURITY.md).

**Backend (.env, .env.railway, .env.railway.production):**
```env
# Mercado Pago Credentials (BACKEND ONLY)
MERCADOPAGO_ACCESS_TOKEN=your_access_token_here  # ⚠️ NEVER in frontend
MERCADOPAGO_PUBLIC_KEY=your_public_key_here
MERCADOPAGO_WEBHOOK_SECRET=your_webhook_secret_here
MERCADOPAGO_WEBHOOK_URL=https://byebut.vercel.app/api/mercado-pago/webhook

# Frontend URL for callbacks
FRONTEND_URL=http://localhost:3000
```

**Frontend (landing-next/.env.local):**
```env
# Backend URL for webhook forwarding
BACKEND_URL=http://localhost:3002

# Mercado Pago Webhook Configuration
MERCADOPAGO_WEBHOOK_SECRET=your_webhook_secret_here
MERCADOPAGO_WEBHOOK_URL=https://byebut.vercel.app/api/mercado-pago/webhook

# Mercado Pago Public Key (FRONTEND ONLY - SAFE)
NEXT_PUBLIC_MERCADOPAGO_PUBLIC_KEY=your_public_key_here
```

**❌ NEVER include in frontend:**
- `MERCADOPAGO_ACCESS_TOKEN` - Backend only
- `CLIENT_SECRET` - Backend only

### 2. Database Migrations

Run the migration files to create the necessary tables:

```bash
# Create payment_events table
node --import tsx server/runMigration.ts supabase/migrations/20260730000001_payment_events_table.sql

# Update subscriptions table
node --import tsx server/runMigration.ts supabase/migrations/20260730000002_update_subscriptions_for_reconciliation.sql
```

### 3. Configure Mercado Pago Webhook

1. Go to [Mercado Pago Developer Dashboard](https://developer.mercadopago.com/)
2. Navigate to your application
3. Add webhook URL: `https://byebut.vercel.app/api/mercado-pago/webhook`
4. Configure events:
   - `payment` - Cambios de estado de pagos
   - `preapproval` - Cambios en suscripciones (para suscripciones sin planes asociados)
   - `preapproval_plan` - Cambios en planes de suscripción (para suscripciones con planes asociados)
   - `merchant_order` - Órdenes comerciales
   - `automatic-payments` - Actualizaciones automáticas de tarjetas (Card Updater)

5. Generate and set the webhook secret
6. Test mode URL: `https://byebut.vercel.app/api/mercado-pago/webhook`
7. Production mode URL: `https://byebut.vercel.app/api/mercado-pago/webhook`

## API Endpoints

### POST /api/mercado-pago/webhook (Next.js - New Primary Endpoint)

**Purpose**: Receive Mercado Pago webhook notifications (Next.js proxy)

**URL**: `https://byebut.vercel.app/api/mercado-pago/webhook`

**Headers**:
- `x-signature`: HMAC signature from Mercado Pago
- `x-timestamp`: Timestamp for replay attack prevention
- `x-request-id`: Request ID from Mercado Pago

**Response**:
```json
{
  "received": true,
  "handled": true,
  "action": "payment_processed",
  "processingTimeMs": 45
}
```

### POST /api/payments/webhook (Backend - Internal)

**Purpose**: Internal backend endpoint for webhook processing (called by Next.js)

**Headers**:
- `x-signature`: HMAC signature from Mercado Pago
- `x-timestamp`: Timestamp for replay attack prevention
- `x-request-id`: Request ID from Mercado Pago

### GET /api/payments/order/:orderId (New - Orders API)

**Purpose**: Get order details by ID using Orders API

**Response**:
```json
{
  "success": true,
  "order": {
    "id": "123456789",
    "status": "created",
    "external_reference": "BB-ORDER-123456789",
    "total_amount": 100.00,
    "items": [...]
  }
}
```

**Purpose**: Receive Mercado Pago webhook notifications

**Headers**:
- `x-signature`: HMAC signature from Mercado Pago
- `x-request-id`: Request ID from Mercado Pago

**Rate Limiting**: 60 requests/minute per IP

**Response**:
```json
{
  "received": true,
  "handled": true,
  "action": "payment_processed",
  "payment": {
    "id": "12345",
    "status": "approved",
    "externalReference": "BB-CLNT-12345678",
    "transactionAmount": 100.00,
    "currency": "ARS",
    "payerEmail": "customer@example.com",
    "paymentMethod": "credit_card",
    "processedAt": "2026-07-30T12:00:00Z"
  },
  "processingTimeMs": 45
}
```

### GET /api/payments/subscription/status

**Purpose**: Get current subscription status

**Query Parameters**:
- `external_reference` (optional): External reference from Mercado Pago

**Response**:
```json
{
  "exists": true,
  "subscription": {
    "id": "uuid",
    "status": "active",
    "planType": "enterprise",
    "externalReference": "BB-CLNT-12345678",
    "activatedAt": "2026-07-30T12:00:00Z",
    "currentPeriodEndsAt": "2026-08-30T12:00:00Z",
    "maxDevices": 1000,
    "amount": 100.00,
    "currency": "ARS"
  }
}
```

## Testing with Mercado Pago Sandbox

### 1. Get Test Accounts and Credentials

1. Create a Mercado Pago developer account
2. Create a test application
3. **Create test accounts** (Vendedor and Comprador) - See [MERCADOPAGO_TEST_ACCOUNTS_GUIDE.md](MERCADOPAGO_TEST_ACCOUNTS_GUIDE.md)
4. Copy the Access Token and Public Key for test mode
5. Configure test user credentials in environment variables

### 2. Test Cards

Use Mercado Pago test cards with verified expiration dates:
- **Mastercard**: 5031 7557 3453 0604 | Code: 123 | Expiration: 11/30
- **Visa Credit**: 4509 9535 6623 3704 | Code: 123 | Expiration: 11/30  
- **Visa Debit**: 4410 1036 7243 6886 | Code: 123 | Expiration: 11/30

**Note:** All test cards use expiration 11/30 (November 2030) for validity during testing period.

### 3. Test Payment Flow

```bash
# Create a subscription plan
curl -X POST http://localhost:3001/api/payments/subscription-plan \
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

# Use the returned init_point to complete payment in sandbox
# Check subscription status
curl http://localhost:3001/api/payments/subscription/status?external_reference=BB-TEST-12345678
```

### 3. Simulate Webhook Events

For testing, you can simulate webhook events:

```bash
# Simulate approved payment webhook
curl -X POST http://localhost:3001/api/payments/webhook \
  -H "Content-Type: application/json" \
  -H "x-signature: ts=1234567890,v1=test_signature" \
  -H "x-request-id: test-req-123" \
  -d '{
    "id": "test-event-123",
    "topic": "payment",
    "resource": "/payments/12345",
    "action": "created",
    "data": {
      "id": "12345"
    }
  }'
```

## Testing Cases

### Test Case 1: Approved Payment

**Scenario**: User completes payment successfully

**Expected**:
- Webhook receives `payment.created` event
- Payment status changes to `approved`
- Subscription is provisioned with `active` status
- User receives max devices based on plan type

**Test**:
```typescript
const approvedEvent: WebhookEvent = {
  id: 'approved-payment-123',
  topic: 'payment',
  resource: '/payments/12345',
  action: 'approved',
  receivedAt: new Date().toISOString(),
};

const result = await processWebhook(approvedEvent);
expect(result.handled).toBe(true);
expect(result.payment?.status).toBe('approved');
```

### Test Case 2: Rejected Payment

**Scenario**: Payment is rejected by Mercado Pago

**Expected**:
- Webhook receives payment rejection
- Subscription status changes to `cancelled`
- User is notified of payment failure

**Test**:
```typescript
const rejectedEvent: WebhookEvent = {
  id: 'rejected-payment-123',
  topic: 'payment',
  resource: '/payments/67890',
  action: 'rejected',
  receivedAt: new Date().toISOString(),
};

const result = await processWebhook(rejectedEvent);
expect(result.payment?.status).toBe('rejected');
```

### Test Case 3: Duplicate Payment

**Scenario**: Same payment event is received twice

**Expected**:
- Second event is detected as duplicate
- Cached result is returned
- No duplicate subscription is created

**Test**:
```typescript
const duplicateEvent: WebhookEvent = {
  id: 'test-event-123',
  topic: 'payment',
  resource: '/payments/12345',
  action: 'created',
  receivedAt: new Date().toISOString(),
};

const result1 = await processWebhook(duplicateEvent);
const result2 = await processWebhook(duplicateEvent);

expect(result2.idempotent).toBe(true);
```

### Test Case 4: Invalid Signature

**Scenario**: Webhook request with invalid signature

**Expected**:
- Request is rejected with 401 status
- Error message indicates signature mismatch
- Event is not processed

**Test**:
```typescript
const validation = verifyWebhookSignature({
  xSignatureHeader: 'invalid-signature',
  xRequestIdHeader: 'req-123',
  dataId: '12345',
  secret: 'test-secret',
});

expect(validation.isValid).toBe(false);
expect(validation.reason).toBe('SIGNATURE_MISMATCH');
```

## Frontend Integration

### Subscription Status Component

The `SubscriptionStatus` component provides real-time subscription status:

```tsx
import SubscriptionStatus from './components/SubscriptionStatus';

function PaymentPage() {
  return (
    <SubscriptionStatus 
      externalReference="BB-CLNT-12345678"
      autoPoll={true}
      pollInterval={5000}
      onStatusChange={(status) => console.log('Status changed:', status)}
    />
  );
}
```

### Mercado Pago Checkout

The checkout component automatically polls for status changes:

```tsx
import MercadoPagoCheckout from './components/MercadoPagoCheckout';

function CheckoutPage() {
  return (
    <MercadoPagoCheckout
      currentLang="es"
      currentCurrency="ARS"
      onCurrencyChange={(currency) => console.log(currency)}
      selectedSegment="enterprise"
    />
  );
}
```

## Monitoring & Logging

### Key Metrics to Monitor

- Webhook processing time
- Idempotency cache hit rate
- Payment success/failure rates
- Subscription provisioning errors
- Rate limit violations

### Log Events

The system logs the following events:

- Webhook receipt and validation
- Payment status changes
- Subscription provisioning
- Idempotency cache operations
- Error conditions

### Example Log Output

```
[MercadoPago] Webhook received: payment/created
[MercadoPago] Payment 12345 status: approved, ref: BB-CLNT-12345678
[MercadoPago] ✅ Subscription activated for ref: BB-CLNT-12345678, plan: enterprise
[Payments] Webhook processed: { handled: true, action: 'payment_processed', processingTimeMs: 45 }
```

## Troubleshooting

### Issue: Webhook signature validation fails

**Solution**:
1. Verify `MERCADOPAGO_WEBHOOK_SECRET` is set correctly
2. Check Mercado Pago dashboard for webhook configuration
3. Ensure signature header format is correct: `ts={timestamp},v1={signature}`

### Issue: Subscription not activated after payment

**Solution**:
1. Check payment_events table for webhook logs
2. Verify external_reference matches between payment and subscription
3. Check subscriptions table for error logs
4. Ensure Supabase RLS policies allow service role writes

### Issue: Duplicate subscriptions created

**Solution**:
1. Verify idempotency cache is working
2. Check external_reference uniqueness constraint
3. Review webhook logs for duplicate events

### Issue: Rate limiting blocking legitimate webhooks

**Solution**:
1. Monitor webhook rate in Mercado Pago dashboard
2. Adjust rate limit in `middleware/rateLimiter.ts`
3. Consider implementing Redis-based rate limiting for distributed systems

## Security Considerations

1. **Signature Validation**: Always validate webhook signatures
2. **Rate Limiting**: Protect against webhook flooding attacks
3. **Idempotency**: Prevent duplicate processing
4. **HTTPS**: Use HTTPS for webhook endpoints in production
5. **Secrets Management**: Never commit secrets to version control
6. **RLS Policies**: Ensure proper Row Level Security in Supabase

## Production Checklist

### Basic Configuration
- [x] Set production Mercado Pago credentials
- [x] Configure webhook URL in Mercado Pago dashboard
- [x] Enable HTTPS for webhook endpoint
- [x] Set up monitoring and alerting
- [x] Configure backup for payment_events table
- [x] Test payment flow in sandbox environment
- [x] Set up error logging and notification
- [x] Configure rate limiting appropriately
- [x] Enable Redis for distributed rate limiting (if needed)
- [x] Document escalation procedures for payment issues
- [x] Update Next.js webhook proxy endpoint
- [x] Configure Railway environment variables
- [x] Configure Vercel environment variables
- [x] Test webhook end-to-end in production

### Application Details (Mercado Pago Dashboard)
- [ ] Configure application basic details:
  - [ ] Set application name: "ByeBut Digital Wellness Platform"
  - [ ] Set short name: "byebut-platform"
  - [ ] Add description: "Plataforma de bienestar digital con monitoreo parental y control de tiempo de pantalla"
  - [ ] Select sector: "Tecnología/Salud"
  - [ ] Set production URL: "https://www.byebut.com"
  - [ ] Configure payment solution: "Pagos online" → "No platform" → "Checkout Pro"

### Advanced Settings
- [ ] Configure redirect URLs:
  - [ ] Production: "https://www.byebut.com/success"
  - [ ] Production: "https://www.byebut.com/failure"
  - [ ] Production: "https://www.byebut.com/pending"
  - [ ] Development: "http://localhost:3000/success"
  - [ ] Development: "http://localhost:3000/failure"
  - [ ] Development: "http://localhost:3000/pending"

- [ ] Enable PKCE for OAuth Authorization Code flow (recommended)
- [ ] Verify application permissions:
  - [ ] Read permissions enabled
  - [ ] Write permissions enabled
  - [ ] Offline access enabled (for recurring payments)

### Quality Measurement
- [ ] Complete manual quality measurement:
  - [ ] Have a production payment ID ready
  - [ ] Access "Calidad de integración" in Mercado Pago dashboard
  - [ ] Follow step-by-step quality validation
  - [ ] Address any quality recommendations
- [ ] Prepare for automatic quality measurement (1st-7th of each month)

### Integration Testing
- [ ] Complete integration testing guide:
  - [ ] Test payment creation flow
  - [ ] Test webhook reception
  - [ ] Test subscription provisioning
  - [ ] Test payment status updates
  - [ ] Test error handling
  - [ ] Test refund processing

## Support

For issues related to:
- **Mercado Pago API**: [Mercado Pago Developer Support](https://www.mercadopago.com.mx/developers/es/support)
- **This Integration**: Check the project's issue tracker
- **Payment Issues**: Check payment_events table for detailed logs

## License

This integration is part of the ByeBut project. See main project LICENSE for details.
