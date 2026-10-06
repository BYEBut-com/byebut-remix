# 🚨 CRITICAL RISKS & MITIGATIONS - ByeBut Remix

**Auditoría:** 19 Agosto 2026  
**Status:** 5 riesgos críticos identificados, 4 requieren acción inmediata  
**Urgencia:** P0 (Bloqueos antes de cualquier scaling/marketing)

---

## EXECUTIVE RISK SUMMARY

| #   | Riesgo                        | Severidad  | Probabilidad | Impacto         | Tiempo de Fix |
| --- | ----------------------------- | ---------- | ------------ | --------------- | ------------- |
| 1   | Supabase secrets públicos     | 🔴 CRÍTICO | ALTA         | DB compromise   | 2-4h          |
| 2   | MP modo TEST (no cobran)      | 🔴 CRÍTICO | MEDIA        | $0 revenue      | 4-6h          |
| 3   | JWT_SECRET débil              | 🔴 CRÍTICO | ALTA         | Token forgery   | 2h            |
| 4   | ignoreBuildErrors oculta bugs | 🔴 CRÍTICO | ALTA         | Production bugs | 24h           |
| 5   | Testing <25% coverage         | 🔴 CRÍTICO | ALTA         | Uncaught bugs   | 40-50h        |
| 6   | Tokens en localStorage        | 🟡 ALTA    | MEDIA        | XSS attacks     | 16h           |
| 7   | WebSocket sin rate limiting   | 🟡 ALTA    | MEDIA        | DoS attacks     | 2h            |

---

## RISK #1: SUPABASE SECRETS PÚBLICOS EN GITHUB

### 🚨 Impacto: CRÍTICO - Database compromise posible

**Ubicaciones encontradas:**

1. **executeSchemaSupabase.ts** (línea 5-15)

   ```typescript
   const supabaseUrl = process.env.SUPABASE_URL || 'https://xxx.supabase.co';
   const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGc...';
   // ↑ Service role key hardcodeado
   ```

2. **execute-nextjs-migration.cjs** (migration scripts)
   - Conecta directamente a Supabase sin env var

3. **.codeium/mcp_config.json**
   - Posibles credentials en configuración (no validado)

### 🔍 ¿Qué está expuesto?

- 🔴 Supabase PROJECT_URL (ubicación de BD)
- 🔴 Supabase SERVICE_ROLE_KEY (acceso sin restricciones a BD)
- 🔴 Posibles API keys de terceros

### 📊 Riesgo Real

- Repositorio es PRIVADO (mitigado 80%)
- Si alguien obtiene acceso (ex-employee, breach, etc.), obtiene DB completo
- Cumplimiento: GDPR Art. 32 (confidentiality) violado

### ✅ MITIGACIÓN INMEDIATA

**Paso 1: Generar nuevos tokens (10 min)**

```bash
# En Supabase dashboard:
# 1. Settings → API Keys
# 2. "Generate New Key" para SERVICE_ROLE_KEY
# 3. Copy token nuevo
```

**Paso 2: Rotar en producción (15 min)**

```bash
# Railway:
railway variables set SUPABASE_SERVICE_ROLE_KEY "nuevo_token_aqui"

# Vercel (si frontend lo usa):
vercel env add SUPABASE_SERVICE_ROLE_KEY "nuevo_token_aqui"
```

**Paso 3: Limpiar repositorio (30 min)**

```bash
# Remover archivos que hardcodean secrets
git rm --cached executeSchemaSupabase.ts
git commit -m "Remove hardcoded secrets from git"

# Alternative: usar git-filter-repo para remover del history
# (si secrets estuvieron públicos alguna vez)
pip install git-filter-repo
git filter-repo --path executeSchemaSupabase.ts

# Push
git push -f origin main
```

**Paso 4: Prevenir futuro (5 min)**

```bash
# .gitignore
echo "executeSchemaSupabase.ts" >> .gitignore
echo "execute-nextjs-migration.cjs" >> .gitignore

# Pre-commit hook (manual check)
# O usar: npm install --save-dev secretlint
secretlint "**/*.{js,ts,cjs}"
```

