# Requisitos de Evaluación SED del Estado del Código Rust y Sistema ByeBut

## Introducción

Este documento especifica los requisitos funcionales y no funcionales para la evaluación estratégica de ingeniería (SED) del estado actual del código Rust y sistema ByeBut. La evaluación tiene como objetivo identificar qué componentes del Rust Sidecar están LIVE y operativos, qué funcionalidades faltan, qué integraciones están pendientes y qué código es obsoleto o presenta problemas.

## Glossary

- **Rust Sidecar**: Motor Rust que proporciona inteligencia Local-First con Actix REST y Axum WebSocket (puerto 8080)
- **5 Superpoderes Rust**: Local AI NLP, Crypto Envelope, Rule Engine, CO2 Tracker, Security Sentry
- **Kill-Switch**: Mecanismo atómico para congelar inmediatamente cualquier modificación en disco
- **Local AI NLP**: Clasificador NLP determinístico sub-milisegundo para child safety
- **Crypto Envelope**: Envoltorio criptográfico Zero-Knowledge anti-replay con validación SHA-256
- **Rule Engine**: Motor de reglas AST determinístico con supresión idempotente
- **CO2 Tracker**: Procesamiento batch de reducción de huella de carbono y sellado de certificados Merkle
- **Security Sentry**: Guardia soberano y Kill-Switch para ByeBut
- **Wellness Engine**: Módulo consolidado que combina curfew_engine y habit_tracker
- **Intelligence Engine**: Módulo consolidado que combina local_ai y rule_engine
- **Express Bridge**: Servicio TypeScript (rustBridge.ts) que conecta Express con Rust Sidecar
- **Circuit Breaker**: Patrón de resiliencia para detectar y aislar fallos del sidecar
- **Deprecated Module**: Módulo que ha sido reemplazado por una versión consolidada pero mantenido para compatibilidad

## Requisitos

### Requirement 1: Validación de 5 Superpoderes LIVE

**User Story:** Como desarrollador del sistema, quiero verificar qué 5 Superpoderes Rust están implementados y operativos para entender el estado del sistema.

#### Acceptance Criteria

1. **Local AI NLP**: WHEN se consulta el módulo `rust-sidecar/src/modules/local_ai.rs`, THE Rust Sidecar SHALL proveer clasificación NLP determinística sub-milisegundo (>50.000 evals/seg) con 100% COPPA/GDPR-K
2. **Crypto Envelope**: WHEN se consulta el módulo `rust-sidecar/src/modules/crypto_envelope.rs`, THE Rust Sidecar SHALL proveer envoltorio criptográfico Zero-Knowledge anti-replay con validación SHA-256 de payload
3. **Rule Engine**: WHEN se consulta el módulo `rust-sidecar/src/modules/rule_engine.rs`, THE Rust Sidecar SHALL proveer motor de reglas AST determinístico con supresión idempotente en microsegundos
4. **CO2 Tracker**: WHEN se consulta el módulo `rust-sidecar/src/modules/co2_tracker.rs`, THE Rust Sidecar SHALL proveer procesamiento batch de reducción de huella de carbono y sellado de certificados Merkle auditables para ESG
5. **Security Sentry**: WHEN se consulta el módulo `rust-sidecar/src/agent_interface/security_sentry.rs`, THE Rust Sidecar SHALL proveer Kill-Switch atómico, path validation, SHA-256 hashing y audit log de violaciones

### Requirement 2: Validación de Consolidación de Módulos

**User Story:** Como desarrollador del sistema, quiero verificar qué módulos han sido consolidados y cuáles están deprecated para planificar la migración.

#### Acceptance Criteria

1. WHEN se consulta el módulo `rust-sidecar/src/modules/mod.rs`, THE Rust Sidecar SHALL indicar que `wellness_engine` es la versión consolidada de `curfew_engine` y `habit_tracker`
2. WHEN se consulta el módulo `rust-sidecar/src/modules/mod.rs`, THE Rust Sidecar SHALL indicar que `intelligence_engine` es la versión consolidada de `local_ai` y `rule_engine`
3. WHILE un módulo deprecated esté exportado, THE Rust Sidecar SHALL incluir un comment `#[deprecated]` con el nombre del módulo de reemplazo
4. WHERE un módulo deprecated sea utilizado, THE Rust Sidecar SHALL permitir su uso pero mostrar advertencia en compile-time

### Requirement 3: Validación de Integration con Express Bridge

**User Story:** Como desarrollador del sistema, quiero verificar que los 5 Superpoderes están integrados con ExpressBridge para asegurar la conectividad entre Runtime Node.js y Rust.

#### Acceptance Criteria

