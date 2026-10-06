# Carbon Model Tier 1 — Tareas de Implementación

**Nombre de la Funcionalidad**: carbon-model-tier1  
**Tipo de Documento**: Tareas  
**Creado**: 2026-10-04  
**Estado**: Listo para Implementación  
**Dependencias**: requirements.md, design.md  

---

## Grafo de Dependencias de Tareas

\\\mermaid
graph TD
  T1[Tarea 1: Migración Base de Datos] --> T2[Tarea 2: Motor Carbono Rust]
  T2 --> T3[Tarea 3: Endpoints API Rust]
  T3 --> T4[Tarea 4: Rutas API Express]
  T4 --> T5[Tarea 5: Widget Dashboard]
  T4 --> T6[Tarea 6: Gráfico Lenguajes]
  T5 --> T8[Tarea 8: Tests E2E]
  T6 --> T8
  T4 --> T7[Tarea 7: Integración Facturación]
  T7 --> T9[Tarea 9: Pruebas Merkle]
  T9 --> T10[Tarea 10: PDF Certificado]
  T8 --> T11[Tarea 11: Despliegue]
  T10 --> T11
\\\

---

## Tarea 1: Migración de Base de Datos

**ID**: CM-001  
**Título**: Crear esquema de base de datos para seguimiento de carbono  
**Tipo**: Requerida  
**Tiempo Estimado**: 2 horas  
**Prioridad**: P0 (Bloqueante)  
**Dependencias**: Ninguna  

### Descripción

Crear migración Supabase con tablas: \carbon_events\, \carbon_billing\, \carbon_credits\, \carbon_transactions\, \sg_certificates\. Incluir políticas RLS, índices y función de agregación mensual.

### Criterios de Aceptación

- [ ] Archivo de migración creado en \supabase/migrations/20261004000001_carbon_model_tier1.sql\
- [ ] Las 5 tablas creadas con esquema correcto
- [ ] Políticas RLS activas para todas las tablas (aislamiento de usuarios)
- [ ] Índices creados en \(user_id, created_at DESC)\
- [ ] Función \ggregate_monthly_carbon()\ desplegada
- [ ] Migración corre exitosamente en Supabase local
- [ ] Migración corre exitosamente en Supabase staging

### Comando de Verificación

\\\ash
# Ejecutar migración
npx supabase db push

# Verificar que las tablas existen
psql -h db.bcnlkieshcjseyyqnrwx.supabase.co -U postgres -d postgres -c "\dt carbon_*"

# Verificar políticas RLS
psql ... -c "SELECT tablename, policyname FROM pg_policies WHERE tablename LIKE 'carbon_%';"

# Probar función de agregación
psql ... -c "SELECT aggregate_monthly_carbon();"
\\\

### Archivos a Crear/Modificar

- \supabase/migrations/20261004000001_carbon_model_tier1.sql\ (nuevo)

---

## Tarea 2: Motor de Cálculo de Carbono en Rust

**ID**: CM-002  
**Título**: Implementar módulo \carbon_model.rs\ con lógica de cálculo  
**Tipo**: Requerida  
**Tiempo Estimado**: 4 horas  
**Prioridad**: P0 (Bloqueante)  
**Dependencias**: Ninguna  

### Descripción

Crear módulo Rust con struct \CarbonModel\, métodos \calculate()\, \calculate_batch()\, \generate_merkle_proof()\ y \erify_merkle_proof()\. Implementar factores de lenguaje, factores de red regional y cálculos de equivalencias.

### Criterios de Aceptación

- [ ] Módulo creado en \ust-sidecar/src/modules/carbon_model.rs\
- [ ] \CarbonModel::new()\ inicializa tablas de búsqueda
- [ ] \calculate()\ devuelve \CarbonFootprint\ en <10ms (P99)
- [ ] \calculate_batch()\ procesa 100 eventos en <50ms
- [ ] \generate_merkle_proof()\ computa árbol Merkle SHA-256
- [ ] \erify_merkle_proof()\ valida ruta de prueba
- [ ] Tests unitarios pasan: \cargo test carbon_model\
- [ ] Cobertura de tests >80% (cargo-tarpaulin)

