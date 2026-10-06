# Implementation Plan: Intelligent Automation System

## Overview

Este plan descompone el Intelligent Automation System (IAS) en tareas atómicas ejecutables, priorizadas por dependencias técnicas. El sistema permite automatización determinística de políticas de seguridad en respuesta a eventos externos (CVEs, advisories) sin usar LLMs.

**Arquitectura:** Express.js backend integrado al monorepo ByeBut existente  
**Stack:** TypeScript, Supabase Postgres, Redis (opcional), Zod validation  
**Scope:** 5 componentes principales + APIs REST + schema DB + testing

## Tasks

### Epic 1: Database Schema & Infrastructure (Foundation)

- [ ] 1.1 Crear tablas de base de datos y políticas RLS
  - Crear migration `supabase/migrations/20260109000000_intelligent_automation_system.sql`
  - Implementar tablas: `security_events`, `automation_rules`, `automation_audit`, `automation_audit_archive`
  - Configurar índices de performance: `idx_security_events_processed`, `idx_automation_rules_active_user`, `idx_automation_audit_user_time`
  - Implementar políticas RLS para `automation_rules` y `automation_audit` (user_id isolation)
  - Configurar pg_cron job para archivo automático de logs >365 días
  - **Acceptance:** Ejecutar migration sin errores, verificar con `\d security_events` en psql
  - **Complejidad:** LARGE
  - **Prioridad:** P0 (bloqueante para todo lo demás)
  - _Requirements: 11.1, 11.2, 11.3, 5.3_

- [ ] 1.2 Crear tipos TypeScript y esquemas Zod de validación
  - Definir interfaces: `SecurityEvent`, `AutomationRule`, `RuleCondition`, `RuleAction`, `PolicyDiff`, `AuditEntry`
  - Crear esquemas Zod: `RuleConditionSchema`, `RuleActionSchema`, `AutomationRuleSchema`, `DeviceMetadataSchema`
  - Agregar tipos a `server/types/automation.ts`
  - **Acceptance:** `npm run type-check` pasa sin errores en módulo automation
  - **Complejidad:** MEDIUM
  - **Prioridad:** P0 (necesario para todos los servicios)
  - _Requirements: 11.6, 4.2, 3.6_

- [ ] 1.3 Crear migration de rollback y scripts de deployment
  - Crear `supabase/migrations/20260109000000_intelligent_automation_system_rollback.sql`
  - Script debe hacer DROP TABLE en orden correcto (dependencias CASCADE)
  - Documentar procedimiento de rollback en `docs/automation/DEPLOYMENT.md`
  - **Acceptance:** Ejecutar rollback, verificar que tablas fueron eliminadas, re-aplicar migration exitosamente
  - **Complejidad:** SMALL
  - **Prioridad:** P1
  - _Requirements: 11.1, TC-4_

- [ ] 1.4 Checkpoint - Validar schema y tipos base
  - Ensure all tests pass, ask the user if questions arise.

### Epic 2: Event_Collector Component

- [ ] 2.1 Implementar servicio base de Event_Collector
  - Crear `server/services/automation/eventCollector.ts`
  - Implementar clase `EventCollector` con métodos: `pollFeeds()`, `handleWebhook()`, `isDuplicate()`, `storeEvent()`
  - Parsear variable de entorno `AUTOMATION_FEEDS_CONFIG` (JSON array de `FeedConfig`)
  - Default a array vacío si variable no está configurada
  - **Acceptance:** Instanciar `EventCollector`, llamar `pollFeeds()` con feeds=[] sin errores
  - **Complejidad:** MEDIUM
  - **Prioridad:** P0
  - _Requirements: 1.1, 1.3, 11.4_

- [ ] 2.2 Implementar polling de RSS feeds
  - Integrar librería `rss-parser` para parseo de XML
  - Implementar método `pollFeeds()` con iteración sobre feeds configurados
  - Agregar node-cron scheduler (intervalo 5min por feed)
  - Manejo de errores: feed unreachable >15min → log warning, continue
  - **Acceptance:** Configurar feed de prueba (NVD RSS mock), verificar que eventos se insertan en `security_events` cada 5min
  - **Complejidad:** MEDIUM
  - **Prioridad:** P1
  - _Requirements: 1.1, 1.4_

