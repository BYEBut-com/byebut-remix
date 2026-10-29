# Test Coverage Improvement Plan - ByeBut Remix

## Current State (August 2026)

### Test Infrastructure

- ✅ **Vitest** configured for unit/integration tests
- ✅ **Playwright** configured for E2E tests
- ✅ **Coverage tracking** with v8 provider
- ✅ **270 test files** already present
- ✅ **Critical paths** identified for coverage thresholds

### Current Coverage Targets

````Lines: 60% (critical paths)
Functions: 55% (critical paths)

```text
### Critical Paths Currently Tracked

```src/hooks/**/*.{ts,tsx}
src/lib/api.ts
src/lib/supabase.ts
src/lib/crypto/**/*.{ts,tsx}
src/components/SwarmDecisionPanel.tsx
src/components/FamilyDashboard.tsx
src/components/AuthModal.tsx
src/components/AuthenticationSystem.tsx

```text
## Coverage Analysis

### Tested Components ✅

- SwarmDecisionPanel (270 test files)
- FamilyDashboard
- AuthModal
- AuthenticationSystem
- API client
- Crypto utilities
- Custom hooks

### Untested/Under-tested Areas 🔴

1. **Backend Endpoints** - Limited E2E coverage
   - Payment webhooks (Mercado Pago)
   - Device commands
   - Organization management
   - GDPR operations (deletion, export)

1. **Frontend Pages**
   - Blog.tsx
   - Careers.tsx
   - Community.tsx
   - Features.tsx
   - Pricing.tsx
   - Status.tsx
   - Help.tsx
   - Contact.tsx

1. **Context API** (New)
   - ThemeContext
   - I18nContext
   - AppUIContext

1. **Rust Sidecar**
   - No unit tests visible
   - Integration tests with backend missing

1. **Database Migrations**
   - Schema validation tests missing
   - RLS policy tests missing

## Improvement Plan

### Phase 1: Backend API Tests (Week 1-2)

#### 1.1 Payment Endpoints (Critical)

```typescript
// server/tests/payments.test.ts
describe('POST /api/payments/subscription-plan', () => {
  test('creates subscription with valid data', async () => {
    const response = await request(app).post('/api/payments/subscription-plan').send({
      payerEmail: 'test@example.com',
      seats: 10,
      totalAmount: 100,
      currency: 'ARS',
    });

    expect(response.status).toBe(200);
    expect(response.body).toHaveProperty('preapprovalPlanId');
  });

  test('fails with missing MERCADOPAGO_ACCESS_TOKEN', async () => {
    process.env.MERCADOPAGO_ACCESS_TOKEN = '';
    const response = await request(app).post('/api/payments/subscription-plan').send({/* ... */});

    expect(response.status).toBe(500);
    expect(response.body).toHaveProperty('error');
  });

  test('processes webhook with idempotency', async () => {
    // Test duplicate webhook handling
  });
});

```text
#### 1.2 Device Endpoints

```typescript
// server/tests/devices.test.ts
describe('Device API', () => {
  test('creates device with valid data');
  test('enforces device limit per user');
  test('sends unlock token on request');
  test('validates device public key');
});

```text
#### 1.3 Organization Endpoints

```typescript
// server/tests/organizations.test.ts
describe('Organization API', () => {
  test('creates organization with valid data');
  test('enforces user as owner on creation');
  test('adds organization members');
  test('manages organization roles');
  test('enforces RLS policies');
});

```text
#### 1.4 GDPR Operations

```typescript
// server/tests/dataOperations.test.ts
describe('GDPR Data Operations', () => {
  test('exports user data in portable format');
  test('deletes user and related data (Art. 17)');
  test('handles deletion requests with consent');
  test('validates DPA provider status');
});

```text
### Phase 2: Frontend Page Tests (Week 2-3)

#### 2.1 Static Pages

```typescript
// src/components/pages/Blog.test.tsx
describe('Blog Page', () => {
  test('renders blog list');
  test('renders blog post detail');
  test('filters by language');
  test('handles missing blog posts gracefully');
});

```text
#### 2.2 Public Pages

```typescript
// src/components/pages/{Pricing,Features,Contact}.test.tsx
describe('Public Pages', () => {
  test('renders with correct language');
  test('displays pricing tiers');
  test('shows contact form');
  test('validates email in contact form');
});

```text
### Phase 3: Context API Tests (Week 3)

#### 3.1 ThemeContext Tests

```typescript
// src/contexts/__tests__/ThemeContext.test.tsx
describe('ThemeContext', () => {
  test('initializes with system preference');
  test('persists theme to localStorage');
  test('toggles between light and dark');
  test('applies class to document root');
});

```text
#### 3.2 I18nContext Tests

```typescript
// src/contexts/__tests__/I18nContext.test.tsx
describe('I18nContext', () => {
  test('persists language selection');
  test('provides correct translations');
  test('switches language');
  test('handles missing translations gracefully');
});

```text
#### 3.3 AppUIContext Tests

```typescript
// src/contexts/__tests__/AppUIContext.test.tsx
describe('AppUIContext', () => {
  test('opens/closes modals');
  test('manages form data state');
  test('tracks user type selection');
  test('resets all UI state');
});

