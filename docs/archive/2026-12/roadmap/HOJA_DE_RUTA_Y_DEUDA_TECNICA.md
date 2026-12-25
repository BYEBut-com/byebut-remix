> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# HOJA DE RUTA Y DEUDA TÉCNICA - BYEBUT REMIX

**Versión**: 3.0 (Estado Real Verificado - Septiembre 2026)
**Fecha**: 19 Septiembre 2026
**Estado General**: Backend Express funcional, Auth implementado, Database PostgreSQL conectada, Rust Sidecar integrado

---

## 📊 ESTADO POST-FASE 1

### ✅ Base de Datos & RLS (100% Fase 1 Completo)

- **Estructura Supabase CLI**: Migraciones unificadas en `supabase/migrations/`.
- **0 RLS Permisivas**: Las 17 políticas `USING (true)` del simulador fueron reemplazadas por aislamiento estricto `auth.uid() = user_id`.
- **UUID Estandarizado**: Migración a `gen_random_uuid()` nativo.
- **Índices de Rendimiento**: Agregados a `audit_log`, `relay_sessions`, `devices` y `subscriptions`.
- **Data Retention Policy**: Documentada en `docs/DATA_RETENTION_POLICY.md`.

### ✅ Seguridad y Hardening (100% Fase 1 Completo)

- **0 Secretos Hardcodeados**: Fail-fast en Rust sidecar si falta `JWT_SECRET`.
- **Rate Limiting Activo**: `5 intentos / 15 min per IP` en `/api/auth/*` y `100 req/min` general.
- **Headers HTTP Seguros**: Helmet activo con CSP y HSTS. CORS restrictivo con whitelist.
- **Audit Logging Centralizado**: Servicio registrando `login`, `register`, `logout` y `refresh`.

### ✅ Testing & CI/CD (100% Fase 1 Completo)

- **Vitest Suite**: 29/29 tests unitarios e integración pasando.
- **Aislamiento RLS**: 5 escenarios de seguridad probados en test automáticos.
- **Smoke Tests Sidecar**: Script `smoke_test.sh` listo.
- **GitHub Actions**: Pipeline `.github/workflows/ci.yml` configurado.
- **Limpieza**: Basura `.bak` y scripts obsoletos eliminados; subcomponentes extraídos de `ProductSimulator.tsx`.
- Especificación de schema en documentos
- SQLx conectado a PostgreSQL
- Supabase directo (sin ORM Drizzle)

**Estado Real (Septiembre 2026)**:

- ✅ PostgreSQL configurado: DATABASE_URL en Rust Sidecar (main.rs)
- ✅ Schema DDL ejecutado: 50+ migraciones aplicadas en Supabase
- ✅ Migraciones: Estructura unificada en `supabase/migrations/`
- ✅ Connection string configurada: DATABASE_URL funcional
- ✅ Auth System: JWT implementado en backend Express (authRoutes)
- ✅ ORM: Supabase directo sin ORM (como diseñado)
- ⚠️ Seed data: Requiere implementación para desarrollo

**Tablas Requeridas para MVP**:

```sql
- users (email, password_hash)
- organizations (name, settings)
- devices (user_id, device_hash, last_seen)
- subscriptions (user_id, plan, status)
- relay_sessions (from_device, to_device, timestamp) [TTL 7 días]
```

**Prioridad**: � RESUELTO - PostgreSQL conectado y funcional

---

### ✅ Rust Sidecar (70% Completo - Septiembre 2026)

**Lo que FUNCIONA**:

- ✅ Compilable (`cargo build`)
- ✅ HTTP server (Actix-web, puerto 8080)
- ✅ WebSocket server funcional
- ✅ Health check endpoint
- ✅ curfew_engine COMPLETO (timezone-aware, anti-tampering, tests, benchmarks)
- ✅ Endpoints CRUD para curfew, habits, xp, co2, policy
- ✅ Sistema de logging (tracing)
- ✅ SQLx conectado a PostgreSQL (PgPool.connect en main.rs)
- ✅ Auth Engine (JWT) implementado en Rust
- ✅ Tenant Router para 8 subdominios multi-tenant

**Lo que está A MEDIAS**:

