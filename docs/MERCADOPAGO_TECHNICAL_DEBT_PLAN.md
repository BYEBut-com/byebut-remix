# Plan de Deuda Técnica - Mercado Pago para ByeBut

## 📊 Estado Actual

### ✅ Implementado (Backend)
- Orders API migration
- Card Updater
- Dunning integration
- Enhanced webhooks
- MCP Server configuration
- All subscription types supported
- Client Credentials Flow (ACCESS_TOKEN propio)

### 📚 Documentado (18 Guías)
Todas las funcionalidades están documentadas, pero muchas no están implementadas.

---

## 🔧 Backend (server/)

### Prioridad ALTA - Crítico para Operaciones

#### 1. Implementar Endpoint de Validación de Documentos Multi-País
**Archivo:** `server/services/validation.ts` (nuevo)
**Guía:** `MERCADOPAGO_IDENTIFICATION_TYPES_MULTI_COUNTRY.md`

- [ ] Implementar `getIdentificationTypes()` - GET /v1/identification_types
- [ ] Implementar `getIdentificationTypesByCountry(countryCode)`
- [ ] Implementar `validateDocumentNumber(documentTypeId, documentNumber)`
- [ ] Implementar validaciones específicas:
  - [ ] CI Uruguay (algoritmo dígito verificador)
  - [ ] DNI Argentina
  - [ ] RUT Chile (módulo 11)
  - [ ] CPF Brasil
  - [ ] CC Colombia
- [ ] Implementar `formatDocumentNumber(documentTypeId, documentNumber)`
- [ ] Implementar encriptación de documentos

**Endpoint:** `server/routes/validation.ts` (nuevo)
- [ ] POST `/api/validation/validate-document`
- [ ] GET `/api/validation/identification-types/:countryCode`

#### 2. Implementar Endpoint de Gestión de Pagos
**Archivo:** `server/services/mercadoPago.ts`
**Guía:** `MERCADOPAGO_PAYMENT_MANAGEMENT_GUIDE.md`

- [ ] Implementar `getPaymentById(paymentId)`
- [ ] Implementar `searchPayments(params)` con filtros
- [ ] Implementar búsqueda por fechas (begin_date, end_date)
- [ ] Implementar paginación (limit, offset)
- [ ] Implementar `checkAvailableBalance(requiredAmount)`
- [ ] Implementar `getFinancialMetrics(startDate, endDate)`
- [ ] Implementar `getApprovalRateByMethod(startDate, endDate)`

**Endpoints:** `server/routes/payments.ts`
- [ ] GET `/api/payments/payment/:paymentId`
- [ ] GET `/api/payments/search`
- [ ] GET `/api/payments/recent`
- [ ] POST `/api/reconcile`

#### 3. Implementar Reembolsos y Cancelaciones
**Archivo:** `server/services/mercadoPago.ts`
**Guía:** `MERCADOPAGO_REFUNDS_CANCELLATIONS_GUIDE.md`

- [ ] Implementar `cancelPayment(paymentId)`
- [ ] Implementar `refundPayment(paymentId)`
- [ ] Implementar `partialRefundPayment(paymentId, amount, reason)`
- [ ] Implementar `getRefundDetails(paymentId)`
- [ ] Implementar `cancelExpiredPayments()` (cron job)

**Endpoints:** `server/routes/payments.ts`
- [ ] POST `/api/payments/cancel-payment`
- [ ] POST `/api/payments/refund-payment`
- [ ] POST `/api/payments/partial-refund`
- [ ] POST `/api/payments/refund-with-balance-check`

**Migraciones:**
- [ ] Crear tabla `cancellation_log`
- [ ] Crear tabla `refund_log`

#### 4. Implementar Reportes Financieros
**Archivo:** `server/services/reports.ts` (nuevo)
**Guía:** `MERCADOPAGO_REPORTS_GUIDE.md`