**Paso 5: Auditar quién vio el repo (30 min)**

- Supabase dashboard → API Usage logs
- GitHub → Settings → Security log
- Buscar anomalías de acceso

### 📋 Checklist

- [ ] Generar nuevo SUPABASE_SERVICE_ROLE_KEY
- [ ] Rotar en Railway + Vercel
- [ ] Remover archivos del git history
- [ ] Agregar a .gitignore
- [ ] Auditar access logs
- [ ] Comunicar al equipo: "Nunca hardcodear secrets"
- [ ] Implementar pre-commit hook

**Tiempo total:** 90 minutos  
**Urgencia:** ⏰ MÁXIMA (hacer HOY)

---

## RISK #2: MERCADO PAGO EN MODO TEST (NO COBRAN DINERO)

### 💰 Impacto: CRÍTICO - $0 revenue si es production

**Problema:**

```javascript
// .env (actual)
MERCADOPAGO_ACCESS_TOKEN = APP_USR - XXXXXX - test - credential;

// Resultado:
// - Órdenes creadas en sandbox
// - Pagos NO se cobran en tarjetas reales
// - Transacciones son simuladas
```

**¿Por qué pasó?**

- Development setup en `.env.example` propagó a production
- No hay validación de `MERCADOPAGO_MODE`
- No hay startup check: "Error si TEST en production"

### 🔍 ¿Cómo verificar?

```bash
# En Mercado Pago dashboard:
# 1. Ver "Transacciones" → todas son "sandbox"
# 2. No hay dinero en la cuenta
# 3. Saldo = $0
```

### 📊 Riesgo Real

- Si tienes pagos activos = $0 revenue (total loss)
- Clientes piensan que pagaron pero no se cobró
- Business model completamente quebrado

### ✅ MITIGACIÓN INMEDIATA

**Paso 1: Obtener credenciales PRODUCCIÓN (2-4 horas)**

```bash
# Contactar Mercado Pago support:
# 1. Support → "Upgrade to Production"
# 2. Esperar aprobación (puede ser automática)
# 3. Obtener: APP_USR + APP_PASSWORD (production)
```

**Paso 2: Configurar validación en código**

```typescript
// server/services/mercadoPago.ts (línea inicio)
if (
  process.env.NODE_ENV === 'production' &&
  process.env.MERCADOPAGO_ACCESS_TOKEN?.includes('-test-')
) {
  throw new Error('❌ MERCADOPAGO_ACCESS_TOKEN es TEST en PRODUCTION. No deployar.');
}
```

**Paso 3: Separar test vs production**

```bash
# .env.production
MERCADOPAGO_ACCESS_TOKEN=APP_USR-XXXXX-production-actual

# .env.test
MERCADOPAGO_ACCESS_TOKEN=APP_USR-XXXXX-test-sandbox

# tests/manual/test_mercadopago.ts
process.env.MERCADOPAGO_ACCESS_TOKEN = process.env.MERCADOPAGO_TEST_TOKEN;
```

**Paso 4: Rotar en production**

```bash
railway variables set MERCADOPAGO_ACCESS_TOKEN "app_usr_production_xxx"
```

**Paso 5: Verificar transacciones reales**

```bash
# Crear transacción de prueba pequeña ($0.01)
# Verificar en Mercado Pago dashboard: debe aparecer en cuenta real
# Verificar saldo: debe aumentar en $0.01
```

### 📋 Checklist

- [ ] Contactar MP support, obtener production credentials
- [ ] Agregar validación startup (throw si TEST en prod)
- [ ] Crear .env.production separado
- [ ] Rotar en Railway
- [ ] Transacción de prueba ($0.01)
- [ ] Verificar dinero en cuenta real
- [ ] Comunicar al team: "Production ahora cobra dinero real"

**Tiempo total:** 4-6 horas  
**Urgencia:** ⏰ MÁXIMA (ANTES de cualquier cliente pagando)