- ⚠️ system_bridge (placeholder: "Conexión real con TODOS los módulos")
- ⚠️ prediction_engine (placeholder: "TODO: Implementar ejecución real")
- ⚠️ market_research_engine (placeholder: "TODO: Implementar investigación real")
- ⚠️ imperial_intelligence_engine (placeholder: "TODO: Implementar escaneo real")
- ⚠️ lexicon_updater (placeholder: "Por ahora, es un placeholder")
- ⚠️ layer2_token_engine (placeholder: "return true as placeholder")
- ⚠️ habits.rs (TODO: "Get user_id from auth context")
- ⚠️ websocket handler (TODO: "Fetch actual config from database")

**Lo que FALTA**:

- ❌ Redis cache (declarado pero no usado)
- ❌ Integración real con frontend (frontend no lo consume completamente)
- ❌ Tests para módulos no-curfew
- ❌ Benchmarks de otros módulos
- ❌ Deploy automático

**Capacidades "Extraordinary"**:

- ✅ 39 módulos avanzados implementados (IA, code evolution, etc.)
- ⚠️ NO SON PRIORIDAD para MVP
- ⚠️ Agregan complejidad sin valor inmediato

**Prioridad**: 🟠 ALTA - Funciona standalone, falta integración completa con frontend

---

### ⚠️ Integraciones Externas (60% Real - Septiembre 2026)

**Mercado Pago**:

- UI: ✅ Completo y bonito
- Backend: ✅ SDK instalado (@mercadopago/sdk-js en package.json)
- Webhooks: ✅ Handler implementado (server/routes/mercadoPago.ts)
- Credenciales: ⚠️ Requiere configuración en .env

**SSO Providers**:

- UI: ✅ Configuration module completo
- Backend: ✅ OAuth implementado con Supabase Auth
- SAML: ❌ Deshabilitado por vulnerabilidades de seguridad en passport-saml
- OAuth: ✅ Implementado (Google, GitHub, GitLab en oauthRoutes)

**Notificaciones**:

- UI: ✅ Simuladores
- Backend: ❌ Twilio/SendGrid no configurados

**Carbon APIs**:

- UI: ✅ Tracking completo
- Backend: ⚠️ Parcialmente implementado (factores de emisión en DB, cálculos en Rust)
- APIs externas: ❌ No conectadas a APIs reales (Verra/Gold Standard)

**Prioridad**: 🟡 MEDIA - Completar Mercado Pago credenciales y configuración

---

## 🚨 DEUDA TÉCNICA PRIORIZADA (Actualizado Septiembre 2026)

### ✅ RESUELTOS (No son blockers)

#### 1. Backend Node.js ✅ COMPLETADO

**Estado**: Backend Express existe y funcional (server/index.ts, puerto 3002)
**Acción**: Mantener y mejorar según necesidades

#### 2. Base de Datos ✅ COMPLETADO

**Estado**: PostgreSQL configurado (DATABASE_URL en Rust, 50+ migraciones aplicadas)
**Acción**: Mantener y optimizar según crecimiento

#### 3. Auth System ✅ COMPLETADO

**Estado**: JWT implementado (authRoutes en server, jsonwebtoken en package.json)
**Acción**: Mantener y mejorar seguridad según necesidades

### 🔴 CRÍTICA (Blockers para producción)

#### 4. Módulos Rust Placeholders

**Impacto**: Módulos "extraordinary" sin implementación real
**Esfuerzo**: 1-2 días por módulo
**Acción**:

- Completar system_bridge (conexión real con TODOS los módulos)
- Completar prediction_engine (ejecución real de predicciones)
- Completar market_research_engine (investigación real con web scraping)
- Completar imperial_intelligence_engine (escaneo real de archivos)
- Completar lexicon_updater (actualización real de lexicons)
- Completar layer2_token_engine (verificación real de proofs)
- Completar habits.rs (auth context real)
- Completar websocket handler (config real desde DB)

#### 5. Frontend Desconectado de Rust Sidecar

**Impacto**: Frontend no consume completamente Rust Sidecar
**Esfuerzo**: 2-3 días
**Dependencias**: Rust Sidecar
**Acción**:

- Reemplazar mocks con API calls reales a Rust
- WebSocket connection real desde frontend
- Fallback a Node.js si Rust falla
- Loading states
- Error boundaries

---

### 🟠 ALTA (Necesarias para producción viable)

#### 6. Tests Inexistentes