- [ ] Implementar `getReleasedMoneyReport(params)`
- [ ] Implementar `getAccountMoneyReport(params)`
- [ ] Implementar `getAllTransactionsReport(params)`
- [ ] Implementar `reconcilePaymentsWithAccountMoney(beginDate, endDate)`
- [ ] Implementar `exportReportToCSV(reportData, filename)`

**Endpoints:** `server/routes/reports.ts` (nuevo)
- [ ] GET `/api/reports/released-money`
- [ ] GET `/api/reports/account-money`
- [ ] GET `/api/reports/financial`
- [ ] GET `/api/reports/export/csv`

**Cron Jobs:**
- [ ] Implementar `generateDailyReports()` (ejecutar diario a las 3 AM)

**Migraciones:**
- [ ] Crear tabla `daily_reports`
- [ ] Crear tabla `reportes_historicos`

#### 5. Implementar Renovación Automática de Client Credentials
**Archivo:** `server/services/mercadoPago.ts`
**Guía:** `MERCADOPAGO_OAUTH_GUIDE.md`

- [ ] Implementar `getClientCredentialsToken()`
- [ ] Implementar `refreshClientCredentialsToken()`

**Cron Job:**
- [ ] Ejecutar cada 5 horas (antes de que expire a las 6 horas)

**Migraciones:**
- [ ] Crear tabla `client_credentials_token`

### Prioridad MEDIA - Importante para Funcionalidad

#### 6. Implementar Card Tokens para Planes Familiares
**Archivo:** `server/services/mercadoPago.ts`
**Guía:** `MERCADOPAGO_CARD_TOKEN_GUIDE.md`

- [ ] Implementar `createSubscriptionWithCardToken(params)`
- [ ] Verificar que card_token_id esté presente para planes asociados
- [ ] Verificar que status sea 'authorized' para planes asociados

**Endpoints:** `server/routes/payments.ts`
- [ ] POST `/api/payments/create-subscription-with-card`

#### 7. Implementar Prorrateo (Plan Changes)
**Archivo:** `server/services/mercadoPago.ts`
**Guía:** `MERCADOPAGO_PRORATING_GUIDE.md`

- [ ] Implementar cálculo de prorrateo
- [ ] Implementar actualización de suscripción con prorrateo
- [ ] Implementar ajuste de fecha de renovación

**Endpoints:** `server/routes/subscriptions.ts`
- [ ] POST `/api/subscriptions/change-plan-with-prorating`

#### 8. Implementar Webhook de Card Updater
**Archivo:** `server/services/mercadoPago.ts`
**Guía:** `MERCADOPAGO_NOTIFICATIONS_GUIDE.md`

- [ ] Agregar handler para `automatic-payments` en webhook
- [ ] Implementar lógica de Card Updater
- [ ] Actualizar tarjeta en suscripción cuando se reciba notificación

### Prioridad BAJA - Futuras / Marketplace

#### 9. Implementar OAuth Authorization Code Flow (SI aplica marketplace)
**Archivo:** `server/services/oauth.ts` (nuevo)
**Guía:** `MERCADOPAGO_OAUTH_GUIDE.md`

- [ ] Implementar `getAuthorizationUrl(redirectUri, state)`
- [ ] Implementar `exchangeCodeForToken(code, redirectUri, codeVerifier)`
- [ ] Implementar `refreshToken(refreshToken)`
- [ ] Implementar PKCE (si se usa)
- [ ] Implementar `getAuthorizationUrlWithPKCE(redirectUri, state)`
- [ ] Implementar `exchangeCodeForTokenWithPKCE(code, redirectUri, state, verifier)`

**Endpoints:** `server/routes/oauth.ts` (nuevo)
- [ ] GET `/api/oauth/authorize`
- [ ] GET `/api/oauth/callback`
- [ ] POST `/api/oauth/refresh`

**Migraciones:**
- [ ] Crear tabla `oauth_tokens`
- [ ] Crear tabla `oauth_states`
- [ ] Crear tabla `pkce_verifiers`

**Cron Job:**
- [ ] Implementar `refreshExpiredTokens()` (ejecutar cada 6 horas)

---