- [ ] 2.3 Implementar receptor de webhooks
  - Crear ruta `POST /automation/webhook` en `server/routes/automation/webhook.ts`
  - Validar payload con esquema Zod genérico
  - Llamar a `EventCollector.handleWebhook()` para procesamiento
  - Responder en <2 segundos (requirement 1.2)
  - Manejo de errores: invalid payload → 400, DB failure → 500 + log
  - **Acceptance:** `curl -X POST /automation/webhook -d '{"source":"test","type":"CVE","payload":{}}' -H "Content-Type: application/json"` → 200 OK, evento en DB
  - **Complejidad:** MEDIUM
  - **Prioridad:** P1
  - _Requirements: 1.2, 1.3_

- [ ] 2.4 Implementar lógica de deduplicación
  - Método `isDuplicate()` consulta `security_events` con filtro: `source + source_identifier + received_at (24h window)`
  - Usar índice `idx_security_events_dedup` para performance
  - Si duplicado detectado, skip insert y log info message
  - **Acceptance:** Insertar mismo evento 2 veces en <24h, verificar que solo existe 1 row en DB
  - **Complejidad:** SMALL
  - **Prioridad:** P2
  - _Requirements: 1.6_

- [ ]* 2.5 Escribir tests unitarios para Event_Collector
  - Test: `pollFeeds()` con feed mock exitoso → evento insertado
  - Test: `pollFeeds()` con feed down → warning loggeado, no crash
  - Test: `handleWebhook()` con payload válido → evento insertado en <2s
  - Test: `isDuplicate()` con evento existente → return true
  - Coverage target: >80% en `eventCollector.ts`
  - **Complejidad:** MEDIUM
  - _Requirements: 13.1, 13.4_

### Epic 3: Pattern_Matcher Component

- [ ] 3.1 Implementar motor de evaluación de reglas
  - Crear `server/services/automation/patternMatcher.ts`
  - Implementar clase `PatternMatcher` con métodos: `evaluateEvent()`, `matchesCondition()`, `executeMatchedRules()`
  - Método `evaluateEvent()` carga todas las reglas activas ordenadas por `created_at ASC`
  - Evaluar cada regla contra el evento, acumular matches
  - **Acceptance:** Crear regla de prueba, insertar evento que match, verificar que `evaluateEvent()` retorna MatchResult
  - **Complejidad:** LARGE
  - **Prioridad:** P0
  - _Requirements: 2.1, 2.3, 2.6_

- [ ] 3.2 Implementar operadores de matching (equals, contains, regex, gte, lte)
  - Método `matchesCondition()` implementa switch con 5 casos de operador
  - Extraer campo de `SecurityEvent.payload` usando dot notation (ej: `payload.cve_id`)
  - Soporte para regex con `new RegExp()`, catch errors de regex inválido
  - **Acceptance:** Test con cada operador → equals: true, contains: true, regex: true, gte: true, lte: true
  - **Complejidad:** MEDIUM
  - **Prioridad:** P0
  - _Requirements: 2.2, 2.4, 12.2_

- [ ] 3.3 Implementar ejecución secuencial de múltiples reglas
  - Si múltiples reglas match, ejecutar todas en orden (timestamp ASC)
  - Llamar a `automationEngine.execute()` para cada match
  - No detener ejecución si una regla falla (error handling aislado)
  - Marcar evento como `processed=true` solo después de procesar todas las reglas
  - **Acceptance:** Crear 3 reglas que match mismo evento, verificar que las 3 ejecutan en orden correcto (audit_log)
  - **Complejidad:** MEDIUM
  - **Prioridad:** P1
  - _Requirements: 2.3, 2.5_