**Impacto**: Refactoring peligroso
**Esfuerzo**: 3 días
**Acción**:

- Setup Vitest
- Tests críticos (auth, curfew, payments)
- Coverage >30%

#### 7. LocalFirst No Implementado

**Impacto**: Promesa central no cumplida
**Esfuerzo**: 5 días
**Acción**:

- SQLite/IndexedDB en frontend
- E2E encryption entre dispositivos
- Sync protocol implementado
- Relay ciego en Rust

#### 8. Deploy No Configurado

**Impacto**: No se puede mostrar a nadie
**Esfuerzo**: 2 días
**Acción**:

- Frontend → Vercel/Netlify
- Backend → Render/Railway
- Rust → Cloud Run/Fly.io
- DB → Supabase/Railway
- CI/CD → GitHub Actions

---

### 🟡 MEDIA (Post-MVP)

#### 9. Mercado Pago Credenciales

**Estado**: SDK instalado, webhooks implementados
**Esfuerzo**: 1 día
**Acción**:

- Configurar credenciales en .env
- Testear sandbox
- Verificar webhooks funcionando

#### 10. SSO Providers

**Estado**: OAuth implementado (Google, GitHub, GitLab)
**Esfuerzo**: 3-4 días por provider adicional
**Acción**:

- SAML 2.0 (Okta/Azure) si se requiere
- OAuth adicionales si se requiere

#### 11. Módulos Rust Avanzados

**Estado**: Algunos módulos básicos implementados, otros a medias
**Esfuerzo**: 1-2 días por módulo
**Acción**:

- co2_tracker con fórmulas reales mejoradas
- habit_tracker con fraud detection
- xp_calculator con anti-cheat

---

### 🟢 BAJA (Nice to Have)

#### 12. Carbon APIs Reales

**Esfuerzo**: 5+ días  
**Acción**: Verra/Gold Standard integration

#### 13. Mobile Apps

**Esfuerzo**: 10+ días  
**Acción**: React Native o Flutter

#### 14. Módulos "Extraordinary"

**Esfuerzo**: Variable  
**Acción**: Validar si son necesarios con usuarios reales

---

## 🎯 DECISIONES A TOMAR YA

### 1. Base de Datos

**Opciones**:

| Opción           | Pros                                   | Contras                 | Costo            | Recomendación     |
| ---------------- | -------------------------------------- | ----------------------- | ---------------- | ----------------- |
| **Supabase**     | Setup rápido, auth incluido, dashboard | Vendor lock-in          | Gratis → $25/mes | ✅ **MVP**        |
| **Railway**      | CI/CD integrado, Postgres + Redis      | Más manual              | $5/mes → $20/mes | ✅ **Producción** |
| **Docker local** | Control total, gratis                  | Solo dev, no producción | $0               | ✅ **Dev local**  |

**Decisión Recomendada**:

- **Dev**: Docker local
- **MVP/Demo**: Supabase
- **Producción**: Railway o AWS RDS

---

### 2. Autenticación

**Opciones**:

| Opción            | Pros                       | Contras                     | Costo         | Recomendación           |
| ----------------- | -------------------------- | --------------------------- | ------------- | ----------------------- |
| **JWT custom**    | Control total, simple      | Más trabajo, refresh tokens | $0            | ✅ **MVP**              |
| **Supabase Auth** | Built-in, OAuth incluido   | Vendor lock-in              | $0            | ✅ **Si usás Supabase** |
| **Auth0**         | Completo, enterprise-ready | Caro, overkill              | $0 → $240/mes | ❌ **Post-MVP**         |

**Decisión Recomendada**: JWT custom (con Supabase como DB)

---

### 3. Deploy

**Opciones**:

| Componente          | Opción 1                    | Opción 2               | Recomendación   |
| ------------------- | --------------------------- | ---------------------- | --------------- |
| **Frontend**        | Vercel (gratis, CDN global) | Netlify (similar)      | ✅ Vercel       |
| **Backend Node.js** | Render ($7/mes)             | Railway ($5/mes)       | ✅ Railway      |
| **Rust Sidecar**    | Fly.io ($0-$5/mes)          | Cloud Run ($0-$10/mes) | ✅ Fly.io       |
| **Database**        | Supabase (gratis)           | Railway ($5/mes)       | ✅ Supabase MVP |