## 🎨 Frontend (landing-next/)

### Prioridad ALTA - Crítico para UX

#### 1. Componente de Input de Documento Dinámico
**Archivo:** `landing-next/src/components/DocumentInput.tsx` (nuevo)
**Guía:** `MERCADOPAGO_IDENTIFICATION_TYPES_MULTI_COUNTRY.md`

- [ ] Crear componente `DocumentInput` que acepte countryCode y documentTypeId
- [ ] Implementar formateo en tiempo real según tipo de documento
- [ ] Implementar validación en tiempo real
- [ ] Mostrar placeholders específicos por tipo
- [ ] Mostrar mensajes de error específicos

#### 2. Selector de Tipo de Documento por País
**Archivo:** `landing-next/src/components/DocumentTypeSelect.tsx` (nuevo)
**Guía:** `MERCADOPAGO_IDENTIFICATION_TYPES_MULTI_COUNTRY.md`

- [ ] Crear componente `DocumentTypeSelect` que acepte countryCode
- [ ] Llamar a API `/api/validation/identification-types/:countryCode`
- [ ] Mostrar tipos de documento disponibles para el país
- [ ] Manejar loading y errores

#### 3. Integrar Orders API en Frontend
**Archivo:** `landing-next/src/app/api/mercado-pago/`
**Guía:** `MERCADOPAGO_ORDERS_API_GUIDE.md`

- [ ] Actualizar endpoint de creación de pago para usar Orders API
- [ ] Manejar respuesta de Order API (init_point, sandbox_init_point)
- [ ] Actualizar lógica de redirección
- [ ] Manejar campos nuevos de Order API

#### 4. Componente de Card Payment con Card Token
**Archivo:** `landing-next/src/components/CardPaymentForm.tsx` (nuevo)
**Guía:** `MERCADOPAGO_CARD_TOKEN_GUIDE.md`

- [ ] Instalar MercadoPago.js (CDN o NPM)
- [ ] Implementar CardForm de MercadoPago.js
- [ ] Generar card token
- [ ] Enviar token al backend
- [ ] Manejar errores de tokenización

### Prioridad MEDIA - Importante para Funcionalidad

#### 5. Dashboard de Pagos Recientes
**Archivo:** `landing-next/src/app/dashboard/payments/page.tsx` (nuevo)
**Guía:** `MERCADOPAGO_PAYMENT_MANAGEMENT_GUIDE.md`

- [ ] Crear página de dashboard de pagos
- [ ] Llamar a API `/api/payments/recent`
- [ ] Mostrar pagos de las últimas 24 horas
- [ ] Implementar filtros por estado, método de pago
- [ ] Implementar paginación

#### 6. Dashboard de Reportes Financieros
**Archivo:** `landing-next/src/app/dashboard/reports/page.tsx` (nuevo)
**Guía:** `MERCADOPAGO_REPORTS_GUIDE.md`

- [ ] Crear página de reportes financieros
- [ ] Llamar a API `/api/reports/financial`
- [ ] Mostrar métricas de ingresos
- [ ] Mostrar tasas de aprobación por método
- [ ] Implementar exportación a CSV

#### 7. Componente de Solicitud de Reembolso
**Archivo:** `landing-next/src/components/RefundRequest.tsx` (nuevo)
**Guía:** `MERCADOPAGO_REFUNDS_CANCELLATIONS_GUIDE.md`

- [ ] Crear componente para solicitar reembolso
- [ ] Mostrar monto original y monto a reembolsar
- [ ] Permitir seleccionar razón
- [ ] Llamar a API `/api/payments/refund-payment`
- [ ] Mostrar confirmación

#### 8. Componente de Cambio de Plan con Prorrateo
**Archivo:** `landing-next/src/components/PlanChangeWithProrating.tsx` (nuevo)
**Guía:** `MERCADOPAGO_PRORATING_GUIDE.md`

- [ ] Crear componente para cambio de plan
- [ ] Mostrar cálculo de prorrateo
- [ ] Mostrar fecha de renovación ajustada
- [ ] Llamar a API `/api/subscriptions/change-plan-with-prorating`
- [ ] Mostrar confirmación