- [ ]* 3.4 Escribir tests unitarios para Pattern_Matcher
  - Test: Regla con `equals` operator → match correcto
  - Test: Regla con regex válido → match correcto
  - Test: Regla con regex inválido → skip rule, log error, continue
  - Test: Múltiples reglas match → todas ejecutan en orden
  - Test: Ninguna regla match → evento marcado processed, no actions
  - Coverage target: >80% en `patternMatcher.ts`
  - **Complejidad:** MEDIUM
  - _Requirements: 13.1, 13.4_

- [ ] 3.5 Checkpoint - Validar pipeline Event → Pattern Match
  - Ensure all tests pass, ask the user if questions arise.

### Epic 4: Automation_Engine Component

- [ ] 4.1 Implementar selección de dispositivos afectados
  - Crear `server/services/automation/automationEngine.ts`
  - Implementar método `selectAffectedDevices()` que consulta `devices_unified`
  - Filtros: `user_id`, `device_type[]` (si target_devices no es 'all')
  - Soporte para scope: `all`, `children_only`, array de device_types
  - **Acceptance:** Crear regla con target `children_only`, verificar que solo devices con role='child' se seleccionan
  - **Complejidad:** MEDIUM
  - **Prioridad:** P0
  - _Requirements: 3.1_

- [ ] 4.2 Implementar aplicación de acciones sobre metadata JSONB
  - Implementar función `applyAction()` con switch sobre `RuleAction.type`
  - Soportar acciones: `block_app`, `enable_filter`, `set_time_limit`, `trigger_alert`
  - Operaciones sobre `DeviceMetadata`: append a arrays, set valores, merge objets
  - No mutar objeto original (usar spread operator)
  - **Acceptance:** Aplicar action `block_app` con app="chrome.exe", verificar que metadata.blocked_apps incluye "chrome.exe"
  - **Complejidad:** MEDIUM
  - **Prioridad:** P0
  - _Requirements: 3.2, 3.3_

- [ ] 4.3 Implementar actualización de políticas con validación Zod
  - Método `updateDevicePolicy()` aplica action, valida con `DeviceMetadataSchema.safeParse()`
  - Si validación falla, rollback transaction y throw error
  - Usar PostgreSQL advisory lock (`pg_advisory_lock`) para prevenir race conditions
  - Capturar estado before/after para PolicyDiff
  - **Acceptance:** Intentar aplicar policy inválida (ej: blocked_apps no es array), verificar que transaction rollback y error es loggeado
  - **Complejidad:** LARGE
  - **Prioridad:** P0
  - _Requirements: 3.6, 8.1, 8.5_

- [ ] 4.4 Implementar cola de Redis para dispositivos offline
  - Detectar si dispositivo está online: `last_heartbeat` dentro de últimos 5min
  - Si offline: `redis.lpush('policy_queue:{device_id}', JSON.stringify(action))` + TTL 7 días
  - Si online: UPDATE directo a `devices_unified.metadata`
  - **Acceptance:** Simular device offline (last_heartbeat=1 semana atrás), aplicar policy, verificar que cambio está en Redis queue
  - **Complejidad:** MEDIUM
  - **Prioridad:** P1
  - _Requirements: 3.4, 3.5_

- [ ] 4.5 Implementar entrega de políticas en heartbeat
  - Modificar ruta existente `POST /devices/heartbeat` para consultar Redis queue
  - `redis.lpop('policy_queue:{device_id}')` al recibir heartbeat
  - Incluir policies en JSON response del heartbeat
  - Limpiar queue después de entrega exitosa
  - **Acceptance:** Enviar heartbeat de device con policy en queue, verificar que response incluye policy y queue está vacía
  - **Complejidad:** MEDIUM
  - **Prioridad:** P1
  - _Requirements: 3.5_

- [ ] 4.6 Implementar ejecución batch con concurrency limit
  - Método `executeBatch()` divide dispositivos en lotes de 10
  - Usar `Promise.all()` para procesamiento paralelo dentro de cada batch
  - Agregar timeout de 10s para operaciones batch de 50 devices
  - **Acceptance:** Ejecutar policy change sobre 50 devices de prueba, verificar que completa en <10s
  - **Complejidad:** MEDIUM
  - **Prioridad:** P2
  - _Requirements: 3.7, 7.5_