**Total Costo MVP**: $0-$20/mes

---

### 4. Payments

**Opciones**:

| Opción           | Pros                         | Contras           | Recomendación     |
| ---------------- | ---------------------------- | ----------------- | ----------------- |
| **Mercado Pago** | Dominante LATAM, UI ya hecha | Fees ~4%          | ✅ **Principal**  |
| **Stripe**       | Global, mejor docs           | Menos usado LATAM | ✅ **Secundario** |

**Decisión**: Mercado Pago primero, Stripe después

---

### 5. Prioridad Rust Sidecar

**Pregunta**: ¿Es el sidecar Rust requirement para MVP o nice-to-have?

**Análisis**:

| Escenario        | Ventajas                         | Desventajas                              |
| ---------------- | -------------------------------- | ---------------------------------------- |
| **MVP sin Rust** | Deploy rápido, menos complejidad | No validás arquitectura diferenciada     |
| **MVP con Rust** | Validás propuesta de valor única | Más complejidad, más superficie de error |

**Recomendación**:

- ✅ **Incluir Rust desde MVP** para validar arquitectura
- ✅ **Pero solo curfew + co2** (módulos completos)
- ❌ **NO módulos "extraordinary"** (agregan complejidad sin valor MVP)

---

## 📅 PLAN DE 3 SPRINTS (6 SEMANAS)

### SPRINT 1: FUNDACIÓN (Semanas 1-2)

**Objetivo**: Backend + DB + Auth funcionando end-to-end

#### Semana 1: Backend + DB

**Días 1-2**: Setup Backend Node.js

- [ ] Crear carpeta `backend/`
- [ ] Setup Express + TypeScript
- [ ] Configurar CORS, dotenv, middleware básicos
- [ ] Health check endpoint funcionando
- [ ] Deploy a Railway (staging)

**Días 3-4**: Base de Datos

- [ ] Crear cuenta Supabase
- [ ] Schema DDL (users, organizations, devices, subscriptions)
- [ ] Drizzle ORM setup + primera migración
- [ ] Connection pool configurado
- [ ] Seed data de prueba

**Día 5**: Auth System

- [ ] POST `/api/v1/auth/register`
- [ ] POST `/api/v1/auth/login` (JWT generation)
- [ ] GET `/api/v1/auth/me` (verify JWT)
- [ ] Auth middleware
- [ ] Password hashing con bcrypt

**Entregable Semana 1**:

- ✅ Backend deployado
- ✅ PostgreSQL con 4 tablas
- ✅ Auth funcional
- ✅ Postman collection testeada

#### Semana 2: Integración Rust + Frontend

**Días 6-7**: Rust Sidecar Conectado

- [ ] DATABASE_URL configurada en Rust
- [ ] SQLx conectado a PostgreSQL
- [ ] Backend Node.js proxy a Rust:
  - `/api/v1/curfew/validate` → Rust HTTP
  - `/api/v1/co2/calculate` → Rust HTTP
- [ ] Fallback a Node.js si Rust falla
- [ ] Logging de performance

**Días 8-9**: Frontend Real

- [ ] Reemplazar mocks con API calls en:
  - ProductSimulator
  - EnterpriseSegmentDashboard
  - Auth forms
- [ ] Loading states (skeleton screens)
- [ ] Error boundaries
- [ ] Toast notifications (react-hot-toast)

**Día 10**: Testing & Polish

- [ ] Setup Vitest
- [ ] 3 tests críticos (auth, curfew, co2)
- [ ] Fix bugs encontrados
- [ ] Deploy staging completo

**Entregable Semana 2**:

- ✅ Usuario puede registrarse y loguearse
- ✅ Curfew validation usando Rust
- ✅ CO2 calculation usando Rust
- ✅ Data persiste en PostgreSQL
- ✅ Sistema funciona end-to-end

---

### SPRINT 2: LOCALFIRST + ENTERPRISE (Semanas 3-4)

**Objetivo**: LocalFirst implementado + Features enterprise básicas

#### Semana 3: LocalFirst Core

**Días 11-12**: Storage Local

- [ ] SQLite setup en móvil (React Native futuro)
- [ ] IndexedDB en web (Dexie.js)
- [ ] Schema local (replica de server)
- [ ] CRUD local funcional

**Días 13-14**: E2E Encryption