```text
### Phase 4: Migration Tests (Week 4)

#### 4.1 Database Migration Validation

```typescript
// supabase/tests/migrations.test.sql
-- Test each migration:
-- - Schema correctness
-- - Foreign key integrity
-- - RLS policies
-- - Index creation

```text
#### 4.2 Rust Sidecar Integration

```rust
// rust-sidecar/tests/integration_tests.rs
#[tokio::test]
async fn test_curfew_engine() { }

#[tokio::test]
async fn test_blind_relay_encryption() { }

#[tokio::test]
async fn test_habit_tracking() { }

```text
## Coverage Targets (Updated)

### After Phase 1 (Backend)

```Backend API coverage:     75%
Payments:                 90%
Webhooks:                 85%
GDPR operations:          80%

```text
### After Phase 2 (Frontend)

```Frontend components:      70%
Page components:          65%
Overall frontend:         75%

```text
### After Phase 3 (Context)

```Context hooks:           95%
Custom hooks:            90%

```text
### After Phase 4 (Integration)

```End-to-end flows:        85%
Database operations:      80%
Sidecar integration:      70%

```text
## Testing Utilities

### Test Helper Functions

```typescript
// src/test/helpers.ts
export function renderWithProviders(component: React.ReactElement) {
  return render(component, {
    wrapper: ({ children }) => (
      <ThemeProvider>
        <I18nProvider>
          <AppUIProvider>
            {children}
          </AppUIProvider>
        </I18nProvider>
      </ThemeProvider>
    ),
  });
}

// server/test/helpers.ts
export async function createTestUser() {
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: `test-${Date.now()}@example.com`,
    password: 'test123456',
    email_confirm: true,
  });
  if (error) throw error;
  return data;
}

export async function createTestDevice(userId: string) {
  // Create device for testing
}

```text
### Mock Factories

```typescript
// src/test/factories.ts
export const createMockUser = (overrides = {}) => ({
  id: 'user-123',
  email: 'test@example.com',
  user_metadata: { segment: 'family' },
  ...overrides,
});

export const createMockDevice = (overrides = {}) => ({
  id: 'device-123',
  device_id: 'imei-12345',
  device_type: 'android',
  ...overrides,
});

```text
## Running Tests

### Unit/Integration Tests

```bash
# Run all tests

npm run test

# Run specific test file

npm run test -- src/components/AuthModal.test.tsx

# Watch mode

npm run test -- --watch

# Coverage report

npm run test:coverage

# View coverage in HTML

open coverage/index.html

```text
### E2E Tests

```bash
# Run all E2E tests

npm run test:e2e

# Run specific spec

npm run test:e2e -- auth-flow.spec.ts

# UI mode (visual)

npm run test:e2e:ui

# Install browsers (first time)

npm run test:e2e:install

```text
### Backend Tests

```bash
# Run backend tests

npm run test -- server/tests/


npm run test -- server/tests/ --watch

# Specific test

npm run test -- server/tests/payments.test.ts

```text
## Continuous Integration

### GitHub Actions Workflow

```yaml
# .github/workflows/tests.yml

name: Tests

on: [push, pull_request]

jobs:
  unit-tests:
    runs-on: ubuntu-latest
    steps:

      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
      - run: npm ci
      - run: npm run test
      - run: npm run test:coverage
      - uses: codecov/codecov-action@v4

  e2e-tests:
    runs-on: ubuntu-latest
    steps:

      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
      - run: npm ci
      - run: npm run build
      - run: npm run test:e2e
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: playwright-report

```text
## Success Metrics

| Metric            | Current | Target | Timeline |
| ----------------- | ------- | ------ | -------- |
| Backend coverage  | 40%     | 80%    | Week 2   |
| Frontend coverage | 60%     | 75%    | Week 3   |
| Context coverage  | 0%      | 95%    | Week 3   |
| E2E coverage      | 60%     | 85%    | Week 4   |
| Overall           | 55%     | 80%    | Week 4   |

## Code Coverage Badges

Add to README:

```markdown
[![codecov]([https://codecov.io/gh/byebut-latam/byebut-remix/branch/main/graph/badge.svg](https://codecov.io/gh/byebut-latam/byebut-remix/branch/main/graph/badge.svg))]([https://codecov.io/gh/byebut-latam/byebut-remix](https://codecov.io/gh/byebut-latam/byebut-remix))

```text
## Documentation

Each test should include:

```typescript
/**

 * Test: [Feature Name]
 * Tests: [What is being tested]
 * Expected: [Expected behavior]
 * Edge cases: [Any edge cases covered]
 */
describe('Feature', () => {
  test('works correctly', () => {
    // ...
  });
});

```text
## Review Checklist

- [ ] All critical paths have 80%+ coverage
- [ ] No regressions detected
- [ ] E2E tests pass on CI
- [ ] Performance benchmarks acceptable
- [ ] Documentation updated
- [ ] Team trained on testing practices

## References

- Vitest: [https://vitest.dev/](https://vitest.dev/)
- Playwright: [https://playwright.dev/](https://playwright.dev/)
- Testing Library: [https://testing-library.com/](https://testing-library.com/)
- Coverage: [https://v8.dev/](https://v8.dev/)

## Timeline

- **Week 1:** Backend API tests
- **Week 2:** Frontend page tests
- **Week 3:** Context API + optimization
- **Week 4:** Integration + documentation

## Created

August 2026

## Approver

QA Lead, Tech Lead
````