### Prioridad BAJA - Mejoras de UX

#### 9. Selector de País para Documentos
**Archivo:** `landing-next/src/components/CountrySelector.tsx` (nuevo)
**Guía:** `MERCADOPAGO_IDENTIFICATION_TYPES_MULTI_COUNTRY.md`

- [ ] Crear selector de país (AR, BR, CL, CO, PE, UY)
- [ ] Actualizar tipos de documento cuando cambia país
- [ ] Guardar preferencia de país en usuario

#### 10. Historial de Pagos del Cliente
**Archivo:** `landing-next/src/app/account/payments/page.tsx` (nuevo)
**Guía:** `MERCADOPAGO_PAYMENT_MANAGEMENT_GUIDE.md`

- [ ] Crear página de historial de pagos
- [ ] Llamar a API `/api/payments/search` con payer_id
- [ ] Mostrar historial completo de pagos
- [ ] Implementar filtros de fecha y estado

---

## 📊 Dashboard (Admin)

### Prioridad ALTA - Crítico para Operaciones

#### 1. Dashboard de Pagos en Tiempo Real
**Archivo:** `landing-next/src/app/admin/dashboard/page.tsx` (nuevo)
**Guía:** `MERCADOPAGO_PAYMENT_MANAGEMENT_GUIDE.md`

- [ ] Crear dashboard administrativo
- [ ] Mostrar pagos de las últimas 24 horas
- [ ] Mostrar métricas de ingresos
- [ ] Mostrar tasas de aprobación
- [ ] Mostrar pagos recurrentes
- [ ] Actualizar en tiempo real (polling o websockets)

#### 2. Dashboard de Reportes Financieros
**Archivo:** `landing-next/src/app/admin/reports/page.tsx` (nuevo)
**Guía:** `MERCADOPAGO_REPORTS_GUIDE.md`

- [ ] Crear dashboard de reportes
- [ ] Selector de rango de fechas
- [ ] Mostrar liberaciones de dinero
- [ ] Mostrar dinero en cuenta
- [ ] Mostrar todas las transacciones
- [ ] Implementar exportación a CSV

#### 3. Dashboard de Reembolsos y Cancelaciones
**Archivo:** `landing-next/src/app/admin/refunds/page.tsx` (nuevo)
**Guía:** `MERCADOPAGO_REFUNDS_CANCELLATIONS_GUIDE.md`

- [ ] Crear dashboard de reembolsos
- [ ] Mostrar historial de reembolsos
- [ ] Mostrar historial de cancelaciones
- [ ] Implementar filtros por fecha, motivo
- [ ] Mostrar métricas de reembolsos

#### 4. Dashboard de Suscripciones
**Archivo:** `landing-next/src/app/admin/subscriptions/page.tsx` (nuevo)
**Guía:** `MERCADOPAGO_SUBSCRIPTION_IMPROVEMENTS_GUIDE.md`

- [ ] Crear dashboard de suscripciones
- [ ] Mostrar suscripciones activas
- [ ] Mostrar suscripciones con dunning
- [ ] Mostrar planes familiares
- [ ] Implementar acciones de gestión (pausar, cancelar)

### Prioridad MEDIA - Mejoras de Gestión

#### 5. Dashboard de Card Updater
**Archivo:** `landing-next/src/app/admin/card-updater/page.tsx` (nuevo)
**Guía:** `MERCADOPAGO_NOTIFICATIONS_GUIDE.md`

- [ ] Crear dashboard de Card Updater
- [ ] Mostrar tarjetas actualizadas automáticamente
- [ ] Mostrar errores de actualización
- [ ] Implementar retry manual

#### 6. Dashboard de Documentos por País
**Archivo:** `landing-next/src/app/admin/documents/page.tsx` (nuevo)
**Guía:** `MERCADOPAGO_IDENTIFICATION_TYPES_MULTI_COUNTRY.md`