- [ ] Key generation (ECDH)
- [ ] Encryption module (AES-256-GCM)
- [ ] QR code pairing (padre-hijo)
- [ ] Sync protocol básico (WiFi local)

**Día 15**: Relay Ciego

- [ ] Implementar en `rust-sidecar/src/relay/`
- [ ] Forward encrypted blobs
- [ ] NO decryption capability
- [ ] Logging mínimo (metadata only)

**Entregable Semana 3**:

- ✅ Datos se guardan localmente
- ✅ Sync E2E cifrado funciona
- ✅ Relay ciego operativo
- ✅ **Promesa LocalFirst cumplida arquitectónicamente**

#### Semana 4: Enterprise Features

**Días 16-17**: Organizations

- [ ] CRUD `/api/v1/organizations`
- [ ] Sub-organizations (jerarquía)
- [ ] Roles y permisos básicos
- [ ] CorporateQuickStartWizard conectado

**Días 18-19**: Policies

- [ ] CRUD `/api/v1/policies`
- [ ] Policy validation en Rust
- [ ] InstitutionalPolicyGenerator funcional
- [ ] Export PDF de policies

**Día 20**: ESG Básico

- [ ] CO2 calculations agregadas por org
- [ ] EsgComplianceExporter conectado
- [ ] Export CSV/JSON

**Entregable Semana 4**:

- ✅ Empresa puede completar onboarding
- ✅ Crear políticas y exportarlas
- ✅ Ver métricas ESG agregadas

---

### SPRINT 3: PAYMENTS + DEPLOY PRODUCCIÓN (Semanas 5-6)

**Objetivo**: MVP deployable públicamente con billing funcional

#### Semana 5: Mercado Pago

**Días 21-22**: Integración SDK

- [ ] `@mercadopago/sdk-node` instalado
- [ ] POST `/api/v1/payments/create-subscription`
- [ ] Crear preapproval plan
- [ ] Redirect a checkout

**Días 23-24**: Webhooks

- [ ] POST `/api/v1/webhooks/mercadopago`
- [ ] HMAC signature validation
- [ ] Actualizar subscription status en DB
- [ ] Notificar al usuario (email)

**Día 25**: Billing Dashboard

- [ ] GET `/api/v1/subscriptions/me`
- [ ] Cancel subscription
- [ ] Invoice history
- [ ] UsageBasedBillingSimulator funcional

**Entregable Semana 5**:

- ✅ Usuario puede pagar con Mercado Pago (sandbox)
- ✅ Subscription se crea en DB
- ✅ Webhooks procesan cambios de estado

#### Semana 6: Deploy Producción + Marketing

**Días 26-27**: Infrastructure

- [ ] Frontend → Vercel (producción)
- [ ] Backend → Railway (producción)
- [ ] Rust → Fly.io (producción)
- [ ] DB → Supabase (plan pagado si necesario)
- [ ] CI/CD → GitHub Actions
- [ ] Monitoring → Sentry/LogRocket
- [ ] Environment variables configuradas
- [ ] Custom domain configurado

**Días 28-29**: Testing & Security

- [ ] Penetration testing básico
- [ ] SSL/TLS verificado
- [ ] Rate limiting activado
- [ ] CORS configurado correctamente
- [ ] Secrets rotados
- [ ] Backup DB configurado

**Día 30**: Launch Prep

- [ ] Landing page con tabla comparativa
- [ ] Política de Privacidad publicada
- [ ] T&C publicados
- [ ] FAQ de onboarding
- [ ] Video demo (2 min)
- [ ] Post en LinkedIn/Twitter
- [ ] Email a Plan Ceibal/ANII

**Entregable Semana 6**:

- ✅ **MVP en producción**
- ✅ **Accesible públicamente**
- ✅ **Primeros 10 usuarios beta**
- ✅ **Demo funcionando para inversores/ANII**

---

## 🔄 FLUJO DE TRABAJO PARALELO

### Principio: Rust + Frontend NO se bloquean

**Equipo Rust** (si hay):

```
Sprint 1: Conectar SQLx + Endpoints HTTP/REST
Sprint 2: Relay ciego + E2E encryption helpers
Sprint 3: Benchmarks + Optimización
```

**Equipo Frontend** (si hay):

```
Sprint 1: Consumir APIs + Auth UI
Sprint 2: LocalFirst storage + Sync UI
Sprint 3: Billing UI + Onboarding polish
```