- [ ]* 4.7 Escribir tests de integración para Automation_Engine
  - Test: Device online → UPDATE directo a DB
  - Test: Device offline → policy en Redis queue con TTL correcto
  - Test: Policy validation failure → rollback + error log
  - Test: Batch de 50 devices → <10s execution time
  - Test: Advisory lock previene concurrent updates
  - Coverage target: >80% en `automationEngine.ts`
  - **Complejidad:** LARGE
  - _Requirements: 13.2, 13.4_

### Epic 5: Audit_Logger Component

- [ ] 5.1 Implementar logging de ejecuciones exitosas
  - Crear `server/services/automation/auditLogger.ts`
  - Implementar método `logExecution()` que inserta en `automation_audit`
  - Capturar: execution_id, user_id, rule_id, event_id, device_ids[], policy_diff, success=true
  - Garantizar write <100ms (requirement 5.6)
  - **Acceptance:** Ejecutar automation, verificar que audit entry existe en DB con todos los campos requeridos
  - **Complejidad:** MEDIUM
  - **Prioridad:** P0
  - _Requirements: 5.1, 5.2, 5.6_

- [ ] 5.2 Implementar logging de fallos con stack traces
  - Implementar método `logFailure()` con campos: error_message, stack_trace
  - Integrar con Winston/Pino logger existente para structured logging
  - Tag con severity CRITICAL si automation falló
  - **Acceptance:** Forzar error en automation (ej: DB down), verificar que audit_log contiene error_message y stack_trace
  - **Complejidad:** SMALL
  - **Prioridad:** P1
  - _Requirements: 5.4, 12.3_

- [ ] 5.3 Implementar query API para audit history
  - Método `queryAuditLog()` con filtros: user_id, date_range, rule_id, success
  - Aplicar RLS automático via Supabase policies
  - Soporte para paginación (limit/offset)
  - **Acceptance:** Query audit logs como user A, verificar que solo se retornan entries donde user_id=A
  - **Complejidad:** MEDIUM
  - **Prioridad:** P1
  - _Requirements: 5.5, 9.3_

- [ ]* 5.4 Escribir tests unitarios para Audit_Logger
  - Test: `logExecution()` completa en <100ms
  - Test: `logFailure()` incluye stack trace completo
  - Test: `queryAuditLog()` respeta RLS (user isolation)
  - Coverage target: >80% en `auditLogger.ts`
  - **Complejidad:** MEDIUM
  - _Requirements: 13.4_

### Epic 6: Training_Module (CRUD APIs)

- [ ] 6.1 Implementar endpoint POST /automation/rules (creación)
  - Crear `server/routes/automation/rules.ts`
  - Endpoint requiere JWT auth (middleware `authenticateJWT`)
  - Validar request body con `AutomationRuleSchema`
  - Insertar en `automation_rules` con user_id de JWT, active=false por default
  - Retornar rule_id y version=1
  - **Acceptance:** `curl -X POST /automation/rules -H "Authorization: Bearer <jwt>" -d '<valid_rule>' → 201 + rule_id`
  - **Complejidad:** MEDIUM
  - **Prioridad:** P0
  - _Requirements: 4.1, 4.2, 9.1, 9.2_

- [ ] 6.2 Implementar endpoints GET /automation/rules (list) y GET /automation/rules/:id (detail)
  - Endpoint list con query params: ?active=true&page=1&limit=20
  - Aplicar filtro WHERE user_id = JWT.user_id (RLS enforcement)
  - Endpoint detail verifica ownership antes de retornar
  - **Acceptance:** GET /automation/rules → retorna solo rules del user autenticado, paginación funcional
  - **Complejidad:** SMALL
  - **Prioridad:** P1
  - _Requirements: 4.3, 9.2_

