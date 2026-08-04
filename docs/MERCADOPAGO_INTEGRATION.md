# Mercado Pago Integration - Webhook & Reconciliation

## Overview

This implementation provides a robust Mercado Pago integration with webhook handling, payment reconciliation, and subscription management for the ByeBut platform.

## Features

- ✅ **Webhook Signature Validation**: HMAC-SHA256 signature verification for security
- ✅ **Idempotency Handling**: Prevents duplicate event processing
- ✅ **Rate Limiting**: 60 requests/minute per IP for webhook endpoint
- ✅ **Payment Reconciliation**: Automatic subscription provisioning on approved payments
- ✅ **Status Tracking**: Real-time subscription status via polling
- ✅ **Audit Trail**: Complete payment event logging
- ✅ **Error Handling**: Graceful fallbacks and comprehensive logging

## Architecture

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│  Mercado Pago   │────▶│  Webhook Endpoint│────▶│  Reconciliation │
│   Webhooks      │     │  /api/payments/  │     │     Service     │
└─────────────────┘     │     webhook      │     └─────────────────┘
                        └─────────────────┘             │
                                                          ▼
                                                   ┌─────────────────┐
                                                   │   Supabase DB    │
                                                   │  subscriptions   │
                                                   │  payment_events  │
                                                   └─────────────────┘
```

## Setup Instructions

### 1. Environment Variables

Add the following to your `.env` file:

```env
# Mercado Pago Credentials
MERCADOPAGO_ACCESS_TOKEN=your_access_token_here
MERCADOPAGO_PUBLIC_KEY=your_public_key_here
MERCADOPAGO_WEBHOOK_SECRET=your_webhook_secret_here

# Frontend URL for callbacks
FRONTEND_URL=http://localhost:3000
```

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
3. Add webhook URL: `https://your-domain.com/api/payments/webhook`
4. Configure events:
   - `payment`
   - `preapproval`
   - `preapproval_plan`
   - `merchant_order`

5. Generate and set the webhook secret

## API Endpoints

### POST /api/payments/webhook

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

### 1. Get Sandbox Credentials

1. Create a Mercado Pago developer account
2. Create a test application
3. Copy the Access Token and Public Key for sandbox mode

### 2. Test Payment Flow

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

- [ ] Set production Mercado Pago credentials
- [ ] Configure webhook URL in Mercado Pago dashboard
- [ ] Enable HTTPS for webhook endpoint
- [ ] Set up monitoring and alerting
- [ ] Configure backup for payment_events table
- [ ] Test payment flow in sandbox environment
- [ ] Set up error logging and notification
- [ ] Configure rate limiting appropriately
- [ ] Enable Redis for distributed rate limiting (if needed)
- [ ] Document escalation procedures for payment issues

## Support

For issues related to:
- **Mercado Pago API**: [Mercado Pago Developer Support](https://www.mercadopago.com.mx/developers/es/support)
- **This Integration**: Check the project's issue tracker
- **Payment Issues**: Check payment_events table for detailed logs

## License

This integration is part of the ByeBut project. See main project LICENSE for details.
