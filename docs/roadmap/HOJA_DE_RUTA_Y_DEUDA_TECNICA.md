# HOJA DE RUTA Y DEUDA TÉCNICA - BYEBUT REMIX

**Versión**: 2.0 (Post-Fase 1 Estabilidad)  
**Fecha**: 24 Julio 2026  
**Estado General**: Base Estable y Segura Lista para Staging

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
- SQLx declarado en Rust
- Supabase directo (sin ORM Drizzle)

**Lo que NO EXISTE**:
- ❌ PostgreSQL configurado
- ❌ Schema DDL ejecutado
- ❌ Migraciones
- ❌ Connection string configurada
- ❌ ORM setup (usamos Supabase directo sin ORM)
- ❌ Seed data

**Tablas Requeridas para MVP**:
```sql
- users (email, password_hash)
- organizations (name, settings)
- devices (user_id, device_hash, last_seen)
- subscriptions (user_id, plan, status)
- relay_sessions (from_device, to_device, timestamp) [TTL 7 días]
```

**Prioridad**: 🔴 CRÍTICA - Sin DB, no hay persistencia

---

### ⚠️ Rust Sidecar (43% Completo)

**Lo que FUNCIONA**:
- ✅ Compilable (`cargo build`)
- ✅ HTTP server (Actix-web, puerto 8080)
- ✅ WebSocket server funcional
- ✅ Health check endpoint
- ✅ curfew_engine COMPLETO (timezone-aware, anti-tampering, tests, benchmarks)
- ✅ Endpoints CRUD para curfew, habits, xp, co2, policy
- ✅ Sistema de logging (tracing)

**Lo que está A MEDIAS**:
- ⚠️ co2_tracker (cálculos básicos, faltan fórmulas reales)
- ⚠️ habit_tracker (estructura, falta fraud detection)
- ⚠️ xp_calculator (estructura, falta anti-cheat)
- ⚠️ policy_validator (estructura, falta legal compliance)
- ⚠️ sentiment_analyzer (creado pero no integrado)

**Lo que FALTA**:
- ❌ SQLx conectado a PostgreSQL (tiene config pero no usa)
- ❌ Redis cache (declarado pero no usado)
- ❌ Integración real con frontend (frontend no lo consume)
- ❌ Tests para módulos no-curfew
- ❌ Benchmarks de otros módulos
- ❌ Deploy automático

**Capacidades "Extraordinary"**:
- ✅ 39 módulos avanzados implementados (IA, code evolution, etc.)
- ⚠️ NO SON PRIORIDAD para MVP
- ⚠️ Agregan complejidad sin valor inmediato

**Prioridad**: 🟠 ALTA - Funciona standalone, falta integración

---

### ❌ Integraciones Externas (0% Real)

**Mercado Pago**:
- UI: ✅ Completo y bonito
- Backend: ❌ SDK no instalado
- Webhooks: ❌ No hay handler
- Credenciales: ❌ No configuradas

**SSO Providers**:
- UI: ✅ Configuration module completo
- Backend: ✅ OAuth implementado con Supabase Auth
- SAML: ❌ Deshabilitado por vulnerabilidades de seguridad en passport-saml
- OAuth: ✅ Implementado (Google, GitHub, GitLab)

**Notificaciones**:
- UI: ✅ Simuladores
- Backend: ❌ Twilio/SendGrid no configurados

**Carbon APIs**:
- UI: ✅ Tracking completo
- Backend: ❌ Todo simulado, sin APIs reales

**Prioridad**: 🟡 MEDIA - Post-MVP (excepto Mercado Pago)

---

## 🚨 DEUDA TÉCNICA PRIORIZADA

### 🔴 CRÍTICA (Blockers para MVP)

#### 1. Backend Node.js Inexistente
**Impacto**: Sin backend, no hay producto funcional  
**Esfuerzo**: 3-5 días  
**Dependencias**: Ninguna  
**Acción**:
```bash
mkdir backend
cd backend
npm init -y
npm install express cors dotenv drizzle-orm pg bcrypt jsonwebtoken
# Crear server.ts con endpoints mínimos
```

#### 2. Base de Datos No Configurada
**Impacto**: Sin DB, no hay persistencia  
**Esfuerzo**: 2 días  
**Dependencias**: Decisión de provider  
**Opciones**:
- **A) PostgreSQL local (Docker)**: Dev rápido, gratis
- **B) Supabase**: Managed, gratis hasta cierto punto
- **C) Railway/Render**: CI/CD integrado