### Comando de Verificación

\\\ash
cd rust-sidecar

# Ejecutar tests unitarios
cargo test --lib carbon_model -- --nocapture

# Ejecutar benchmarks
cargo bench --bench carbon_bench

# Verificar cobertura
cargo tarpaulin --out Html --output-dir coverage
\\\

### Archivos a Crear/Modificar

- \ust-sidecar/src/modules/carbon_model.rs\ (nuevo)
- \ust-sidecar/src/modules/mod.rs\ (agregar \pub mod carbon_model;\)

---

## Tarea 3: Endpoints API Rust

**ID**: CM-003  
**Título**: Exponer endpoints de carbono Rust via Actix-Web  
**Tipo**: Requerida  
**Tiempo Estimado**: 2 horas  
**Prioridad**: P0 (Bloqueante)  
**Dependencias**: CM-002  

### Descripción

Crear rutas Actix-Web: \POST /carbon/calc\, \POST /carbon/calc_batch\, \POST /carbon/merkle_proof\. Agregar al router principal.

### Criterios de Aceptación

- [ ] Archivo creado en \ust-sidecar/src/api/carbon.rs\
- [ ] \POST /carbon/calc\ acepta JSON \CarbonCalculationRequest\
- [ ] \POST /carbon/calc_batch\ acepta array de solicitudes
- [ ] \POST /carbon/merkle_proof\ acepta array de eventos
- [ ] Rutas montadas en \ust-sidecar/src/main.rs\
- [ ] Tests de integración pasan (usando \ctix-web::test\)
- [ ] Test manual con curl exitoso

### Comando de Verificación

\\\ash
# Iniciar Rust sidecar
cargo run --bin byebut-sidecar

# Probar endpoint
curl -X POST http://localhost:8080/carbon/calc \
  -H "Content-Type: application/json" \
  -d '{
    "event_type": "code_generation",
    "lines_generated": 50,
    "language": "typescript",
    "tokens_input": 1200,
    "tokens_output": 1500,
    "region": "argentina"
  }'

# Esperado: 201 Created con JSON CarbonFootprint
\\\

### Archivos a Crear/Modificar

- \ust-sidecar/src/api/carbon.rs\ (nuevo)
- \ust-sidecar/src/api/mod.rs\ (agregar \pub mod carbon;\)
- \ust-sidecar/src/main.rs\ (montar rutas)

---

## Tarea 4: Rutas API Express

**ID**: CM-004  
**Título**: Implementar gateway API Express para seguimiento de carbono  
**Tipo**: Requerida  
**Tiempo Estimado**: 6 horas  
**Prioridad**: P0 (Bloqueante)  
**Dependencias**: CM-003, CM-001  

### Descripción

Crear rutas Express: \POST /api/v1/carbon/event\, \GET /api/v1/carbon/billing/:month\, \GET /api/v1/carbon/analytics\. Integrar con Rust sidecar, Supabase, caché Redis y broadcaster WebSocket.

### Criterios de Aceptación

- [ ] Archivo creado en \server/routes/carbon.ts\
- [ ] Los 3 endpoints implementados con validación Zod
- [ ] POST /event: llama Rust sidecar, inserta en DB, broadcast WS
- [ ] GET /billing/:month: consulta DB, devuelve desglose
- [ ] GET /analytics: agrega tendencias, desglose por lenguaje, recomendaciones
- [ ] Caché Redis activo (TTL 1 hora)
- [ ] Middleware de limitación de tasa aplicado (100 req/min)
- [ ] Middleware de auth aplicado (JWT requerido)
- [ ] Tests de integración pasan (Jest + Supertest)
- [ ] Colección Postman actualizada

### Comando de Verificación

\\\ash
# Iniciar servidores
npm run dev:server  # Express en 3002
cargo run --bin byebut-sidecar  # Rust en 8080

# Probar POST /event
curl -X POST http://localhost:3002/api/v1/carbon/event \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{
    "event_type": "code_generation",
    "lines_generated": 50,
    "language": "typescript",
    "tokens_input": 1200,
    "tokens_output": 1500
  }'

# Esperado: 201 Created con event_id, co2_grams, cost_usd

