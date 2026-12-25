> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# MercadoPago Test Execution Guide

## Quick Start

### Run All MercadoPago Tests

````bash
npm run test:mercadopago

```text
### Run MercadoPago Tests in Watch Mode

```bash
npm run test:mercadopago:watch

```text
### Run All Tests (Frontend + Backend)

```bash
npm run test

```text
---

## Test Suite Overview

### File Location

- **Main Suite**: `server/tests/mercadoPago.e2e.test.ts`
- **Legacy Tests**: `server/tests/mercadoPago.test.ts`

### Test Statistics

- **Total Tests**: 26
- **Pass Rate**: 100% (26/26)
- **Execution Time**: ~5-6 seconds

### Coverage by Category

| Category                  | Tests | Focus                                                        |
| ------------------------- | ----- | ------------------------------------------------------------ |
| **Complete Payment Flow** | 6     | Subscription plan → approval → webhook → subscription active |
| **Security**              | 7     | HMAC-SHA256 signature validation, replay attack prevention   |
| **Idempotency**           | 4     | Duplicate webhook handling, concurrent request safety        |
| **Reconciliation**        | 4     | Database consistency, payment-subscription linkage           |
| **Error Handling**        | 5     | Malformed payloads, connection errors, timeouts              |

---

## Test Execution Details

### Section 1: Complete Payment Flow

**Tests**: 6
**Purpose**: End-to-end validation of entire MercadoPago payment lifecycle

```bash
✓ should create subscription plan with valid parameters
✓ should handle approved payment webhook and activate subscription
✓ should track complete flow from plan creation to subscription activation
✓ should handle rejected payment and keep subscription in cancelled state
✓ should handle pending payment and keep subscription waiting for approval
✓ should handle refunded payment and cancel subscription

```text
**Key Validations**:

- Plan creation with correct structure
- Payment webhook processing
- Subscription provisioning in Supabase
- Status transitions (pending → active → cancelled)

### Section 2: Security - Webhook Signature Validation

**Tests**: 4
**Purpose**: Verify HMAC-SHA256 signature validation and timestamp validation

```bash
✓ should validate correct HMAC-SHA256 signature
✓ should reject invalid signature
✓ should reject missing x-signature header
✓ should enforce timestamp within 5 minute window

```text
**Key Validations**:

- Manifest format: `id:xxx;request-id:yyy;ts:zzz;`
- HMAC-SHA256 verification with webhook secret
- Timestamp age validation (5-minute window)
- Header presence checks

### Section 3: Security - Replay Attack Prevention

**Tests**: 3
**Purpose**: Prevent duplicate webhook processing via nonce + timestamp

```bash
✓ should detect and reject duplicate webhook (same event ID)
✓ should use nonce + timestamp to prevent replay attacks
✓ should clear expired nonces from cache after TTL

```text
**Key Validations**:

- Event ID deduplication
- Nonce generation from signature + timestamp
- TTL-based cache expiration (15 minutes)
- Concurrent duplicate detection

### Section 4: Idempotency - Duplicate Webhook Prevention

**Tests**: 4
**Purpose**: Ensure webhooks are processed exactly once despite duplicates

```bash
✓ should cache first webhook processing result
✓ should return cached result for duplicate event without re-processing
✓ should process different events separately (not share cache)
✓ should handle concurrent duplicate webhooks safely

```text
**Key Validations**:

- Result caching by event ID
- Cache hit detection
- Concurrent request safety
- Event isolation

### Section 5: Reconciliation - Database Consistency

**Tests**: 4
**Purpose**: Verify payment and subscription records are properly synchronized

```bash
✓ should create subscription record on approved payment
✓ should log payment event for audit trail
✓ should update subscription status on payment status change
✓ should verify referential integrity between payment and subscription

```text
**Key Validations**:

- Subscription creation with correct fields
- Payment event audit logging
- Status updates on payment changes
- Foreign key relationships

### Section 6: Error Handling & Edge Cases

**Tests**: 5
**Purpose**: Graceful handling of error conditions

```bash
✓ should handle malformed webhook payload gracefully
✓ should handle invalid payment resource format
✓ should timeout on slow webhook processing
✓ should handle Supabase connection errors gracefully
✓ should handle network timeouts without hanging

