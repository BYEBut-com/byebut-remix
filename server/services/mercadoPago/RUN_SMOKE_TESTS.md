# Mercado Pago Smoke Tests

## Quick Start

Run all smoke tests in simulation mode:

```bash
# Windows (PowerShell)
$env:FORCE_SIMULATION_MODE="true"; node server/services/mercadoPago/smoke-tests.js

# Windows (CMD)
set FORCE_SIMULATION_MODE=true && node server/services/mercadoPago/smoke-tests.js

# Unix/Linux/Mac
FORCE_SIMULATION_MODE=true node server/services/mercadoPago/smoke-tests.js
```

## Individual Tests

### Test 1: Family Subscription Creation

Tests the creation of a family subscription in simulation mode.

```bash
FORCE_SIMULATION_MODE=true node -e "
const mp = require('./server/services/mercadoPago.js');
mp.createFamilySubscription({
  payerEmail: 'test@example.com',
  billingCycle: 'monthly',
  currency: 'USD',
  externalReference: 'test-ref-' + Date.now()
}).then(r => console.log('✅', r)).catch(e => console.error('❌', e));
"
```

### Test 2: Webhook Processing

Tests webhook processing with a mock payment event.

```bash
FORCE_SIMULATION_MODE=true node -e "
const mp = require('./server/services/mercadoPago.js');
mp.processWebhook({
  id: 'test-' + Date.now(),
  action: 'payment.created',
  data: { id: 'payment-' + Date.now() },
  date_created: new Date().toISOString(),
  type: 'payment',
  api_version: 'v1'
}).then(r => console.log('✅', r)).catch(e => console.error('❌', e));
"
```

### Test 3: Simple Refund

Tests refund processing in simulation mode.

```bash
FORCE_SIMULATION_MODE=true node -e "
const mp = require('./server/services/mercadoPago.js');
mp.refundPayment('payment-' + Date.now()).then(r => console.log('✅', r)).catch(e => console.error('❌', e));
"
```

## Expected Output

All tests should show:

- ✅ Family subscription created successfully
- ✅ Webhook processed successfully
- ✅ Refund processed successfully

## Safety Notes

- **Always run with `FORCE_SIMULATION_MODE=true`** to avoid real payment operations
- Tests use mock data and don't interact with real Mercado Pago APIs in simulation mode
- No real charges or refunds are processed during smoke tests

## Troubleshooting

If tests fail:

1. Ensure `FORCE_SIMULATION_MODE=true` is set
2. Check that the Mercado Pago module is properly initialized
3. Verify all dependencies are installed
4. Check console logs for specific error messages
