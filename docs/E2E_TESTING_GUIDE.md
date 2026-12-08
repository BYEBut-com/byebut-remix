# E2E Testing Guide for ByeBut Remix

Complete guide for End-to-End testing of the ByeBut application, including local and staging environment setup, test execution, and webhook testing.

> **Nota Importante:** Este proyecto ahora soporta desarrollo local **sin Docker**. Puedes ejecutar tests E2E tanto en entorno local (sin Docker) como en staging (con Docker). Para desarrollo local, usa `npm run local:start`. Ver [docs/LOCAL_DEVELOPMENT_NO_DOCKER.md](LOCAL_DEVELOPMENT_NO_DOCKER.md) para más detalles.

## Table of Contents

1. [Overview](#overview)
2. [Prerequisites](#prerequisites)
3. [Local Environment Setup (Sin Docker)](#local-environment-setup-sin-docker)
4. [Staging Environment Setup (Con Docker)](#staging-environment-setup-con-docker)
5. [Running E2E Tests](#running-e2e-tests)
6. [Test Coverage](#test-coverage)
7. [Webhook Testing](#webhook-testing)
8. [Troubleshooting](#troubleshooting)
9. [CI/CD Integration](#cicd-integration)

## Overview

The E2E testing infrastructure for ByeBut Remix includes:

- **Playwright** for browser automation
- **Local environment** (sin Docker) para desarrollo rápido
- **Docker Compose** para staging environment (opcional)
- **Staging-specific configuration** para testing aislado
- **Webhook testing utilities** para MercadoPago integration
- **Critical flow tests** covering the complete user journey

### Test Files

- `e2e/critical-flow.spec.ts` - Complete critical user flow tests
- `e2e/auth-flow.spec.ts` - Authentication flow tests
- `e2e/family-loop.spec.ts` - Family dashboard and Swarm decision tests
- `e2e/enforcement.spec.ts` - Child device enforcement tests
- `e2e/mercado-pago-webhook.spec.ts` - MercadoPago webhook integration tests

## Prerequisites

### Required Software

- **Node.js** 20+
- **Rust** (para sidecar local)
- **PostgreSQL** 15+ (local installation o Supabase)
- **Docker** y Docker Compose (opcional, solo para staging)
- **Git**
- **Curl** (for health checks)

### Environment Variables

Create a `.env.staging` file based on `.env.staging.example`:

````bash
cp .env.staging.example .env.staging

```text
Required variables:

- `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`
- `JWT_SECRET` - Use a strong secret for staging
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
- `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_PUBLIC_KEY`
- `MERCADOPAGO_WEBHOOK_SECRET`
- `SWARM_ENCRYPTION_KEY`

### Install Dependencies

```bash
npm install
npm run test:e2e:install

```text
## Local Environment Setup (Sin Docker - Recomendado para Desarrollo)

### Quick Start

**Windows:**

```bash
npm run local:start:win

```text
**Linux/Mac:**

```bash
npm run local:start

```text
### Manual Setup

1. **Asegúrate de que PostgreSQL esté ejecutándose:**

   ```bash
   # Linux/Mac
   pg_isready -h localhost -p 5432

   # Windows
   # PostgreSQL debe estar instalado y ejecutándose
````

1. **Configura variables de entorno:**

   ```bash
   cp .env.example .env
   # Edita .env con tu configuración
   ```

1. **Ejecuta migraciones:**

   ```bash
   npm run migrate:db
   ```

1. **Inicia servicios manualmente:**

   ```bash
   # Terminal 1: Rust sidecar
   npm run local:rust

   # Terminal 2: Backend server
   npm run local:server

   # Terminal 3: Frontend
   npm run dev
   ```

1. **Verifica servicios:**
   ```bash
   curl [http://localhost:3102/api/health](http://localhost:3102/api/health)
   curl [http://localhost:8080/health](http://localhost:8080/health)
   ```

### Local Services

- **Frontend:** [http://localhost:3100](http://localhost:3100)
- **Backend API:** [http://localhost:3102](http://localhost:3102)
- **Rust Sidecar:** [http://localhost:8080](http://localhost:8080)
- **PostgreSQL:** localhost:5432

## Staging Environment Setup (Con Docker - Para Testing Aislado)

**Windows:**

````bash
npm run staging:deploy:win

```text
**Linux/Mac:**

```bash
npm run staging:deploy

```text

1. **Load environment variables:**

   ```bash
   # Windows
   copy .env.staging .env.local

   # Linux/Mac
   cp .env.staging .env.local
````

1. **Build and start services:**

   ```bash
   docker-compose -f docker-compose.staging.yml build
   docker-compose -f docker-compose.staging.yml up -d
   ```

1. **Verify services are running:**

   ```bash
   docker-compose -f docker-compose.staging.yml ps
   ```

1. **Check service health:**
   ```bash
   curl [http://localhost:3102/api/monitoring/health](http://localhost:3102/api/monitoring/health)
   ```

### Staging Services

- **Frontend:** [http://localhost:3100](http://localhost:3100)
- **Backend API:** [http://localhost:3102](http://localhost:3102)
- **Rust Sidecar:** [http://localhost:8080](http://localhost:8080)
- **PostgreSQL:** localhost:5432

### Staging Management Commands

````bash
# Stop staging

npm run staging:stop

# View logs

npm run staging:logs

# Start webhook testing with ngrok

npm run staging:webhook

```text
## Running E2E Tests

### Local Development Tests (Sin Docker)

Tests contra el entorno local de desarrollo:

```bash
# Asegúrate de que los servicios locales estén ejecutándose

npm run local:start

# Run all E2E tests

npm run test:e2e

# Run with UI mode

npm run test:e2e:ui

# Run specific test file

npx playwright test --config=e2e/playwright.config.ts e2e/critical-flow.spec.ts

# Run with debug mode

npx playwright test --config=e2e/playwright.config.ts --debug

```text
### Staging Environment Tests (Con Docker)

Tests against the staging deployment:

**Windows:**

```bash
npm run staging:test:win

```text
**Linux/Mac:**

```bash
npm run staging:test

```text
### Manual Staging Tests

```bash
# Set environment variables

export STAGING_FRONTEND_URL=[http://localhost:3100](http://localhost:3100)
export STAGING_BACKEND_URL=[http://localhost:3102](http://localhost:3102)
export E2E_TEST_EMAIL=e2e-staging-test@byebut.com
export E2E_TEST_PASSWORD=StagingTest123!
export STAGING_SUPABASE_URL=$SUPABASE_URL
export STAGING_SUPABASE_SERVICE_ROLE_KEY=$SUPABASE_SERVICE_ROLE_KEY

# Run tests

npx playwright test --config=e2e/playwright.config.staging.ts

```text
### Test Results

View test reports:

```bash
# Local tests

npx playwright show-report playwright-report

# Staging tests

npx playwright show-report playwright-report-staging

```text
## Test Coverage

### Critical Flow Tests (`critical-flow.spec.ts`)

✅ **Registration Flow**

- Email/password registration
- Form validation
- Post-registration redirection

✅ **Login Flow**

- Email/password authentication
- Session persistence
- Logout functionality

✅ **Dashboard Navigation**

- Dashboard loading
- Device section display
- Empty state handling

✅ **Device Management**

- Device pause functionality
- Status updates
- Resume functionality

✅ **Swarm Decision Panel**

- Decision display
- Explanation content
- Agent role badges
- Autonomy level indicators

✅ **Feedback Submission**

- Approve/reject actions
- Star rating submission
- Feedback confirmation

### Authentication Tests (`auth-flow.spec.ts`)

✅ Landing page loads correctly
✅ Registration creates new accounts
✅ Login with existing credentials
✅ Session persistence on refresh
✅ Logout clears session

### Family Loop Tests (`family-loop.spec.ts`)

✅ Complete family dashboard flow
✅ Device pause interaction
✅ Swarm decision display
✅ Feedback submission
✅ Star rating functionality

### Enforcement Tests (`enforcement.spec.ts`)

✅ Child device section display
✅ Empty state handling
✅ Device linking modal
✅ Registration code validation
✅ Device status management

### Webhook Tests (`mercado-pago-webhook.spec.ts`)

✅ Webhook endpoint accepts notifications
✅ Signature verification
✅ Approved payment processing
✅ Pending payment handling
✅ Failed payment handling
✅ Non-payment event filtering
✅ Payment preference creation
✅ Error handling for invalid data

## Webhook Testing

### MercadoPago Webhook Testing

The webhook testing utilities provide helpers for testing MercadoPago payment notifications.

#### Using Webhook Test Utilities

```typescript
import {
  createTestPaymentPayload,
  createPaymentWithStatus,
  sendTestWebhook,
  MercadoPagoTestScenarios,
} from './utils/webhook-tester';

// Create test payment
const payload = createTestPaymentPayload({
  external_reference: 'test_user_123',
  metadata: {
    user_id: 'test-user-123',
    plan_id: 'family-monthly',
  },
});

// Send webhook
const result = await sendTestWebhook(
  {
    webhookUrl: '[http://localhost:3102/api/payments/webhook',](http://localhost:3102/api/payments/webhook',)
    secretKey: 'your-webhook-secret',
    testMode: true,
  },
  payload
);

```text
#### Webhook Test Scenarios

- **Approved Payment** - Successful payment processing
- **Pending Payment** - Payment in contingency state
- **Rejected Payment** - Insufficient funds rejection
- **Rejected CC** - Credit card issuer rejection

#### Manual Webhook Testing

Start webhook testing with ngrok:

```bash
npm run staging:webhook

```text
This creates a public tunnel to your staging backend for receiving real MercadoPago webhooks.

## Troubleshooting

### Staging Environment Issues

**Services won't start:**

```bash
# Check logs

docker-compose -f docker-compose.staging.yml logs

# Restart services

docker-compose -f docker-compose.staging.yml restart

# Rebuild containers

docker-compose -f docker-compose.staging.yml up -d --build

```text
**Database connection issues:**

```bash
# Check PostgreSQL health

docker-compose -f docker-compose.staging.yml exec postgres pg_isready

# View database logs

docker-compose -f docker-compose.staging.yml logs postgres

```text
### E2E Test Failures

**Tests timeout:**

- Increase timeout in `playwright.config.ts`
- Check if staging services are running
- Verify network connectivity

**Authentication failures:**

- Check test user credentials in global setup
- Verify Supabase connection
- Check environment variables

**Element not found errors:**

- Update selectors to match current UI
- Increase wait times for dynamic content
- Check if page structure has changed

### Webhook Testing Issues

**Signature verification failures:**

- Ensure `MERCADOPAGO_WEBHOOK_SECRET` matches
- Check webhook payload format
- Verify signature generation method

**Webhook not received:**

- Check ngrok tunnel is running
- Verify webhook URL in MercadoPago dashboard
- Check firewall rules

## CI/CD Integration

### GitHub Actions Example

```yaml
name: E2E Tests

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

jobs:
  e2e-tests:
    runs-on: ubuntu-latest

    steps:

      - uses: actions/checkout@v3

      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '20'

      - name: Install dependencies
        run: npm install

      - name: Install Playwright browsers
        run: npx playwright install --with-deps chromium

      - name: Deploy staging
        run: npm run staging:deploy
        env:
          POSTGRES_PASSWORD: ${{ secrets.POSTGRES_PASSWORD }}
          JWT_SECRET: ${{ secrets.JWT_SECRET }}
          SUPABASE_URL: ${{ secrets.SUPABASE_URL }}
          SUPABASE_SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}

      - name: Run E2E tests
        run: npm run staging:test
        env:
          STAGING_FRONTEND_URL: [http://localhost:3100](http://localhost:3100)
          STAGING_BACKEND_URL: [http://localhost:3102](http://localhost:3102)

      - name: Upload test results
        if: always()
        uses: actions/upload-artifact@v3
        with:
          name: playwright-report
          path: playwright-report-staging/

      - name: Stop staging
        if: always()
        run: npm run staging:stop

```text
## Best Practices

1. **Run tests before deploying** to production
2. **Keep test data isolated** from production data
3. **Use staging-specific credentials** only
4. **Clean up test data** after test runs
5. **Monitor test execution time** and optimize slow tests
6. **Update tests** when UI changes are made
7. **Review test reports** after each run

## Support

For issues or questions:

- Check the troubleshooting section above
- Review test logs in `playwright-report/`
- Check staging service logs with `npm run staging:logs`
- Verify environment variables are set correctly
````