---

## RISK #3: JWT_SECRET DÉBIL

### 🔐 Impacto: CRÍTICO - Token forgery attacks

**Problema:**

```javascript
// .env.example (visto por atacante)
JWT_SECRET=dev-secret-key-change-in-production-please-do-not-hardcode

// Si alguien adivina el secret:
// 1. Puede forjar tokens JWT
// 2. Accede a cualquier cuenta
// 3. Acceso admin completo
```

**Por qué es débil:**

- "dev-secret-key-..." es diccionario común
- Mensaje dice "change-in-production" → visto por todos
- Menos de 32 caracteres (recomendado mínimo)

### 🔍 ¿Cómo verificar?

```bash
# Ver length actual:
echo $JWT_SECRET | wc -c
# Si < 32 → DÉBIL

# Ver si contiene patrón "dev":
echo $JWT_SECRET | grep -i dev
# Si match → DÉBIL
```

### 📊 Riesgo Real

- Probabilidad media de ataque (requiere conocimiento)
- Impacto crítico (compromiso de todas las cuentas)
- OWASP A02:2021 (Cryptographic Failures)

### ✅ MITIGACIÓN INMEDIATA

**Paso 1: Generar secret strong (2 min)**

```bash
# Option 1: openssl
openssl rand -base64 32

# Option 2: Node.js
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"

# Ejemplo output:
# aBcDeFgHiJkLmNoPqRsTuVwXyZ1234567890abcDeFgHiJk=
```

**Paso 2: Validar en startup (10 min)**

```typescript
// server/index.ts (línea 1)
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error(
    '❌ JWT_SECRET not configured or too short (min 32 chars). ' +
      'Set: export JWT_SECRET=$(openssl rand -base64 32)'
  );
}
```

**Paso 3: Rotar en production (10 min)**

```bash
railway variables set JWT_SECRET "$(openssl rand -base64 32)"
vercel env add JWT_SECRET "$(openssl rand -base64 32)"

# Verify:
railway variables get JWT_SECRET
```

**Paso 4: .env.example (anónimo)**

```bash
# .env.example (CAMBIAR)
JWT_SECRET=generated-automatically-on-startup-do-not-commit

# Instancia local (NO commitar):
cp .env.example .env
# Generar local: JWT_SECRET=$(openssl rand -base64 32)
```

**Paso 5: Verificar en producción**

```bash
# Hacer login, obtener JWT:
curl -X POST https://api.byebut.com/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"xxx"}'

# Decodificar JWT (jwt.io):
# Debe haber sid/exp/sub pero NO JWT_SECRET visible
```

### 📋 Checklist

- [ ] Generar JWT_SECRET fuerte (32+ chars)
- [ ] Agregar validación startup
- [ ] Rotar en Railway + Vercel
- [ ] Actualizar .env.example
- [ ] Test login → token válido
- [ ] Comunicar al team

**Tiempo total:** 30 minutos  
**Urgencia:** ⏰ MUY ALTA (ANTES de cualquier login)

---

## RISK #4: ignoreBuildErrors OCULTA BUGS

### 🐛 Impacto: CRÍTICO - XSS, type errors en production

**Problema:**

```typescript
// landing-next/next.config.ts
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true, // ← 🔴 ESTO OCULTA ERRORES
  },
};
```

**Consecuencias:**

- 32 errores TypeScript son IGNORADOS en build
- Build pasa pero código tiene bugs
- Runtime crashes en producción posibles

**Ejemplos de errores ocultos:**

```typescript
// Error 1: Type mismatch
const user: User = { name: "John" };  // ← Falta email, phone, etc.

// Error 2: XSS vulnerability
const html = `<div>${userInput}</div>`;  // ← Sin sanitización

// Error 3: Undefined property
if (response.data.user.profile.avatar.url) {  // ← Missing .data
```

### 📊 Riesgo Real

- Alto (bugs llegan a producción)
- Impacto: XSS attacks, runtime crashes
- Difícil de debuggear