# Probar GET /billing/2026-10
curl -X GET http://localhost:3002/api/v1/carbon/billing/2026-10 \
  -H "Authorization: Bearer TU_JWT"

# Probar GET /analytics
curl -X GET "http://localhost:3002/api/v1/carbon/analytics?range=6m" \
  -H "Authorization: Bearer TU_JWT"

# Ejecutar tests de integración
npm test -- server/routes/carbon.test.ts
\\\

### Archivos a Crear/Modificar

- \server/routes/carbon.ts\ (nuevo)
- \server/index.ts\ (montar rutas: \pp.use('/api/v1/carbon', carbonRoutes)\)
- \server/routes/carbon.test.ts\ (nuevo, tests de integración)

---

## Tarea 5: Widget de Dashboard de Carbono

**ID**: CM-005  
**Título**: Crear widget de dashboard de carbono en tiempo real en Next.js  
**Tipo**: Requerida  
**Tiempo Estimado**: 4 horas  
**Prioridad**: P1 (Alta)  
**Dependencias**: CM-004  

### Descripción

Construir componente React \CarbonDashboardWidget.tsx\ que muestre CO2, costo, energía, tendencia y equivalencias del mes actual. Integrar con WebSocket para actualizaciones en tiempo real.

### Criterios de Aceptación

- [ ] Componente creado en \landing-next/src/components/CarbonDashboardWidget.tsx\
- [ ] Obtiene facturación mes actual al montar
- [ ] Muestra: CO2 (gramos), costo (USD), energía (kWh), tendencia (▲/▼ %)
- [ ] Muestra equivalencias: árboles necesarios, km conducción
- [ ] Conexión WebSocket establecida al montar
- [ ] Actualización en tiempo real cuando se crea nuevo evento
- [ ] Estado de carga manejado elegantemente
- [ ] Estado de error manejado (botón reintentar)
- [ ] Cumplimiento WCAG AA (contraste color, etiquetas screen reader)
- [ ] Responsive mobile (Tailwind CSS)

### Comando de Verificación

\\\ash
# Iniciar servidor dev Next.js
cd landing-next
npm run dev  # Puerto 3000

# Abrir navegador: http://localhost:3000/dashboard
# Verificar que widget renderiza con métricas

# Disparar evento via API
curl -X POST http://localhost:3002/api/v1/carbon/event \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"event_type":"code_generation","lines_generated":10,"language":"rust","tokens_input":100,"tokens_output":200}'

# Verificar dashboard actualiza en tiempo real (sin refresh)

# Ejecutar auditoría de accesibilidad Lighthouse
npm run lighthouse -- --url=http://localhost:3000/dashboard
\\\

### Archivos a Crear/Modificar

- \landing-next/src/components/CarbonDashboardWidget.tsx\ (nuevo)
- \landing-next/src/app/dashboard/page.tsx\ (agregar widget)
- \landing-next/src/lib/api.ts\ (agregar cliente API carbono)

---

## Tarea 6: Gráfico de Desglose por Lenguaje

**ID**: CM-006  
**Título**: Crear gráfico interactivo de desglose por lenguaje  
**Tipo**: Opcional  
**Tiempo Estimado**: 3 horas  
**Prioridad**: P2 (Media)  
**Dependencias**: CM-004  

### Descripción

Construir componente React \LanguageBreakdownChart.tsx\ usando librería Recharts. Mostrar gráfico de barras horizontales de CO2 por lenguaje con tooltips interactivos al hover.

### Criterios de Aceptación

- [ ] Componente creado en \landing-next/src/components/LanguageBreakdownChart.tsx\
- [ ] Obtiene datos de \GET /api/v1/carbon/analytics\
- [ ] Muestra gráfico de barras horizontales (Recharts)
- [ ] Codificado por color según eficiencia: Verde (Rust), Amarillo (JS/TS), Naranja (Python), Rojo (SQL)
- [ ] Hover muestra valor exacto de CO2 y porcentaje
- [ ] Click filtra tabla de eventos a ese lenguaje
- [ ] Lazy loaded (<2s tiempo de carga P75)
- [ ] Responsive mobile

### Comando de Verificación