- [ ] 6.3 Implementar endpoint PATCH /automation/rules/:id (update)
  - Verificar ownership (user_id de JWT == user_id de rule)
  - Soportar partial updates (Partial<AutomationRule>)
  - Incrementar version number en cada update
  - Si active cambia de false → true, log evento de activación
  - **Acceptance:** PATCH /automation/rules/:id con {"active":true} → version incrementa, rule se activa
  - **Complejidad:** MEDIUM
  - **Prioridad:** P1
  - _Requirements: 4.6, 4.7, 9.2_

- [ ] 6.4 Implementar endpoint DELETE /automation/rules/:id (soft delete)
  - Set deleted_at = NOW() en vez de borrar row
  - Preservar audit history (FK constraints NO CASCADE en delete)
  - Excluir de Pattern_Matcher evaluation después de soft delete
  - **Acceptance:** DELETE /automation/rules/:id → rule no aparece en GET list, audit history persiste
  - **Complejidad:** SMALL
  - **Prioridad:** P2
  - _Requirements: 4.6, 5.1_

- [ ] 6.5 Implementar endpoint POST /automation/simulate (dry-run)
  - Recibir rule_id + test_event payload
  - Ejecutar `patternMatcher.matchesCondition()` sin persistir
  - Ejecutar `automationEngine.selectAffectedDevices()` read-only
  - Retornar: matched (bool), affected_devices (count), proposed_changes (PolicyDiff[])
  - **Acceptance:** Simular rule con test event → retorna devices afectados y cambios propuestos, sin modificar DB
  - **Complejidad:** LARGE
  - **Prioridad:** P0
  - _Requirements: 4.4, 4.5_

- [ ]* 6.6 Escribir tests de API para Training_Module
  - Test: POST /automation/rules con payload inválido → 400 + Zod errors
  - Test: POST /automation/rules sin JWT → 401
  - Test: GET /automation/rules filtra por user_id correctamente
  - Test: PATCH /automation/rules/:id de otro user → 403
  - Test: POST /automation/simulate retorna cambios sin persistir
  - Coverage target: >80% en `rules.ts`
  - **Complejidad:** LARGE
  - _Requirements: 13.3, 13.4_

### Epic 7: Dashboard_Service (Metrics & Monitoring)

- [ ] 7.1 Implementar endpoint GET /automation/stats con Redis caching
  - Crear `server/routes/automation/dashboard.ts`
  - Método `getStats()` con cache key `automation:stats:{user_id}`
  - TTL de 60 segundos en cache
  - Métricas: total_events_processed, total_rules_triggered, total_devices_updated, last_24h_activity
  - **Acceptance:** GET /automation/stats → primera llamada <200ms (cache miss), segunda <10ms (cache hit)
  - **Complejidad:** MEDIUM
  - **Prioridad:** P1
  - _Requirements: 6.1, 6.5_

- [ ] 7.2 Implementar endpoint GET /automation/recent (últimas ejecuciones)
  - Query con paginación: ?page=1&limit=20
  - Ordenar por executed_at DESC
  - Aplicar RLS filter WHERE user_id = JWT.user_id
  - **Acceptance:** GET /automation/recent → retorna últimas 20 executions del user, orden cronológico inverso
  - **Complejidad:** SMALL
  - **Prioridad:** P1
  - _Requirements: 6.2_

- [ ] 7.3 Implementar endpoint GET /automation/audit/:executionId (detalle completo)
  - Join con `security_events` y `automation_rules` para payload completo
  - Verificar ownership (execution debe pertenecer al user autenticado)
  - Retornar: AuditEntry + event_payload + rule_definition
  - **Acceptance:** GET /automation/audit/:id → retorna audit entry con payloads completos, 403 si no es owner
  - **Complejidad:** MEDIUM
  - **Prioridad:** P2
  - _Requirements: 6.3, 9.3_

- [ ] 7.4 Implementar graceful degradation si Redis no disponible
  - Si Redis.get() falla, continuar sin cache (compute stats directo de DB)
  - Log warning: "Redis unavailable, stats computed from DB"
  - No fallar request por Redis down
  - **Acceptance:** Detener Redis, llamar GET /automation/stats → retorna stats correctos con warning en logs
  - **Complejidad:** SMALL
  - **Prioridad:** P2
  - _Requirements: 12.6_