- [ ] Crear dashboard de documentos
- [ ] Mostrar estadísticas por país
- [ ] Mostrar tipos de documento más usados
- [ ] Mostrar errores de validación

---

## 💳 Flujo de Pago

### Prioridad ALTA - Crítico para Conversiones

#### 1. Integrar Card Token en Flujo de Suscripción
**Archivos:** `landing-next/src/app/(checkout)/`
**Guía:** `MERCADOPAGO_CARD_TOKEN_GUIDE.md`

- [ ] Integrar MercadoPago.js CardForm en checkout
- [ ] Generar card token antes de crear suscripción
- [ ] Enviar card_token_id al backend
- [ ] Manejar errores de tokenización
- [ ] Mostrar UI de carga durante tokenización

#### 2. Implementar Validación de Documentos en Registro
**Archivos:** `landing-next/src/app/(auth)/register/`
**Guía:** `MERCADOPAGO_IDENTIFICATION_TYPES_MULTI_COUNTRY.md`

- [ ] Agregar campo de documento en registro
- [ ] Integrar componente `DocumentInput`
- [ ] Integrar componente `DocumentTypeSelect`
- [ ] Validar documento en tiempo real
- [ ] Guardar documento encriptado en backend

#### 3. Implementar Selectores de País en Checkout
**Archivos:** `landing-next/src/app/(checkout)/`
**Guía:** `MERCADOPAGO_IDENTIFICATION_TYPES_MULTI_COUNTRY.md`

- [ ] Detectar país del usuario (IP o selección)
- [ ] Mostrar tipos de documento según país
- [ ] Mostrar medios de pago según país
- [ ] Actualizar moneda según país

### Prioridad MEDIA - Mejoras de UX

#### 4. Implementar Prorrateo en Cambio de Plan
**Archivos:** `landing-next/src/app/account/subscription/change-plan/`
**Guía:** `MERCADOPAGO_PRORATING_GUIDE.md`

- [ ] Mostrar cálculo de prorrateo
- [ ] Mostrar fecha de renovación ajustada
- [ ] Mostrar diferencia de monto
- [ ] Confirmar cambio de plan

#### 5. Implementar Solicitud de Reembolso
**Archivos:** `landing-next/src/app/account/refunds/`
**Guía:** `MERCADOPAGO_REFUNDS_CANCELLATIONS_GUIDE.md`

- [ ] Crear página de solicitud de reembolso
- [ ] Mostrar pagos elegibles para reembolso
- [ ] Calcular monto de reembolso
- [ ] Seleccionar razón
- [ ] Confirmar solicitud

---

## 🧪 Pruebas y Tests

### Prioridad ALTA - Crítico para Calidad

#### 1. Tests de Validación de Documentos
**Archivo:** `tests/validation.test.ts` (nuevo)
**Guía:** `MERCADOPAGO_IDENTIFICATION_TYPES_MULTI_COUNTRY.md`

- [ ] Test de validación CI Uruguay
- [ ] Test de validación DNI Argentina
- [ ] Test de validación RUT Chile
- [ ] Test de validación CPF Brasil
- [ ] Test de validación CC Colombia
- [ ] Test de formateo por tipo de documento
- [ ] Test de encriptación de documentos

#### 2. Tests de Gestión de Pagos
**Archivo:** `tests/payment-management.test.ts` (nuevo)
**Guía:** `MERCADOPAGO_PAYMENT_MANAGEMENT_GUIDE.md`

- [ ] Test de getPaymentById
- [ ] Test de searchPayments con filtros
- [ ] Test de búsqueda por fechas
- [ ] Test de paginación
- [ ] Test de reconciliación
- [ ] Test de métricas financieras

#### 3. Tests de Reembolsos y Cancelaciones
**Archivo:** `tests/refunds.test.ts` (nuevo)
**Guía:** `MERCADOPAGO_REFUNDS_CANCELLATIONS_GUIDE.md`