\\\ash
# Iniciar servidor dev Next.js
npm run dev

# Abrir navegador: http://localhost:3000/dashboard
# Verificar que gráfico renderiza con datos de lenguajes

# Hover sobre barras → verificar tooltips
# Click barra → verificar filtrado de eventos (si existe tabla de eventos)

# Ejecutar auditoría de rendimiento Lighthouse
npm run lighthouse -- --url=http://localhost:3000/dashboard
\\\

### Archivos a Crear/Modificar

- \landing-next/src/components/LanguageBreakdownChart.tsx\ (nuevo)
- \landing-next/src/app/dashboard/page.tsx\ (agregar gráfico)
- \landing-next/package.json\ (agregar dependencia \echarts\)

---

## Tarea 7: Integración de Facturación Stripe

**ID**: CM-007  
**Título**: Implementar facturación mensual con API Stripe  
**Tipo**: Requerida  
**Tiempo Estimado**: 5 horas  
**Prioridad**: P1 (Alta)  
**Dependencias**: CM-004, CM-001  

### Descripción

Crear módulo de servicio Stripe, implementar creación de facturas, manejadores de webhook (paid, failed, refunded) y trabajo cron mensual que llama \ggregate_monthly_carbon()\ y cobra usuarios via Stripe.

### Criterios de Aceptación

- [ ] Servicio creado en \server/services/stripe.ts\
- [ ] Método \createInvoiceItem()\ implementado
- [ ] Método \handleWebhook()\ para eventos Stripe (invoice.paid, invoice.payment_failed)
- [ ] Trabajo cron creado: \server/cron/monthly_billing.ts\
- [ ] Cron corre el 1 de cada mes a las 00:00 UTC
- [ ] Agrega facturación, crea items de factura Stripe
- [ ] Actualiza \carbon_billing.status\ (charged, failed)
- [ ] Lógica de retry: backoff exponencial (1h, 4h, 24h)
- [ ] Notificación por email enviada (PDF factura adjunto)
- [ ] Tests de integración con modo test Stripe

### Comando de Verificación

\\\ash
# Establecer claves modo test Stripe en .env
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...

# Iniciar servidor Express
npm run dev:server

# Disparar cron manualmente (testing)
curl -X POST http://localhost:3002/api/v1/cron/monthly_billing \
  -H "Authorization: Bearer CRON_SECRET"

# Verificar registros de facturación creados
psql ... -c "SELECT * FROM carbon_billing WHERE status = 'charged';"

# Verificar factura Stripe creada
stripe invoices list --limit 5

# Probar webhook (usar CLI Stripe)
stripe listen --forward-to localhost:3002/api/v1/webhooks/stripe
stripe trigger invoice.paid

# Verificar email enviado (revisar logs)
\\\

### Archivos a Crear/Modificar

- \server/services/stripe.ts\ (nuevo)
- \server/cron/monthly_billing.ts\ (nuevo)
- \server/routes/webhooks.ts\ (agregar manejador webhook Stripe)
- \server/services/email.ts\ (agregar plantilla email factura)

---

## Tarea 8: Tests E2E (Playwright)

**ID**: CM-008  
**Título**: Escribir tests end-to-end para flujos de seguimiento de carbono  
**Tipo**: Requerida  
**Tiempo Estimado**: 4 horas  
**Prioridad**: P1 (Alta)  
**Dependencias**: CM-005, CM-006  

### Descripción

Crear tests E2E Playwright cubriendo: (1) Crear evento carbono → verificar actualización dashboard, (2) Ver página facturación → verificar totales, (3) Descargar certificado → verificar PDF.

### Criterios de Aceptación

- [ ] Archivo de test creado en \2e/carbon-tracking.spec.ts\
- [ ] Test 1: Crear evento via API → verificar actualización widget (tiempo real)
- [ ] Test 2: Navegar a página facturación → verificar totales mes coinciden con DB
- [ ] Test 3: Click "Descargar Certificado" → verificar descarga PDF
- [ ] Tests corren en CI (GitHub Actions)
- [ ] Tests pasan en Chrome, Firefox, Safari
- [ ] Tasa de fallas <2% (lógica retry)