**Equipo Backend/Full-stack**:

```
Sprint 1: Express + DB + Auth
Sprint 2: Proxy Rust + Organizations API
Sprint 3: Payments + Deploy
```

**Si solo hay 1 persona** (probable):

- Hacer Sprint 1 completo antes de tocar Sprint 2
- NO saltar entre sprints
- NO agregar features no planificadas
- Usar Checklist estricto

---

## 📊 MÉTRICAS DE ÉXITO

### Technical

- [ ] Backend en producción 24/7 (uptime >99%)
- [ ] PostgreSQL con >5 tablas pobladas
- [ ] Rust procesando >100 requests/día
- [ ] Frontend sin mocks (100% API calls)
- [ ] Tests coverage >30%
- [ ] Deploy time <10 minutos

### Functional

- [ ] Usuario puede registrarse y loguearse
- [ ] Familia puede configurar curfew
- [ ] Empresa puede completar onboarding
- [ ] Dashboard muestra data real
- [ ] Checkout Mercado Pago funciona
- [ ] LocalFirst validado (datos en dispositivo)

### Business

- [ ] 10 usuarios beta registrados
- [ ] 1 organización pilot (escuela/empresa)
- [ ] 1 conversación con Plan Ceibal
- [ ] 1 aplicación a ANII enviada
- [ ] 1 post viral en LinkedIn (>1000 views)

---

## 🚨 ANTI-PATTERNS A EVITAR

### 1. Feature Creep

❌ **NO agregar**: "Sería genial si también..."  
✅ **SÍ hacer**: Solo lo del sprint actual

### 2. Over-Engineering

❌ **NO hacer**: Microservicios, Kubernetes, GraphQL  
✅ **SÍ hacer**: Monolito modular, REST simple

### 3. Perfeccionismo

❌ **NO hacer**: Refactor de código ya funcional  
✅ **SÍ hacer**: Ship fast, iterate

### 4. Rabbit Holes

❌ **NO hacer**: "Voy a probar esta librería nueva"  
✅ **SÍ hacer**: Usar lo conocido, lo estable

### 5. Context Switching

❌ **NO hacer**: Saltar entre frontend/backend/rust  
✅ **SÍ hacer**: Terminar un módulo completo antes de otro

---

## 📝 CHECKLIST DIARIO

**Cada mañana**:

- [ ] Revisar qué toca hoy en el sprint
- [ ] Verificar que dev environment funciona
- [ ] Pull latest de GitHub

**Cada tarde**:

- [ ] Commit y push de lo hecho
- [ ] Actualizar checklist de sprint
- [ ] Documentar blockers

**Cada semana**:

- [ ] Demo de lo completado
- [ ] Retrospectiva (qué funcionó, qué no)
- [ ] Ajustar plan de siguiente semana si necesario

---

## 🎯 POST-MVP (Semana 7+)

Una vez completado Sprint 3:

### Iteración 4: Mobile Apps

- React Native para iOS/Android
- Sync entre móvil y web
- Push notifications

### Iteración 5: SSO Enterprise

- SAML 2.0 (Okta, Azure AD)
- SCIM provisioning
- Role mapping

### Iteración 6: ESG Avanzado

- APIs reales de carbon credits
- Certificación Verra/Gold Standard
- Reportes GRI/CSRD

### Iteración 7: On-Premise

- Kubernetes helm charts
- Plan Ceibal deployment
- White-label para gobiernos

---

## 📞 SOPORTE Y DECISIONES

**Para decisiones técnicas críticas**:

- Consultar: ARQUITECTURA_LOCALFIRST_TECNICA.md
- Verificar: Principios LocalFirst no negociables

**Para dudas de privacidad**:

- Consultar: TERMINOS_Y_CONDICIONES_MENORES.md
- Regla: "Si Qustodio lo hace, nosotros NO"

**Para priorización**:

- Regla: MVP > Enterprise > ESG
- Regla: Backend > Frontend > Rust advanced
- Regla: Working code > Perfect code

---

**Última actualización**: 19 Septiembre 2026 (Estado real verificado)
**Próxima revisión**: 30 Septiembre 2026
**Owner**: Product Lead + Tech Lead

---

**"Ship fast, learn fast, iterate fast."**