```text
**Key Validations**:

- Null/undefined payload handling
- Missing required fields
- Processing timeouts (30s)
- Connection error recovery
- Network error handling

---

## Running Tests with Detailed Output

### Show Test Names & Timings

```bash
npm run test:mercadopago -- --reporter=verbose

```text
### Generate Coverage Report

```bash
npm run test:coverage -- server/tests/mercadoPago.e2e.test.ts

```text
### Run Specific Test Suite

```bash
npm run test:mercadopago -- --grep "Complete Payment Flow"

```text
### Run Specific Test

```bash
npm run test:mercadopago -- --grep "should validate correct HMAC"

```text
---

## Debugging Tests

### Run in Watch Mode with UI

```bash
npm run test:mercadopago:watch

```text
### Add Console Logs

Edit `server/tests/mercadoPago.e2e.test.ts` and add `console.log()` statements:

```typescript
it('should validate signature', () => {
  console.log('Testing signature validation');
  expect(signature).toBe(expected);
});

```text
### Inspect Failed Assertions

```bash
npm run test:mercadopago -- --reporter=verbose 2>&1 | grep -A 10 "FAIL"

```text
---

## CI/CD Integration

### GitHub Actions Example

```yaml

- name: Run MercadoPago Tests
  run: npm run test:mercadopago

- name: Upload Coverage
  run: npm run test:coverage -- server/tests/mercadoPago.e2e.test.ts

```text
### Pre-commit Hook

Add to `.husky/pre-commit`:

```bash
npm run test:mercadopago || exit 1

```text
---

## Test Data & Mocking

### Mock Database

Tests use in-memory Map for database simulation:

```typescript
const mockDB = {
  subscriptions: new Map<string, SubscriptionRecord>(),
  paymentEvents: new Map<string, any>(),
};

```text
### Mock Webhook Events

Standard event structure:

```typescript
const event: WebhookEvent = {
  id: 'evt-123',
  topic: 'payment',
  resource: '/payments/12345',
  action: 'approved',
  receivedAt: new Date().toISOString(),
};

```text
### Mock Signature Generation

```typescript
const manifest = `id:${dataId};request-id:${requestId};ts:${timestamp};`;
const v1 = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
const signatureHeader = `ts=${timestamp},v1=${v1}`;

```text
---

## Troubleshooting

### Tests Not Running

**Problem**: `No test files found`
**Solution**: Ensure `vitest.config.ts` includes `server/tests/**/*.test.ts` in `include` pattern

### Timeout Errors

**Problem**: Tests timeout at 30 seconds
**Solution**: Increase timeout in individual tests:

```typescript
it('slow test', async () => {
  // test code
}, 60000); // 60 second timeout

```text
### Import Errors

**Problem**: Cannot import from `../services/mercadoPago`
**Solution**: Ensure TypeScript path aliases are configured in `tsconfig.json`

### Cache Issues

**Problem**: Tests fail intermittently
**Solution**: Clear cache and re-run:

```bash
rm -rf node_modules/.vite
npm run test:mercadopago

```text
---

## Performance Benchmarks

| Test Name                      | Time       | Target      |
| ------------------------------ | ---------- | ----------- |
| Complete flow (6 tests)        | ~2ms       | <5ms        |
| Security suite (7 tests)       | ~3ms       | <10ms       |
| Idempotency suite (4 tests)    | ~23ms      | <50ms       |
| Reconciliation suite (4 tests) | ~0ms       | <5ms        |
| Error handling suite (5 tests) | ~507ms     | <1000ms     |
| **Total**                      | **~535ms** | **<5000ms** |

---

## Next Steps

1. **Coverage**: Monitor test coverage with `npm run test:coverage`
2. **Integration**: Add real MercadoPago API tests with sandbox credentials
3. **E2E**: Add Playwright tests for frontend checkout flow
4. **Performance**: Profile webhook processing under load

---

## Related Documentation

- [MercadoPago Integration](./MERCADOPAGO_INTEGRATION.md)
- [TEST_COVERAGE_AUDIT.md](../TEST_COVERAGE_AUDIT.md)
- [Webhook Security](./architecture/WEBHOOK_SECURITY.md)
````