### Comando de Verificación

\\\ash
# Instalar Playwright
npx playwright install

# Ejecutar tests E2E
npm run test:e2e -- carbon-tracking

# Ejecutar con UI
npm run test:e2e -- --ui

# Generar reporte
npm run test:e2e -- --reporter=html
\\\

### Archivos a Crear/Modificar

- \2e/carbon-tracking.spec.ts\ (nuevo)
- \playwright.config.ts\ (asegurar que tests carbono incluidos)

---

## Tarea 9: Generación de Prueba Merkle

**ID**: CM-009  
**Título**: Implementar generación de certificado árbol Merkle  
**Tipo**: Requerida  
**Tiempo Estimado**: 3 horas  
**Prioridad**: P1 (Alta)  
**Dependencias**: CM-002, CM-004  

### Descripción

Crear endpoint Express \POST /api/v1/carbon/certificate/generate\ que consulta eventos de un mes, llama \generate_merkle_proof()\ de Rust e inserta en tabla \sg_certificates\.

### Criterios de Aceptación

- [ ] Endpoint creado en \server/routes/carbon.ts\
- [ ] POST /certificate/generate acepta \{ month: "2026-10" }\
- [ ] Consulta todos los \carbon_events\ para usuario + mes
- [ ] Llama Rust sidecar: \POST /carbon/merkle_proof\
- [ ] Inserta registro \sg_certificates\ con merkle_root
- [ ] Devuelve ID certificado y merkle_root (hex)
- [ ] Opcionalmente publica en Polygon (si usuario habilitó)
- [ ] Test de integración pasa

### Comando de Verificación

\\\ash
# Iniciar servidores
npm run dev:server
cargo run --bin byebut-sidecar

# Generar certificado
curl -X POST http://localhost:3002/api/v1/carbon/certificate/generate \
  -H "Authorization: Bearer TU_JWT" \
  -H "Content-Type: application/json" \
  -d '{"month": "2026-10"}'

# Esperado: 201 Created con certificate_id, merkle_root

# Verificar en DB
psql ... -c "SELECT * FROM esg_certificates WHERE user_id = 'USER_UUID';"

# Verificar merkle_root es 32 bytes
psql ... -c "SELECT length(merkle_root) FROM esg_certificates;"
# Esperado: 32
\\\

### Archivos a Crear/Modificar

- \server/routes/carbon.ts\ (agregar POST /certificate/generate)
- \server/services/blockchain.ts\ (opcional: publicación Polygon)

---

## Tarea 10: Generación de PDF Certificado

**ID**: CM-010  
**Título**: Generar certificados PDF descargables con código QR  
**Tipo**: Opcional  
**Tiempo Estimado**: 4 horas  
**Prioridad**: P2 (Media)  
**Dependencias**: CM-009  

### Descripción

Crear endpoint Express \GET /api/v1/carbon/certificate/download/:id\ que genera PDF certificado con merkle_root, código QR (enlazando a explorador blockchain) y firma ECDSA ByeBut.

### Criterios de Aceptación

- [ ] Endpoint creado en \server/routes/carbon.ts\
- [ ] GET /certificate/download/:id devuelve archivo PDF
- [ ] PDF incluye: merkle_root (hex), total CO2, conteo eventos, período
- [ ] Código QR enlaza a explorador Polygon (si publicado)
- [ ] Logo y membrete ByeBut
- [ ] Firma ECDSA (secp256k1) al pie
- [ ] PDF es válido (abre en Adobe Reader)
- [ ] Test de integración pasa

### Comando de Verificación

\\\ash
# Descargar certificado
curl -X GET http://localhost:3002/api/v1/carbon/certificate/download/CERT_UUID \
  -H "Authorization: Bearer TU_JWT" \
  --output certificate.pdf

# Verificar PDF es válido
file certificate.pdf
# Esperado: PDF document, version 1.4

# Abrir en navegador
open certificate.pdf  # macOS
start certificate.pdf  # Windows
xdg-open certificate.pdf  # Linux
\\\

### Archivos a Crear/Modificar