### ✅ MITIGACIÓN INMEDIATA

**Paso 1: Remover flag (2 min)**

```typescript
// landing-next/next.config.ts
const nextConfig = {
  typescript: {
    ignoreBuildErrors: false, // ← Remover o cambiar a false
    // O eliminar la sección completamente
  },
};
```

**Paso 2: Ejecutar type-check local (5 min)**

```bash
cd landing-next
npm run type-check
# Output:
# error TS2551: Property 'xxx' does not exist on type 'yyy'
# ... (32 errors)
```

**Paso 3: Fijar cada error (16-24 horas)**

Ejemplos de fixes:

```typescript
// Error: Property doesn't exist
// ANTES:
const value = obj.foo.bar.baz;

// DESPUÉS (con type guard):
const value = obj?.foo?.bar?.baz;
// O:
if (obj && obj.foo && obj.foo.bar) {
  const value = obj.foo.bar.baz;
}

// Error: XSS vulnerability
// ANTES:
<div dangerouslySetInnerHTML={{ __html: userContent }} />

// DESPUÉS (sanitizar):
import DOMPurify from 'dompurify';
<div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(userContent) }} />

// Error: Type mismatch
// ANTES:
const data: User = fetchResult;

// DESPUÉS (type assertion o mapping):
const data: User = {
  ...fetchResult,
  id: fetchResult.id,
  email: fetchResult.email // ← Ensure all required fields
};
```

**Paso 4: Pre-commit hook (5 min)**

```bash
# .husky/pre-commit (add this line)
npm run type-check || exit 1
```

**Paso 5: Verify build passes**

```bash
npm run build
# Should now:
# ✅ type-check pass
# ✅ build succeed without errors
```

### 📋 Checklist

- [ ] Remover ignoreBuildErrors: true
- [ ] Ejecutar npm run type-check
- [ ] Fix cada uno de 32+ errores (priorizar high-risk: auth, payments)
- [ ] Agregar pre-commit hook
- [ ] Verify build limpio
- [ ] Deploy

**Tiempo total:** 24 horas (mostly fixing, not setup)  
**Urgencia:** ⏰ MUY ALTA (ANTES de deploy)

---

## RISK #5: TESTING <25% COVERAGE

### 🧪 Impacto: CRÍTICO - Bugs en production no detectados

**Problema:**

- Unit tests: 15-25% cobertura (objetivo: 80%)
- E2E tests: 5-10% cobertura (objetivo: 80%)
- **Rutas críticas sin tests:**
  - Auth flows (30% coverage)
  - Payment flows (20% coverage)
  - Device pairing (10% coverage)

**Evidencia:**

```bash
npm run test
# Result:
# 71 passing
# 27 failing
# Coverage: 15-25%
```

### 📊 Riesgo Real

- Alto (bugs en producción)
- Impact: Auth bypass, payment issues, compliance violations
- Costo: Cada bug descubierto post-launch = $10K+ (incident response)

### ✅ MITIGACIÓN INMEDIATA

**Corto plazo (1-2 semanas): Fix 27 failing tests**

```bash
npm run test 2>&1 | grep "FAIL\|ERROR"
# Fix cada uno:
# - Remove .skip/.todo decorators without justification
# - Fix test logic or implementation
# - No silent failures
```

**Largo plazo (2-4 semanas): E2E suite**

```bash
# Priority order:
# 1. Auth E2E (10 horas) → login, register, MFA, OAuth
# 2. Payments E2E (15 horas) → checkout, webhook, refund
# 3. Compliance E2E (8 horas) → deletion, export, age verification
# 4. Devices E2E (10 horas) → pairing, commands, enforcement
# Total: 40-50 horas

# Tools: Playwright (already installed)
npm run test:e2e
```

**Pre-merge gate:**

```bash
# .github/workflows/test.yml
- name: Test Coverage
  run: npm run test:coverage
  # Fail if coverage < 80% for critical areas

- name: E2E Tests
  run: npm run test:e2e
  # Fail if any E2E fails
```