- [ ] Test de cancelación de pago pendiente
- [ ] Test de reembolso total
- [ ] Test de reembolso parcial
- [ ] Test de límites de 180 días
- [ ] Test de verificación de saldo
- [ ] Test de cancelación automática de pagos vencidos

#### 4. Tests de Reportes
**Archivo:** `tests/reports.test.ts` (nuevo)
**Guía:** `MERCADOPAGO_REPORTS_GUIDE.md`

- [ ] Test de getReleasedMoneyReport
- [ ] Test de getAccountMoneyReport
- [ ] Test de reconciliación
- [ ] Test de exportación a CSV
- [ ] Test de métricas financieras

#### 5. Tests de Card Tokens
**Archivo:** `tests/card-token.test.ts` (nuevo)
**Guía:** `MERCADOPAGO_CARD_TOKEN_GUIDE.md`

- [ ] Test de generación de card token
- [ ] Test de creación de suscripción con card token
- [ ] Test de uso único de token
- [ ] Test de expiración de token (7 días)

#### 6. Tests de Prorrateo
**Archivo:** `tests/prorating.test.ts` (nuevo)
**Guía:** `MERCADOPAGO_PRORATING_GUIDE.md`

- [ ] Test de cálculo de prorrateo
- [ ] Test de actualización de suscripción con prorrateo
- [ ] Test de ajuste de fecha de renovación
- [ ] Test de cálculo de diferencia de monto

### Prioridad MEDIA - Mejoras de Cobertura

#### 7. Tests de OAuth (si aplica marketplace)
**Archivo:** `tests/oauth.test.ts` (nuevo)
**Guía:** `MERCADOPAGO_OAUTH_GUIDE.md`

- [ ] Test de generación de auth URL
- [ ] Test de intercambio de código
- [ ] Test de refresh token
- [ ] Test de PKCE
- [ ] Test de renovación automática

#### 8. Tests de Webhooks
**Archivo:** `tests/webhooks.test.ts` (nuevo)
**Guía:** `MERCADOPAGO_NOTIFICATIONS_GUIDE.md`

- [ ] Test de webhook de card_updater
- [ ] Test de webhook de automatic_payments
- [ ] Test de webhook de payment_created
- [ ] Test de validación de firma

---

## 🔐 Seguridad y Compliance

### Prioridad ALTA - Crítico para Legal

#### 1. Implementar PCI-DSS SAQ
**Guía:** `MERCADOPAGO_TERMS_CONDITIONS_GUIDE.md`

- [ ] Completar SAQ (Self Assessment Questionnaire) anualmente
- [ ] Documentar compliance PCI-DSS
- [ ] Implementar políticas de seguridad
- [ ] Implementar monitoreo de vulnerabilidades

#### 2. Implementar Programas de Seguridad ISO
**Guía:** `MERCADOPAGO_TERMS_CONDITIONS_GUIDE.md`

- [ ] Implementar programa de seguridad por escrito (ISO/IEC 27552:2019)
- [ ] Implementar código de prácticas ISO/IEC 27001:2013
- [ ] Documentar políticas de seguridad
- [ ] Implementar auditorías internas

#### 3. Implementar Protección de Datos Personales
**Guía:** `MERCADOPAGO_TERMS_CONDITIONS_GUIDE.md`

- [ ] Implementar encriptación de documentos
- [ ] Implementar logging de accesos a datos personales
- [ ] Implementar políticas de retención de datos
- [ ] Documentar rol de Encargado de Tratamiento

#### 4. Implementar Procedimiento de Incidentes
**Guía:** `MERCADOPAGO_TERMS_CONDITIONS_GUIDE.md`

- [ ] Documentar procedimiento de notificación de incidentes
- [ ] Implementar notificación a Mercado Pago dentro de 24 horas
- [ ] Implementar procedimiento de medidas correctivas
- [ ] Implementar colaboración con Mercado Pago en auditorías

---

## 📋 Base de Datos (Migraciones)

### Nuevas Tablas