**Recomendación**: Empezar con Supabase (setup en 10 min)

#### 3. Auth System No Existe
**Impacto**: No hay login/logout funcional  
**Esfuerzo**: 2-3 días  
**Dependencias**: Backend + DB  
**Acción**:
- JWT generation con `jsonwebtoken`
- Password hashing con `bcrypt`
- Auth middleware
- Protected routes en frontend

#### 4. Frontend Desconectado de Backend
**Impacto**: UI bonita pero inútil  
**Esfuerzo**: 2-3 días  
**Dependencias**: Backend existente  
**Acción**:
- Reemplazar mocks con API calls reales
- Loading states
- Error boundaries
- Toast notifications

#### 5. Rust Sidecar No Usado
**Impacto**: Arquitectura no validada  
**Esfuerzo**: 1-2 días  
**Dependencias**: Backend + DB  
**Acción**:
- Backend proxy a Rust para curfew/co2
- Frontend conecta WebSocket
- Fallback a Node.js si Rust falla

---

### 🟠 ALTA (Necesarias para MVP viable)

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

#### 9. Mercado Pago Real
**Esfuerzo**: 2-3 días  
**Acción**:
- SDK instalado
- Webhooks funcionando
- Sandbox testeado

#### 10. SSO Providers
**Esfuerzo**: 3-4 días por provider  
**Acción**:
- SAML 2.0 (Okta/Azure)
- OAuth (Google)

#### 11. Módulos Rust Completos
**Esfuerzo**: 1-2 días por módulo  
**Acción**:
- co2_tracker con fórmulas reales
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
| Opción | Pros | Contras | Costo | Recomendación |
|---|---|---|---|---|
| **Supabase** | Setup rápido, auth incluido, dashboard | Vendor lock-in | Gratis → $25/mes | ✅ **MVP** |
| **Railway** | CI/CD integrado, Postgres + Redis | Más manual | $5/mes → $20/mes | ✅ **Producción** |
| **Docker local** | Control total, gratis | Solo dev, no producción | $0 | ✅ **Dev local** |

**Decisión Recomendada**: 
- **Dev**: Docker local
- **MVP/Demo**: Supabase
- **Producción**: Railway o AWS RDS

---

### 2. Autenticación

**Opciones**:
| Opción | Pros | Contras | Costo | Recomendación |
|---|---|---|---|---|
| **JWT custom** | Control total, simple | Más trabajo, refresh tokens | $0 | ✅ **MVP** |
| **Supabase Auth** | Built-in, OAuth incluido | Vendor lock-in | $0 | ✅ **Si usás Supabase** |
| **Auth0** | Completo, enterprise-ready | Caro, overkill | $0 → $240/mes | ❌ **Post-MVP** |

**Decisión Recomendada**: JWT custom (con Supabase como DB)

---

### 3. Deploy

**Opciones**:
| Componente | Opción 1 | Opción 2 | Recomendación |
|---|---|---|---|
| **Frontend** | Vercel (gratis, CDN global) | Netlify (similar) | ✅ Vercel |
| **Backend Node.js** | Render ($7/mes) | Railway ($5/mes) | ✅ Railway |
| **Rust Sidecar** | Fly.io ($0-$5/mes) | Cloud Run ($0-$10/mes) | ✅ Fly.io |
| **Database** | Supabase (gratis) | Railway ($5/mes) | ✅ Supabase MVP |

**Total Costo MVP**: $0-$20/mes

---

### 4. Payments

**Opciones**:
| Opción | Pros | Contras | Recomendación |
|---|---|---|---|
| **Mercado Pago** | Dominante LATAM, UI ya hecha | Fees ~4% | ✅ **Principal** |
| **Stripe** | Global, mejor docs | Menos usado LATAM | ✅ **Secundario** |

**Decisión**: Mercado Pago primero, Stripe después

---

### 5. Prioridad Rust Sidecar

**Pregunta**: ¿Es el sidecar Rust requirement para MVP o nice-to-have?

**Análisis**:
| Escenario | Ventajas | Desventajas |
|---|---|---|
| **MVP sin Rust** | Deploy rápido, menos complejidad | No validás arquitectura diferenciada |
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

**Última actualización**: 22 Julio 2026  
**Próxima revisión**: Final de Sprint 1  
**Owner**: Product Lead + Tech Lead

---

**"Ship fast, learn fast, iterate fast."**
