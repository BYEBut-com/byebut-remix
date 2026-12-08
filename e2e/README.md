# E2E Tests – ByeBut Remix

End-to-end tests for the critical family loop using [Playwright](https://playwright.dev/).

## Test Files

| File                  | What it tests                                                                        |
| --------------------- | ------------------------------------------------------------------------------------ |
| `auth-flow.spec.ts`   | Registration, login, session persistence, logout                                     |
| `family-loop.spec.ts` | **Critical flow**: Login → Dashboard → Pause → Swarm → Feedback                      |
| `no-mocks.spec.ts`    | Integrity guards: no hardcoded names, no fake enterprise data, honest sidecar status |

## Prerequisites

1. Backend running on port 3001: `npm run dev:server`
2. Frontend running on port 3000: `npm run dev`
3. (Optional) Supabase credentials in `.env` for test user seeding

## Run Tests

```bash
# Install Playwright browsers (first time)
npx playwright install --with-deps chromium

# Run all E2E tests headlessly
npx playwright test --config=e2e/playwright.config.ts

# Run with UI mode (visual debugger)
npx playwright test --config=e2e/playwright.config.ts --ui

# Run a specific test file
npx playwright test --config=e2e/playwright.config.ts e2e/family-loop.spec.ts

# Run with visible browser (headed)
npx playwright test --config=e2e/playwright.config.ts --headed
```

## CI Integration

The tests run automatically via GitHub Actions (`.github/workflows/e2e.yml`):

- On push to `main`/`develop`
- On pull requests to `main`
- Manual trigger via `workflow_dispatch`

### Required Secrets for CI

| Secret                      | Description              |
| --------------------------- | ------------------------ |
| `SUPABASE_URL`              | Supabase project URL     |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key (admin) |
| `SUPABASE_ANON_KEY`         | Anon/publishable key     |
| `JWT_SECRET`                | JWT signing secret       |

## Environment Variables

| Variable                    | Default                         | Description                       |
| --------------------------- | ------------------------------- | --------------------------------- |
| `E2E_FRONTEND_URL`          | `http://localhost:3100`         | Frontend base URL                 |
| `E2E_BACKEND_URL`           | `http://localhost:3001`         | Backend API URL                   |
| `E2E_TEST_EMAIL`            | `e2e-test-user@byebut-test.com` | Pre-seeded test user email        |
| `E2E_TEST_PASSWORD`         | `TestPassword123!`              | Test user password                |
| `SUPABASE_URL`              | -                               | Supabase URL for user seeding     |
| `SUPABASE_SERVICE_ROLE_KEY` | -                               | Service role key for user seeding |

## Test Architecture

```
e2e/
├── playwright.config.ts     # Playwright configuration
├── global-setup.ts          # Test user seeding (runs once before all tests)
├── test-constants.ts        # Shared test data
├── .env.e2e                 # Local E2E env template
├── README.md                # This file
├── auth-flow.spec.ts        # Auth tests
├── family-loop.spec.ts      # Critical family loop tests
└── no-mocks.spec.ts         # Integrity guard tests
```

## Writing New Tests

1. Create a new `.spec.ts` file in `e2e/`
2. Import `{ test, expect }` from `@playwright/test`
3. Use `test.describe` for grouping related tests
4. Use `test.beforeEach` for shared setup
5. Add assertions with `expect()`

### Best Practices

- Tests should be **independent** and **idempotent**
- Use unique email addresses for registration tests (`${Date.now()}`)
- Handle both success and error states gracefully
- Take screenshots on failure for debugging
- Don't assume the Rust sidecar is available — handle `degraded` state