- [ ]* 7.5 Escribir tests de API para Dashboard_Service
  - Test: GET /automation/stats cache hit vs miss timing
  - Test: GET /automation/recent paginación funcional
  - Test: GET /automation/audit/:id ownership verification
  - Test: Stats endpoint con Redis down → graceful degradation
  - Coverage target: >80% en `dashboard.ts`
  - **Complejidad:** MEDIUM
  - _Requirements: 13.4_

### Epic 8: Integration & Wiring

- [ ] 8.1 Montar rutas de automation en Express app principal
  - Editar `server/index.ts` para importar automation routes
  - Montar en `/automation/*` con middleware `authenticateJWT`
  - Excepción: `/automation/webhook` NO requiere JWT (HMAC validation)
  - Verificar que puerto 3002 ya está en uso (no crear nuevo proceso)
  - **Acceptance:** `curl http://localhost:3002/automation/health` → 200 OK
  - **Complejidad:** SMALL
  - **Prioridad:** P0
  - _Requirements: 10.1, 10.7_

- [ ] 8.2 Integrar Event_Collector con node-cron scheduler
  - Inicializar node-cron en `server/index.ts` startup
  - Agregar job: `cron.schedule('*/5 * * * *', () => eventCollector.pollFeeds())`
  - Log startup message: "Automation Event_Collector initialized, polling every 5min"
  - **Acceptance:** Iniciar server, verificar que logs muestran polling cada 5min
  - **Complejidad:** SMALL
  - **Prioridad:** P1
  - _Requirements: 1.1, 10.1_

- [ ] 8.3 Configurar database trigger para auto-evaluación de eventos
  - Crear trigger PostgreSQL: `AFTER INSERT ON security_events → NOTIFY automation_channel`
  - Implementar listener en Node.js: `pg.on('notification', handleNewEvent)`
  - Llamar a `patternMatcher.evaluateEvent()` en handler
  - **Acceptance:** Insertar evento manualmente en DB, verificar que Pattern_Matcher evalúa automáticamente (sin polling)
  - **Complejidad:** MEDIUM
  - **Prioridad:** P2
  - _Requirements: 2.1, 10.2_

- [ ] 8.4 Agregar variables de entorno a .env.example
  - Documentar: `AUTOMATION_FEEDS_CONFIG` (JSON array), formato de ejemplo
  - Documentar: `REDIS_URL` (opcional, fallback a sync mode)
  - Actualizar `.env.example` en raíz del repo
  - **Acceptance:** Verificar que .env.example tiene entries correctos con comentarios descriptivos
  - **Complejidad:** SMALL
  - **Prioridad:** P1
  - _Requirements: 10.6, TC-5_

- [ ] 8.5 Implementar endpoint GET /automation/health (health check)
  - Verificar conectividad a Postgres: `SELECT 1`
  - Verificar conectividad a Redis (si configurado): `PING`
  - Retornar 200 con JSON: `{status:"healthy", database:"ok", redis:"ok"|"unavailable"}`
  - Retornar 503 si Postgres no responde
  - **Acceptance:** GET /automation/health con DB+Redis up → 200, con DB down → 503
  - **Complejidad:** SMALL
  - **Prioridad:** P1
  - _Requirements: 11.5_

- [ ] 8.6 Checkpoint - Verificar integración end-to-end
  - Ensure all tests pass, ask the user if questions arise.

### Epic 9: Testing & Quality Assurance

- [ ] 9.1 Crear fixtures de test events
  - Archivo `server/tests/fixtures/security_events.json` con 10 eventos de ejemplo
  - Incluir variedad: NVD CVE, CERT advisory, GitHub advisory
  - Cubrir diferentes severities y software targets (Chrome, TikTok, Windows)
  - **Acceptance:** Cargar fixtures en tests, validar que parsean correctamente
  - **Complejidad:** SMALL
  - **Prioridad:** P1
  - _Requirements: 13.5_

