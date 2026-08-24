# Mercado Pago Integration - Quick Start Guide

## Prerequisites

- Node.js 18+ installed
- Mercado Pago Developer Account
- Supabase project configured
- Backend server running

## Step 1: Configure Environment Variables

Create or update your `.env` file:

```env
# Mercado Pago Sandbox Credentials
MERCADOPAGO_ACCESS_TOKEN=APP_USR-XXXXXXXXXXXX
MERCADOPAGO_PUBLIC_KEY=APP_USR-XXXXXXXXXXXX
MERCADOPAGO_WEBHOOK_SECRET=your_webhook_secret_here

# Frontend URL
FRONTEND_URL=http://localhost:3000
```

## Step 2: Run Database Migrations

```bash
# Navigate to your project directory
cd "ByeBut Remix"

# Run the payment events migration
node --import tsx server/runMigration.ts supabase/migrations/20260730000001_payment_events_table.sql

# Run the subscriptions update migration
node --import tsx server/runMigration.ts supabase/migrations/20260730000002_update_subscriptions_for_reconciliation.sql
```

## Step 3: Start the Backend Server

```bash
# Start the backend server
npm run dev:server
```

The server will start on `http://localhost:3002`

## Step 4: Start the Frontend

```bash
# In a new terminal, start the frontend
npm run dev
```

The frontend will start on `http://localhost:3000`

## Step 5: Test the Integration

### 5.1 Check Mercado Pago Configuration

```bash
curl http://localhost:3002/api/payments/config
```

Expected response:
```json
{
  "configured": true,
  "publicKey": "APP_USR-XXXXXXXXXXXX",
  "tiers": [...],
  "supportedCurrencies": ["ARS", "BRL", "USD", ...],
  "supportedSegments": ["enterprise", "hospital", "government", ...]
}
```

### 5.2 Create a Test Subscription Plan

```bash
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

Expected response:
```json
{
  "success": true,
  "plan": {
    "id": "mp-12345",
    "preapprovalPlanId": "MP-PLAN-12345",
    "initPoint": "https://www.mercadopago.com/checkout/v1/redirect?pref_id=...",
    "status": "pending",
    "reason": "Test Subscription",
    "externalReference": "BB-TEST-12345678",
    "createdAt": "2026-07-30T12:00:00Z"
  },
  "pricing": {
    "usdMonthlyPerSeat": 6.0,
    "tierName": "Starter Corporate Tier (1-50 seats)",
    "discountPct": 0
  }
}
```

### 5.3 Complete Payment in Mercado Pago Sandbox

1. Copy the `initPoint` URL from the response
2. Open it in your browser
3. Complete the payment using Mercado Pago sandbox test credentials
4. After payment, Mercado Pago will send a webhook to your server

### 5.4 Check Subscription Status

```bash
# Using external reference
curl http://localhost:3002/api/payments/subscription/status?external_reference=BB-TEST-12345678
```

Expected response after payment:
```json
{
  "exists": true,
  "subscription": {
    "id": "uuid",
    "status": "active",
    "planType": "enterprise",
    "externalReference": "BB-TEST-12345678",
    "activatedAt": "2026-07-30T12:00:00Z",
    "currentPeriodEndsAt": "2026-08-30T12:00:00Z",
    "maxDevices": 1000,
    "amount": 50.00,
    "currency": "ARS"
  }
}
```

### 5.5 Test Webhook Manually (Optional)

For testing without actual payment, you can simulate webhooks:

```bash
curl -X POST http://localhost:3002/api/payments/webhook \
  -H "Content-Type: application/json" \
  -H "x-signature: ts=1234567890,v1=test" \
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

## Step 6: Test Frontend Integration

1. Navigate to `http://localhost:3000`
2. Go to the enterprise/checkout page
3. Fill in the subscription form
4. Click "Generate Plan"
5. Complete the payment process
6. Observe the real-time status updates

## Common Issues & Solutions

### Issue: "MERCADOPAGO_ACCESS_TOKEN not configured"

**Solution**: Ensure the environment variable is set in your `.env` file and the server is restarted.

### Issue: Webhook signature validation fails

**Solution**: In development mode, signature validation is bypassed if no secret is configured. For production, set `MERCADOPAGO_WEBHOOK_SECRET`.

### Issue: Database migration fails

**Solution**: Ensure your Supabase connection is configured correctly and you have the necessary permissions.

### Issue: Subscription status remains "pending"

**Solution**: 
- Check that webhooks are being received in server logs
- Verify Mercado Pago webhook configuration
- Check payment_events table for error logs

## Next Steps

1. Configure production Mercado Pago credentials
2. Set up webhook URL in Mercado Pago dashboard
3. Enable HTTPS for production
4. Set up monitoring and alerting
5. Test in production sandbox before going live

## Support

For detailed documentation, see [MERCADOPAGO_INTEGRATION.md](./MERCADOPAGO_INTEGRATION.md)

For issues, check the server logs and the `payment_events` table in Supabase.
