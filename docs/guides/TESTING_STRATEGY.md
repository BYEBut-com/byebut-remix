# Testing Strategy - ByeBut Platform

**Professional Testing Strategy** - Last updated: 2026-08-02

## 🎯 Testing Pyramid

```
        /\
       /  \      E2E Tests (10%)
      /----\     Playwright - Critical user flows
     /------\
    /--------\   Integration Tests (30%)
   /----------\  API + Database + Service integration
  /------------\
 /--------------\ Unit Tests (60%)
/________________\ Component + Service + Utility tests
```

## 📊 Current Testing Status

### Frontend (React + TypeScript)

- **Framework**: Vitest + Testing Library
- **E2E**: Playwright
- **Coverage**: Configurado pero necesita expansión
- **Status**: ⚠️ Parcial - Necesita más tests de componentes

### Backend (Node.js + Express)

- **Framework**: Vitest
- **Integration**: Tests de servicios existentes
- **Coverage**: Parcial
- **Status**: ⚠️ Parcial - Necesita más tests de rutas API

### Rust Sidecar

- **Framework**: Cargo test + Criterion (benchmarks)
- **Status**: ⚠️ Parcial - Tests básicos existentes
- **Necesita**: Más tests de integración con PostgreSQL

## 🧪 Unit Tests

### Frontend Components

```bash
# Run unit tests
npm run test

# Run with coverage
npm run test:coverage

# Run UI mode
npm run test:ui
```

### Backend Services

```bash
# Test backend services
npm run test -- server/tests/
```

### Rust Modules

```bash
# Test Rust sidecar
cd rust-sidecar
cargo test

# Run specific test
cargo test curfew_engine

# Run with output
cargo test -- --nocapture
```

## 🔗 Integration Tests

### API Integration

```bash
# Test API endpoints
npm run test -- server/tests/integration/
```

### Database Integration

```bash
# Test database operations
npm run test -- server/tests/database/
```

### Service Integration

```bash
# Test service layer
npm run test -- server/tests/services/
```

## 🎭 E2E Tests

### Critical User Flows

```bash
# Install Playwright browsers
npm run test:e2e:install

# Run E2E tests
npm run test:e2e

# Run E2E with UI
npm run test:e2e:ui

# Run all tests
npm run test:all
```

### E2E Test Coverage

- ✅ User registration flow
- ✅ Login flow
- ✅ Device registration
- ⚠️ Curfew enforcement (needs completion)
- ⚠️ CO2 tracking (needs completion)
- ⚠️ Payment flow (needs completion)

## 📈 Coverage Goals

### Target Coverage

- **Frontend**: 80%+
- **Backend**: 85%+
- **Rust Sidecar**: 75%+

### Current Coverage (Estimado)

- **Frontend**: ~45%
- **Backend**: ~55%
- **Rust Sidecar**: ~40%

## 🔧 Testing Best Practices

### 1. Test Naming

```typescript
// ✅ Good
describe('UserService', () => {
  it('should create user with valid data', async () => {
    // test
  });

  it('should throw error with invalid email', async () => {
    // test
  });
});

// ❌ Bad
describe('UserService', () => {
  it('test1', async () => {
    // test
  });
});
```

### 2. Test Isolation

```typescript
// ✅ Good - Each test is independent
beforeEach(async () => {
  await setupTestDatabase();
  await seedTestData();
});

afterEach(async () => {
  await cleanupTestDatabase();
});

// ❌ Bad - Tests depend on each other
let userId;
it('creates user', async () => {
  userId = await createUser();
});
it('updates user', async () => {
  await updateUser(userId); // Depends on previous test
});
```

### 3. Mock External Services

```typescript
// ✅ Good - Mock external dependencies
jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({
    auth: {
      signIn: jest.fn().mockResolvedValue({ data: { user: { id: '123' } } }),
    },
  })),
}));

// ❌ Bad - Real external calls
const supabase = createClient(process.env.SUPABASE_URL);
```

### 4. Use Test Data Builders

```typescript
// ✅ Good - Test data builder
const buildUser = (overrides = {}) => ({
  email: 'test@example.com',
  password: 'password123',
  ...overrides,
});

it('should create user', async () => {
  const user = buildUser({ email: 'custom@example.com' });
  await createUser(user);
});

// ❌ Bad - Hardcoded test data
it('should create user', async () => {
  await createUser({
    email: 'test@example.com',
    password: 'password123',
    displayName: 'Test User',
    timezone: 'UTC',
    // ... many more fields
  });
});
```

## 🚀 CI/CD Integration

### GitHub Actions Pipeline

El pipeline CI/CD ya está configurado en `.github/workflows/ci.yml`:

- Frontend quality checks (lint, type-check, unit tests)
- Backend quality checks (TypeScript, tests)
- Rust quality checks (clippy, tests, format)
- Security scanning (Trivy, npm audit)
- Build verification
- E2E tests
- Performance tests (Lighthouse CI)

### Pre-commit Hooks

```bash
# Husky pre-commit hook ejecuta:
# - npm run lint
# - npm run format:check
# - npm run generate:docs
```

## 📝 Test Documentation

### Adding New Tests

1. **Unit Test**: Test individual functions/components
2. **Integration Test**: Test service/database interaction
3. **E2E Test**: Test complete user flows

### Test File Structure

```
src/
├── components/
│   ├── Button.tsx
│   └── Button.test.tsx          # Unit test
server/
├── services/
│   ├── userService.ts
│   └── userService.test.ts      # Unit + Integration test
e2e/
├── auth.spec.ts                 # E2E test
└── devices.spec.ts              # E2E test
```

## 🔍 Debugging Tests

### Vitest Debug Mode

```bash
npm run test:ui
```

### Playwright Debug Mode

```bash
npm run test:e2e:ui
```

### Rust Test Debug

```bash
cargo test -- --nocapture
```

## 📊 Test Reports

### Coverage Reports

```bash
# Generate coverage report
npm run test:coverage

# View coverage in browser
open coverage/index.html
```

### E2E Reports

```bash
# Playwright generates HTML report
open playwright-report/index.html
```

## 🎯 Next Steps

### Immediate (Week 1)

- [ ] Add unit tests for critical components (Button, Input, Modal)
- [ ] Add integration tests for API routes
- [ ] Add E2E tests for payment flow

### Short-term (Week 2-3)

- [ ] Increase frontend coverage to 70%+
- [ ] Increase backend coverage to 75%+
- [ ] Add Rust integration tests

### Long-term (Month 1)

- [ ] Achieve 80%+ coverage across all layers
- [ ] Add performance regression tests
- [ ] Add visual regression tests

## 🛠️ Tools Used

- **Frontend**: Vitest, Testing Library, Playwright
- **Backend**: Vitest, Supertest
- **Rust**: Cargo test, Criterion
- **Coverage**: Vitest coverage, Codecov
- **CI/CD**: GitHub Actions

## 📚 Resources

- [Vitest Documentation](https://vitest.dev/)
- [Testing Library](https://testing-library.com/)
- [Playwright](https://playwright.dev/)
- [Rust Testing Guide](https://doc.rust-lang.org/book/ch11-00-testing.html)
