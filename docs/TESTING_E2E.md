# ByeBut E2E Testing Guide

Guía completa para ejecutar, escribir y debuguear tests end-to-end del sistema ByeBut.

## Tabla de Contenidos

1. [Quick Start](#quick-start)
2. [Setup Inicial](#setup-inicial)
3. [Ejecutar Tests](#ejecutar-tests)
4. [Estructura de Tests](#estructura-de-tests)
5. [Escribir Nuevos Tests](#escribir-nuevos-tests)
6. [Debugging](#debugging)
7. [CI/CD Integration](#cicd-integration)

---

## Quick Start

````bash
# 1. Instalar dependencias (una sola vez)

npm install

# 2. Iniciar el backend en una terminal

npm run dev:server

# 3. En otra terminal, ejecutar los tests E2E

npm run test:e2e:unified

```text
Eso es. Los tests deberían pasar si el backend está corriendo en `localhost:3001`.

---

## Setup Inicial

### Requisitos Previos

- **Node.js**: v18+ recomendado
- **npm** o **yarn**: para gestionar dependencias
- **PostgreSQL**: La BD de desarrollo (supabase local o remota)
- **Backend Express**: Debe estar corriendo en `[http://localhost:3001`](http://localhost:3001`)

### Instalación

```bash
# Clonar repo y instalar

git clone <repo>
cd ByeBut\ Remix
npm install

# Instalar Playwright para tests de UI (si usas playwright además de vitest)

npm run test:e2e:install

```text
### Variables de Entorno

Asegurate de que `.env` o `.env.local` contiene:

```env
DATABASE_URL=postgresql://postgres:password@localhost:5432/byebut_test
SUPABASE_URL=[http://localhost:54321](http://localhost:54321)
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
JWT_SECRET=test-secret-key
DEVICE_JWT_SECRET=device-test-secret

```text
Para tests, se carga `.env.test` si existe:

```bash
cp .env .env.test
# Editar .env.test con valores de test

```text
---

## Ejecutar Tests

### Tests E2E Unificados (Recomendado)

```bash
# Ejecutar todos los tests E2E

npm run test:e2e:unified

# Con salida verbose

npm run test:e2e:unified -- --reporter=verbose

# En modo watch (re-ejecuta al cambiar archivos)

npm run test:e2e:unified:watch

```text
### Tests Específicos por Suite

```bash
# Solo tests del Device Agent

npm run test:e2e:device-agent

# Solo tests del Backend

npm run test:e2e:backend

# Solo tests de Seguridad

npm run test:e2e:security

```text
### Ejecutar Test Específico

```bash
# Por nombre de suite

npm run test:e2e:unified -- --grep "Device Registration"

# Por archivo

npm run test:e2e:unified -- tests/e2e/device-agent.test.ts

```text
### Coverage

```bash
# Generar reporte de cobertura

npm run test:coverage

```text
---

## Estructura de Tests

### Archivos Disponibles

```tests/
└── e2e/
    ├── harness.ts              # Orquestador E2E (setup/teardown, HTTP client)
    ├── device-agent.test.ts    # Tests del Device Agent (registro, heartbeat)
    ├── backend.test.ts         # Tests del Backend Express
    ├── security.test.ts        # Tests de seguridad (JWT, nonce, RLS)
    ├── landing.test.ts         # Tests del Landing Next.js (opcional)
    └── vitest.config.ts        # Config de vitest para E2E

```text
### Anatomía de un Test

```typescript
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import E2EHarness from './harness';

describe('E2E: My Feature', () => {
  let harness: E2EHarness;

  beforeAll(async () => {
    // Setup: inicializa harness y limpia BD
    harness = new E2EHarness(3001);
    await harness.setup();
  });

  afterAll(async () => {
    // Teardown: elimina recursos creados
    await harness.teardown();
  });

  it('should do something', async () => {
    // Arrange
    const device = await harness.registerDevice('Test', 'windows', 'CODE123');

    // Act
    const result = await harness.sendHeartbeat(
      device.device_id,
      device.device_token,
      new Date().toISOString(),
      'a'.repeat(64),
      'signature'
    );

    // Assert
    expect(result.status).toBe(200);
  });
});

```text
### El Harness E2E

El harness (`harness.ts`) proporciona:

```typescript
// Device Agent APIs
harness.registerDevice(name, platform, code) // POST /register
harness.sendHeartbeat(deviceId, token, ...) // POST /heartbeat
harness.getPendingCommands(deviceId, token) // GET /commands
harness.ackCommand(deviceId, cmdId, ...) // POST /commands/:id/ack

// Parent/Admin APIs
harness.listDevices(parentToken) // GET /list
harness.getDevice(deviceId, parentToken) // GET /:id
harness.pauseDevice(deviceId, parentToken) // POST /:id/pause
harness.resumeDevice(deviceId, parentToken) // POST /:id/resume
harness.deleteDevice(deviceId, parentToken) // DELETE /:id

// Enforcement
harness.getEnforcementRules(deviceId, token) // GET /enforcement/rules

// Lifecycle
harness.setup() // Inicializa backend, limpia DB
harness.teardown() // Limpia recursos

```text
---

## Escribir Nuevos Tests

### Ejemplo: Test de Flujo Completo

```typescript
describe('E2E: Complete Device Workflow', () => {
  let harness: E2EHarness;

  beforeAll(async () => {
    harness = new E2EHarness(3001);
    await harness.setup();
  });

  afterAll(async () => {
    await harness.teardown();
  });

  it('should complete full device lifecycle', async () => {
    // 1. Registro
    const regResult = await harness.registerDevice('My Device', 'windows', 'PAIRING123');
    expect(regResult.status).toBe(201);

    const { device_id, device_token } = regResult;

    // 2. Heartbeat
    const hbResult = await harness.sendHeartbeat(
      device_id,
      device_token,
      new Date().toISOString(),
      crypto.randomBytes(32).toString('hex'), // 64-char nonce
      signature // Ed25519 signature
    );
    expect(hbResult.status).toBe(200);

    // 3. Obtener reglas de enforcement
    const rulesResult = await harness.getEnforcementRules(device_id, device_token);
    expect(rulesResult.status).toBe(200);
    expect(rulesResult.rules).toBeDefined();

    // 4. Pausar (como padre)
    const parentToken = createMockParentToken();
    const pauseResult = await harness.pauseDevice(device_id, parentToken);
    expect(pauseResult.status).toBe(200);

    // 5. Reanudar
    const resumeResult = await harness.resumeDevice(device_id, parentToken);
    expect(resumeResult.status).toBe(200);

    // 6. Eliminar
    const deleteResult = await harness.deleteDevice(device_id, parentToken);
    expect(deleteResult.status).toBe(200);
  });
});

```text
### Mejores Prácticas

✅ **DO:**

- Usar `beforeAll` para setup y `afterAll` para cleanup
- Hacer assertions específicas (no solo `toBeDefined()`)
- Probar casos exitosos Y de error
- Usar nombres descriptivos para los tests
- Simular datos realistas (nonces válidos, timestamps ISO 8601)

❌ **DON'T:**

- Dejar datos basura en la BD (siempre cleanup)
- Tests que dependen el uno del otro (cada uno debe ser independiente)
- Hardcodear values (usar factories/fixtures)
- Ignorar errores de validación (testar que se rechazen)

---

## Debugging

### Modo Watch

```bash
npm run test:e2e:unified:watch

```text
Los tests se re-ejecutan al guardar cambios. Ideal para TDD.

### Debug Detallado

```bash
# Verbose output

npm run test:e2e:unified -- --reporter=verbose

# Con timestamps

npm run test:e2e:unified -- --reporter=verbose 2>&1 | tee test.log

```text
### Inspeccionar Respuestas

En tus tests, usa `console.log()`:

```typescript
it('should register device', async () => {
  const result = await harness.registerDevice('Test', 'windows', 'CODE');
  console.log('Registration response:', JSON.stringify(result, null, 2));
  expect(result.status).toBe(201);
});

```text
### Conectar Debugger

```bash
# Ejecutar con Node debugger

node --inspect-brk ./node_modules/vitest/vitest.mjs tests/e2e/backend.test.ts

# En Chrome: chrome://inspect

```text
---

## CI/CD Integration

### GitHub Actions

Crear `.github/workflows/e2e-tests.yml`:

```yaml
name: E2E Tests

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

jobs:
  e2e:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:15
        env:
          POSTGRES_PASSWORD: postgres
          POSTGRES_DB: byebut_test
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
        ports:

          - 5432:5432

    steps:

      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
          cache: 'npm'

      - run: npm ci
      - run: npm run migrate:db
      - run: npm run dev:server &
      - run: sleep 5 # Esperar que backend inicie
      - run: npm run test:e2e:unified
      - run: npm run test:e2e # Playwright tests

```text
### Pre-commit Hook

Crear `.git/hooks/pre-commit`:

```bash
#!/bin/bash
npm run test:e2e:security
if [ $? -ne 0 ]; then
  echo "❌ Security tests failed. Commit aborted."
  exit 1
fi

```text
---

## Troubleshooting

### Backend Connection Refused

```Error: Backend not available. Please run: npm run dev:server

```text
**Solución**: Asegurate de que el backend está corriendo en otra terminal.

```bash
# Terminal 1

npm run dev:server

# Terminal 2

npm run test:e2e:unified

```text
### Timeout en Tests

```Error: Timeout of 30000ms exceeded

```text
**Solución**: Aumentar timeout en `vitest.config.ts`:

```typescript
test: {
  testTimeout: 60000; // 60 segundos
}

```text
### JWT Token Inválido

```Error: Unauthorized - Invalid JWT

```text
**Solución**: Verificar que `JWT_SECRET` en `.env` es el mismo en harness y backend.

### Nonce Replay Detection

```Error: Nonce already used (replay protection)

```text
**Solución**: Generar nonces únicos usando `crypto.randomBytes(32).toString('hex')`.

### Database Locked

```Error: database is locked

```text
**Solución**: Asegurate que no hay otra instancia de tests corriendo. Mata procesos SQLite:

```bash
pkill -f sqlite
npm run test:e2e:unified

```text
---

## Referencias

- [Vitest Docs]([https://vitest.dev/](https://vitest.dev/))
- [Axios Docs]([https://axios-http.com/](https://axios-http.com/))
- [ByeBut Backend API](./API_DEVICES.md)
- [Security Validation](./TESTING_E2E.md#security-tests)

---

**Last Updated**: 2026-08-29
**Maintained by**: ByeBut Dev Team
````