1. WHEN se consulta `server/services/rustBridge.ts`, THE Express Bridge SHALL proveer métodos para todos los 5 Superpoderes: `analyzeLocalAi`, `verifyCryptoEnvelope`, `processBatchEsg`, `evaluateRuleEngine`, `getSentryStatus`
2. WHEN se consulta `server/services/rustBridge.ts`, THE Express Bridge SHALL implementar circuit breakers con estados definidos (CLOSED, OPEN, HALF_OPEN)
3. WHEN el Rust Sidecar esté down, THE Express Bridge SHALL proveer fallback seguro y continuar operación con estado "degraded"
4. IF un método del Express Bridge falle después de 3 retries, THEN THE Express Bridge SHALL lanzar una excepción específica (SidecarUnavailableError, SidecarTimeoutError, CircuitBreakerOpenError)

### Requirement 4: Identificación de Funcionalidades Pendientes

**User Story:** Como desarrollador del sistema, quiero identificar qué funcionalidades faltan para priorizar el desarrollo futuro.

#### Acceptance Criteria

1. WHEN se revisa `rust-sidecar/src/main.rs`, THE Rust Sidecar SHALL mostrar comentarios TODO para autonomus development agent modules (code_generator, debugger, iterative_refinement, web_browser, file_system, git_operations, command_executor)
2. WHEN se revisa `rust-sidecar/src/main.rs`, THE Rust Sidecar SHALL mostrar que LLM client initialization requiere GROQ_API_KEY o OPENAI_API_KEY
3. WHERE el módulo `training_engine` no esté inicializado, THE Rust Sidecar SHALL tener código comentado TODO para su inicialización
4. WHERE el módulo `documentation_automation` no esté inicializado, THE Rust Sidecar SHALL tener código comentado TODO para su inicialización

### Requirement 5: Detección de Código Obsoleto y Patrones Problemáticos

**User Story:** Como desarrollador del sistema, quiero identificar código obsoleto y patrones problemáticos para planificar deuda técnica.

#### Acceptance Criteria

1. WHEN se revisa `rust-sidecar/src/modules/mod.rs`, THE Rust Sidecar SHALL exportar módulos deprecated (local_ai, rule_engine, curfew_engine, habit_tracker) con comment de deprecación
2. WHEN se revisa `rust-sidecar/src/main.rs`, THE Rust Sidecar SHALL mostrar que database connection es required pero graceful degradation cuando unavailable
3. WHERE el módulo `training_engine` no esté inicializado, THE Rust Sidecar SHALL tener código comentado TODO sin flag ON
4. IF se detecta código que usa `user-123` hardcodeado (salvo tests), THEN THE Rust Sidecar SHALL considerar esto un pattern problemático

### Requirement 6: Validación de Security Sentry Integration

**User Story:** Como desarrollador del sistema, quiero verificar que Security Sentry está completamente integrado para asegurar la soberanía del sistema.

#### Acceptance Criteria

1. WHEN se consulta `rust-sidecar/src/agent_interface/security_sentry.rs`, THE Security Sentry SHALL implementar Kill-Switch atomic usando AtomicBool
2. WHEN se consulta `rust-sidecar/src/agent_interface/security_sentry.rs`, THE Security Sentry SHALL validar paths con blacklist de patrones protegidos (.env, .git, keys, migrations, AGENTS.md)
3. WHEN se consulta `rust-sidecar/src/agent_interface/security_sentry.rs`, THE Security Sentry SHALL proveer SHA-256 file integrity auditing
4. WHEN se consulta `rust-sidecar/src/agent_interface/security_sentry.rs`, THE Security Sentry SHALL mantener audit log de blocked attempts (últimas 100 violaciones)
5. WHERE un endpoint requiera write permission, THE Security Sentry SHALL ser llamado antes de la escritura

### Requirement 7: Validación de Tests Implementados

**User Story:** Como desarrollador del sistema, quiero verificar que todos los 5 Superpoderes tienen tests implementados para asegurar la calidad.

#### Acceptance Criteria

1. WHERE un módulo de los 5 Superpoderes exista, THE Rust Sidecar SHALL tener tests implementados en el mismo archivo
2. WHEN se ejecuta `cargo test` en rust-sidecar, THE Rust Sidecar SHALL ejecutar tests para local_ai, crypto_envelope, rule_engine, co2_tracker
3. IF un test falle, THEN THE Rust Sidecar SHALL detener la build y reportar el error
4. WHERE un módulo deprecated exista, THE Rust Sidecar SHALL mantener sus tests para compatibilidad legacy

### Requirement 8: Validación de Arquitectura Dual (Public vs Internal)

**User Story:** Como desarrollador del sistema, quiero verificar que la arquitectura dual está implementada correctamente (Landing pública vs Dashboard interno).

#### Acceptance Criteria

1. WHEN se consulta `landing-next/`, THE System SHALL mostrar componentes públicos (Superpoderes + Swarm) para usuario final
2. WHEN se consulta `landing-next/src/components/agent/`, THE System SHALL mostrar componentes de desarrollo (CodeInspector, SecuritySentryBadge) para dashboard interno
3. WHERE el Autonomous Development Agent se use, THE System SHALL estar restringido al dashboard interno NUNCA expuesto al usuario final
4. IF un componente se usa en landing pública, THEN THE System SHALL no incluir herramientas de Autonomous Development Agent