- [ ] 9.2 Implementar smoke test suite end-to-end
  - Script: `server/tests/smoke/automation.test.ts`
  - Flujo: ingest event → create rule → match pattern → update device → verify audit log
  - Usar fixtures de 9.1 para eventos de prueba
  - Limpiar DB después de cada test (teardown)
  - **Acceptance:** `npm test -- smoke/automation` → all tests pass en <30s
  - **Complejidad:** LARGE
  - **Prioridad:** P0
  - _Requirements: 13.6_

- [ ] 9.3 Verificar code coverage >80% en todos los módulos
  - Ejecutar `npm run test:coverage`
  - Validar cobertura en: eventCollector, patternMatcher, automationEngine, auditLogger, rules, dashboard
  - Si <80%, agregar tests adicionales para casos edge
  - **Acceptance:** Coverage report muestra ≥80% en todos los archivos de automation/
  - **Complejidad:** MEDIUM
  - **Prioridad:** P1
  - _Requirements: 13.4_

- [ ]* 9.4 Implementar tests de carga (opcional, para NFR-1)
  - Usar `artillery` o `k6` para simular 100 eventos concurrentes
  - Medir latencia de Pattern_Matcher (<5s según requirement 7.1)
  - Validar throughput de 500 evaluations/sec (requirement 7.2)
  - **Acceptance:** Test de carga no excede targets de performance
  - **Complejidad:** LARGE
  - _Requirements: 7.1, 7.2, NFR-1_

- [ ] 9.5 Checkpoint - Todos los tests pasan y coverage alcanzado
  - Ensure all tests pass, ask the user if questions arise.

### Epic 10: Documentation & Deployment

- [ ] 10.1 Crear API Reference documentation
  - Documento `docs/automation/API_REFERENCE.md` con todos los endpoints
  - Incluir: método, path, auth requirements, request/response schemas, error codes
  - Ejemplos con curl para cada endpoint
  - **Acceptance:** Developer puede seguir doc para hacer request exitoso a cada endpoint
  - **Complejidad:** MEDIUM
  - **Prioridad:** P2
  - _Requirements: Acceptance Criteria 10_

- [ ] 10.2 Crear Rule Syntax Guide
  - Documento `docs/automation/RULE_SYNTAX.md` explicando:
    - Formato de RuleCondition (fields, operators, values)
    - Formato de RuleAction (types, target_devices, parameters)
    - Ejemplos de reglas comunes (block app, enable filter, set time limit)
  - **Acceptance:** Usuario no-técnico puede crear regla siguiendo guide
  - **Complejidad:** SMALL
  - **Prioridad:** P2
  - _Requirements: Acceptance Criteria 10_

- [ ] 10.3 Crear Deployment Runbook
  - Documento `docs/automation/DEPLOYMENT.md` con steps:
    1. Backup de DB antes de migration
    2. Ejecutar migration en staging primero
    3. Verificar health check
    4. Deploy backend con feature flag OFF
    5. Activar feature flag gradualmente
  - Incluir rollback procedure
  - **Acceptance:** Ops engineer puede deployar a producción siguiendo runbook sin preguntas
  - **Complejidad:** MEDIUM
  - **Prioridad:** P1
  - _Requirements: 11.1, Acceptance Criteria 10_

- [ ] 10.4 Crear Troubleshooting Guide
  - Documento `docs/automation/TROUBLESHOOTING.md` con FAQs:
    - Event no se procesa → verificar `processed=false`, logs de Pattern_Matcher
    - Policy no se aplica → verificar Redis queue, device heartbeat reciente
    - Performance degradation → verificar índices DB, Redis memory
  - Incluir queries útiles de debugging
  - **Acceptance:** Support engineer puede diagnosticar issues comunes en <5min
  - **Complejidad:** SMALL
  - **Prioridad:** P2
  - _Requirements: 12.1, 12.3, Acceptance Criteria 10_