```sql
-- Validación
CREATE TABLE identification_types_cache (...);
CREATE TABLE document_access_log (...);

-- Pagos
CREATE TABLE payment_search_cache (...);
CREATE TABLE cancellation_log (...);
CREATE TABLE refund_log (...);

-- Reportes
CREATE TABLE daily_reports (...);
CREATE TABLE reportes_historicos (...);

-- OAuth (si aplica marketplace)
CREATE TABLE oauth_tokens (...);
CREATE TABLE oauth_states (...);
CREATE TABLE pkce_verifiers (...);
CREATE TABLE client_credentials_token (...);
```

---

## 📞 Certificación y Training

### Dev Program
**Guía:** `MERCADOPAGO_DEV_PROGRAM_GUIDE.md`

- [ ] Completar integración de suscripciones
- [ ] Completar integración de Checkout Pro
- [ ] Realizar examen de suscripciones
- [ ] Realizar examen de Checkout Pro
- [ ] Obtener Integrator ID
- [ ] Agregar Integrator ID a integraciones (si aplica)

---

## 🎯 Roadmap Sugerido

### Fase 1: Crítico para Operaciones (2-3 semanas)
1. Implementar validación de documentos multi-país
2. Implementar gestión de pagos y búsqueda
3. Implementar reembolsos y cancelaciones
4. Implementar reportes financieros básicos
5. Tests de validación, pagos, reembolsos

### Fase 2: Mejoras de Funcionalidad (2-3 semanas)
6. Implementar card tokens para planes familiares
7. Implementar prorrateo para cambios de plan
8. Implementar Card Updater webhook
9. Dashboard de pagos y reportes
10. Componentes frontend de documentos y pagos

### Fase 3: Compliance y Seguridad (1-2 semanas)
11. Implementar renovación automática de client credentials
12. Completar SAQ PCI-DSS
13. Implementar programas de seguridad ISO
14. Implementar protección de datos personales
15. Implementar procedimiento de incidentes

### Fase 4: Marketplace (si aplica) (2-3 semanas)
16. Implementar OAuth Authorization Code Flow
17. Implementar PKCE
18. Tests de OAuth
19. Dashboard de OAuth

### Fase 5: Certificación (1 semana)
20. Certificación de suscripciones
21. Certificación de Checkout Pro
22. Agregar Integrator ID

---

## 📊 Resumen de Tareas

### Backend: 35 tareas
- **Prioridad ALTA:** 17 tareas
- **Prioridad MEDIA:** 11 tareas
- **Prioridad BAJA:** 7 tareas

### Frontend: 18 tareas
- **Prioridad ALTA:** 8 tareas
- **Prioridad MEDIA:** 7 tareas
- **Prioridad BAJA:** 3 tareas

### Dashboard: 10 tareas
- **Prioridad ALTA:** 4 tareas
- **Prioridad MEDIA:** 2 tareas

### Flujo de Pago: 8 tareas
- **Prioridad ALTA:** 3 tareas
- **Prioridad MEDIA:** 2 tareas

### Tests: 28 tareas
- **Prioridad ALTA:** 18 tareas
- **Prioridad MEDIA:** 10 tareas

### Seguridad y Compliance: 12 tareas
- **Prioridad ALTA:** 4 tareas

### Total: **111 tareas**

---

## ⚡ Quick Wins (pueden hacerse en paralelo)

1. Implementar validación de documentos (backend + frontend)
2. Implementar reembolsos y cancelaciones (backend)
3. Implementar reportes financieros básicos (backend)
4. Implementar card tokens para planes familiares (backend + frontend)
5. Completar SAQ PCI-DSS
6. Implementar renovación automática de client credentials

---

## 🎓 Notas Importantes

1. **Documentación completa**: Ya tenemos 18 guías técnicas completas
2. **Backend listo**: Orders API, Card Updater, Dunning, Webhooks ya implementados
3. **Prioridad**: Foco en validación de documentos, gestión de pagos, reembolsos
4. **Compliance**: PCI-DSS y seguridad son críticos para operar legalmente
5. **Marketplace**: OAuth solo si ByeBut se convierte en plataforma marketplace