- \server/routes/carbon.ts\ (agregar GET /certificate/download/:id)
- \server/services/pdf.ts\ (generación PDF con PDFKit)
- \server/assets/byebut-logo.png\ (logo para membrete)

---

## Tarea 11: Despliegue a Producción

**ID**: CM-011  
**Título**: Desplegar Carbon Model Tier 1 a producción (Railway + Vercel)  
**Tipo**: Requerida  
**Tiempo Estimado**: 3 horas  
**Prioridad**: P0 (Bloqueante)  
**Dependencias**: CM-008, CM-010  

### Descripción

Desplegar backend Express a Railway, Rust sidecar a Railway, frontend Next.js a Vercel. Ejecutar migraciones de base de datos en Supabase producción. Configurar webhooks Stripe producción. Configurar monitoreo y alertas.

### Criterios de Aceptación

- [ ] Express desplegado a Railway (ambiente producción)
- [ ] Rust sidecar desplegado a Railway (ambiente producción)
- [ ] Next.js desplegado a Vercel (conectado a APIs producción)
- [ ] Migración base de datos aplicada a Supabase producción
- [ ] Webhook Stripe producción configurado
- [ ] Variables de entorno establecidas (claves producción)
- [ ] Tests smoke pasan en producción
- [ ] Dashboards monitoreo activos (Grafana)
- [ ] Alertas PagerDuty configuradas
- [ ] Plan de rollback documentado

### Comando de Verificación

\\\ash
# Desplegar Express + Rust a Railway
railway up --service express-backend
railway up --service rust-sidecar

# Desplegar Next.js a Vercel
vercel --prod

# Ejecutar migraciones en producción
npx supabase db push --db-url=postgresql://postgres:PASSWORD@db.bcnlkieshcjseyyqnrwx.supabase.co:5432/postgres

# Test smoke API producción
curl -X POST https://api.byebut.com/api/v1/carbon/event \
  -H "Authorization: Bearer PROD_JWT" \
  -H "Content-Type: application/json" \
  -d '{"event_type":"code_generation","lines_generated":10,"language":"rust","tokens_input":100,"tokens_output":200}'

# Esperado: 201 Created

# Verificar dashboard carga
curl -I https://byebut.com/dashboard
# Esperado: 200 OK

# Revisar métricas Grafana
open https://grafana.byebut.com/d/carbon-model
\\\

### Archivos a Crear/Modificar

- \.github/workflows/deploy-production.yml\ (pipeline CI/CD)
- \ailway.json\ (configuración despliegue Railway)
- \docs/DEPLOYMENT.md\ (runbook despliegue)

---

## Resumen

**Total Tareas**: 11  
**Tareas Requeridas**: 9  
**Tareas Opcionales**: 2  
**Tiempo Total Estimado**: 40 horas (2 semanas, 1 desarrollador)  

**Ruta Crítica**:  
CM-001 → CM-002 → CM-003 → CM-004 → CM-007 → CM-011  
(~22 horas)

**Paralelizables**:  
CM-005 (Widget Dashboard) + CM-006 (Gráfico Lenguajes) pueden correr en paralelo con CM-007 (Stripe)  

---

## Criterios de Aceptación para Completitud de Funcionalidad

- [ ] Todas las 9 tareas requeridas completadas
- [ ] Cobertura tests unitarios: >80% (Rust), >70% (TypeScript)
- [ ] Tests de integración: Todos pasan
- [ ] Tests E2E: Todos pasan (Playwright)
- [ ] Rendimiento: Cálculo carbono <10ms P99, API <200ms P95
- [ ] Seguridad: No vulnerabilidades críticas (scan Snyk)
- [ ] Accesibilidad: Cumplimiento WCAG AA (auditoría Lighthouse)
- [ ] Documentación: Referencia API publicada, guía de usuario escrita
- [ ] Despliegue: Producción live con tests smoke pasando
- [ ] Monitoreo: Dashboards Grafana activos, alertas PagerDuty configuradas

---

**Próximos Pasos**:  
1. Asignar tareas a desarrolladores  
2. Crear issues GitHub para cada tarea  
3. Configurar tablero de proyecto (Kanban)  
4. Comenzar Sprint 1 (Semana 1: Tareas 1-3)