- [ ] 10.5 Actualizar README principal del repo
  - Agregar sección "Intelligent Automation System" con overview breve
  - Link a docs detallados en `docs/automation/`
  - Mencionar requisitos: Node.js 18+, PostgreSQL 14+, Redis (opcional)
  - **Acceptance:** Developer nuevo entiende qué es IAS leyendo README
  - **Complejidad:** SMALL
  - **Prioridad:** P2
  - _Requirements: TC-5_

- [ ] 10.6 Final checkpoint - Sistema completo y documentado
  - Ensure all tests pass, ask the user if questions arise.

## Notes

### Orden de Implementación Recomendado

1. **Primero:** Epic 1 (DB schema) - bloqueante para todo
2. **Segundo:** Epics 2-5 en paralelo (componentes independientes):
   - Event_Collector (Epic 2)
   - Pattern_Matcher (Epic 3)
   - Automation_Engine (Epic 4)
   - Audit_Logger (Epic 5)
3. **Tercero:** Epic 6 (Training_Module APIs) - requiere componentes base
4. **Cuarto:** Epic 7 (Dashboard_Service) - consume audit logs
5. **Quinto:** Epic 8 (Integration) - wire todo junto
6. **Sexto:** Epic 9 (Testing) - validación completa
7. **Último:** Epic 10 (Documentación) - preparar para deployment

### Tareas Opcionales (marcadas con *)

Las tareas marcadas con `*` son opcionales y pueden ser omitidas para MVP más rápido:

- Tests unitarios individuales (se pueden reemplazar con smoke tests)
- Tests de carga (requeridos solo si NFR-1 es crítico)
- Algunas features de monitoring avanzado

Sin embargo, **NO se recomienda omitir** los tests de integración (Epic 9.2) ni el smoke test suite.

### Acceptance Criteria Verificables

Cada tarea incluye acceptance criteria ejecutable:

- **Comandos SQL:** Verificar schema con `\d table_name`
- **Comandos curl:** Probar endpoints REST
- **Comandos npm:** `npm run type-check`, `npm test`, `npm run test:coverage`
- **Queries DB:** Verificar datos con SELECT statements específicos
- **Logs:** Buscar mensajes específicos en output del server

### Complejidad Estimada

- **SMALL:** <2 horas (1-2 archivos, lógica simple)
- **MEDIUM:** 2-4 horas (múltiples archivos, lógica moderada)
- **LARGE:** 4-8 horas (arquitectura compleja, múltiples integraciones)

### Prioridades

- **P0:** Bloqueante - debe completarse antes que dependientes
- **P1:** Alta - core functionality
- **P2:** Media - nice-to-have, puede ser post-MVP

### Requirements Coverage

Cada tarea mapea explícitamente a requisitos del `requirements.md` para trazabilidad completa.

## Task Dependency Graph

```json
{
  "waves": [
    {
      "id": 0,
      "tasks": ["1.1", "1.2"]
    },
    {
      "id": 1,
      "tasks": ["1.3", "2.1", "9.1"]
    },
    {
      "id": 2,
      "tasks": ["2.2", "2.3", "2.4", "3.1", "3.2", "4.1", "4.2", "5.1", "5.2"]
    },
    {
      "id": 3,
      "tasks": ["2.5", "3.3", "3.4", "4.3", "4.4", "5.3", "5.4", "6.1", "6.2"]
    },
    {
      "id": 4,
      "tasks": ["4.5", "4.6", "4.7", "6.3", "6.4", "6.5", "7.1", "7.2", "8.1", "8.2", "8.4"]
    },
    {
      "id": 5,
      "tasks": ["6.6", "7.3", "7.4", "7.5", "8.3", "8.5"]
    },
    {
      "id": 6,
      "tasks": ["9.2", "9.3", "9.4"]
    },
    {
      "id": 7,
      "tasks": ["10.1", "10.2", "10.3", "10.4", "10.5"]
    }
  ]
}
```

---

**Documento generado:** 2026-01-09  
**Spec ID:** e3b2492c-829f-4e56-bb92-8b4fcae79e99  
**Workflow:** fast-task  
**Total tasks:** 70 (48 required + 22 optional)