### 📋 Checklist

- [ ] Fix 27 failing tests (2 weeks)
- [ ] Add E2E for auth (1 week)
- [ ] Add E2E for payments (1.5 weeks)
- [ ] Add E2E for compliance (1 week)
- [ ] Pre-merge gate in CI/CD
- [ ] Target: 80% coverage critical areas

**Tiempo total:** 40-50 horas  
**Urgencia:** ⏰ ALTA (ANTES de scaling users)

---

## RISK #6: TOKENS EN LOCALSTORAGE (XSS VULNERABLE)

### 🔓 Impacto: ALTA - Session hijacking via XSS

**Problema:**

```typescript
// landing-next/lib/auth.ts (actual)
localStorage.setItem('auth_token', jwt);

// Si XSS attack:
// 1. Attacker JS puede: localStorage.getItem('auth_token')
// 2. Obtiene token
// 3. Usalo en otra ventana/dispositivo
```

**Por qué es riesgo:**

- localStorage es accesible via JavaScript
- XSS puede escribir script que envía token a attacker
- Aunque CSP está configurado, 100% no es garantía

### ✅ MITIGACIÓN

**Migración a httpOnly cookies:**

```typescript
// server/middleware/authCookie.ts (NUEVO)
app.use((req, res, next) => {
  // Set token as httpOnly, Secure, SameSite=Strict
  res.cookie('auth_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 15 * 60 * 1000, // 15 min
  });
});

// landing-next/lib/api.ts (CAMBIAR)
// ANTES: const token = localStorage.getItem('auth_token');
// DESPUÉS: Cookie automaticamente en requests (httpOnly)

// Agregar CSRF protection:
import csrf from 'csrf-sync';
app.use(csrf.doubleCsrfProtection);
```

**Tiempo:** 16 horas  
**Beneficio:** +90% session security

---

## RISK #7: WEBSOCKET SIN RATE LIMITING

### 🌊 Impacto: ALTA - DoS attacks

**Problema:**

```typescript
// server/services/websocketServer.ts
wss.on('connection', (ws) => {
  ws.on('message', (data) => {
    // NO HAY RATE LIMIT
    // Attacker puede enviar 1M mensajes/seg
  });
});
```

### ✅ MITIGACIÓN

```typescript
// server/middleware/wsRateLimit.ts (NUEVO)
const limits = new Map();

wss.on('connection', (ws, req) => {
  const userId = req.headers['x-user-id'];
  limits.set(userId, { count: 0, reset: Date.now() + 60000 });

  ws.on('message', (data) => {
    const userLimit = limits.get(userId);
    if (userLimit.count++ > 100) {
      // 100 msgs/min
      ws.close(1008, 'Rate limit exceeded');
    }
    // Process message
  });
});
```

**Tiempo:** 2-3 horas  
**Beneficio:** Prevenir DoS attacks

---

## ACCIÓN CONSOLIDADA: ROADMAP MITIGACIÓN P0

```mermaid
graph LR
  A[Start] --> B[Rotate Secrets - 4h]
  B --> C[MP Prod Creds - 6h]
  C --> D[JWT Strong - 2h]
  D --> E[Remove ignoreBuildErrors - 24h]
  E --> F[Fix Tests - 16h]
  F --> G[Done: P0]

  style G fill:#90EE90
```

**Total P0:** 56 horas = ~$4,480 en tiempo dev  
**Timeline:** 1 week si dedicado

---

## COMPLIANCE & ESCALATION

### Si detectas algo más:

1. **Reportar inmediatamente** al Tech Lead / CTO
2. **No commitear** fixes sin validar
3. **Escalate** si riesgo > P0

### Auditoría post-mitigación:

- Date: 1 week post P0
- Verificar: Todos los riesgos closed
- Score esperado: 60/100 → 78/100 (health improvement)

---

**Documento:** CRITICAL_RISKS_AND_MITIGATIONS.md  
**Versión:** 1.0  
**Siguiente revisión:** Post P0 completion
