# Rust Agent Context & Learning System

**Propósito**: Sistema de aprendizaje para el agente Rust de ByeBut  
**Fecha Inicio**: 21 Julio 2026  
**Versión**: 1.0

## Arquitectura del Proyecto

### Estructura Modular

```
rust-sidecar/
├── src/
│   ├── lib.rs           # Library entry point, exports públicos
│   ├── main.rs          # Binary entry point, servidor HTTP
│   ├── error.rs         # Error handling centralizado con thiserror
│   ├── modules/         # Lógica de dominio (curfew, habits, xp, co2, policy)
│   └── api/             # Endpoints REST organizados por dominio
├── tests/               # Tests unitarios y de integración
├── benches/             # Benchmarks de performance
└── Cargo.toml           # Dependencias y configuración
```

### Patrones de Código Establecidos

#### 1. Error Handling

```rust
// Usar thiserror para errores personalizados
use thiserror::Error;

#[derive(Error, Debug)]
pub enum SidecarError {
    #[error("Database error: {0}")]
    Database(#[from] sqlx::Error),
    #[error("Validation error: {0}")]
    Validation(String),
}

pub type Result<T> = std::result::Result<T, SidecarError>;
```

#### 2. Estructura de Módulos

```rust
// Cada módulo tiene:
// - Struct principal (Engine/Tracker/Calculator)
// - Structs de datos (Config, Result, Status)
// - Implementación con métodos públicos
// - Tests unitarios en #[cfg(test)]
// - Serialización con serde

pub struct CurfewEngine {
    // campos internos
}

impl CurfewEngine {
    pub fn new() -> Self { /* ... */ }
    pub fn validate_curfew(&self, config: &CurfewConfig, time: DateTime<Utc>) -> Result<CurfewStatus> { /* ... */ }
}
```

#### 3. API Endpoints Pattern

```rust
// Cada endpoint:
// - Usa actix-web
// - Recibe engine/tracker via web::Data
// - Valida entrada con serde
// - Retorna HttpResponse con JSON
// - Maneja errores con Result

pub async fn create_curfew(
    engine: web::Data<CurfewEngine>,
    req: web::Json<CreateCurfewRequest>,
) -> impl Responder {
    match engine.validate_curfew(&config, Utc::now()) {
        Ok(status) => HttpResponse::Ok().json(status),
        Err(e) => HttpResponse::BadRequest().json(serde_json::json!({"error": e.to_string()})),
    }
}
```

#### 4. Testing Strategy

```rust
// Tests unitarios: lógica pura
#[test]
fn test_curfew_validation() {
    let engine = CurfewEngine::new();
    assert!(engine.validate_curfew(&config, Utc::now()).is_ok());
}

// Property-based tests: invariants
proptest! {
    #[test]
    fn test_serialization_roundtrip(id in "[a-z]+") {
        // ...
    }
}

// Benchmarks: performance crítico
criterion_group!(benches, bench_curfew_validation);
```

## Decisiones Arquitectónicas

### Dependencias Core

- **Tokio**: Runtime asíncrono (performance y escalabilidad)
- **Serde**: Serialización (interoperabilidad con React)
- **Actix-web**: Framework web (performance y ecosistema)
- **Chrono**: Manejo de timezones (crítico para curfew global)
- **Thiserror**: Error handling (limpio y type-safe)
- **Tracing**: Logging estructurado (observabilidad)

### Patrones de Diseño

- **Engine Pattern**: Cada dominio tiene un "Engine" principal
- **Configuration Objects**: Structs config con serialización
- **Result Types**: Siempre usar Result<T, SidecarError>
- **Async/Await**: Operaciones I/O son asíncronas
- **Type Safety**: Enums para estados y variantes

## Convenciones de Código

### Nomenclatura

- Structs: `PascalCase` (CurfewEngine, HabitTracker)
- Functions: `snake_case` (validate_curfew, calculate_xp)
- Constants: `SCREAMING_SNAKE_CASE` (VERSION, MAX_RETRIES)
- Modules: `snake_case` (curfew_engine, habit_tracker)

### Organización

- Un módulo por dominio de negocio
- Tests en el mismo archivo con `#[cfg(test)]`
- API separada de lógica de dominio
- Error handling centralizado

### Documentación

- Cada módulo tiene doc comment con `//!`
- Funciones públicas tienen doc comments con `///`
- Ejemplos de uso en documentación
- Comentarios para decisiones técnicas complejas

## Estado Actual del Proyecto

### Módulos Implementados (Placeholder)

- ✅ `curfew_engine`: Estructura básica, tests, benchmarks
- ✅ `habit_tracker`: Estructura básica, tests básicos
- ✅ `xp_calculator`: Estructura básica, tests funcionales
- ✅ `co2_tracker`: Estructura básica, tests funcionales
- ✅ `policy_validator`: Estructura básica, tests básicos

### Módulos Completamente Implementados

- ✅ `curfew_engine`: Implementación real con timezone-aware, anti-tampering, cache
- ✅ `autonomous/self_questioning`: Sistema de auto-cuestionamiento recursivo
- ✅ `autonomous/decision_engine`: Motor de decisiones autónomo
- ✅ `autonomous/neuromarketing`: Motor de neuromarketing con base científica
- ✅ `autonomous/speed_fusion`: Motor de velocidad y concatenación masiva
- ✅ `autonomous/autonomous_executor`: Sistema de ejecución autónoma

### Módulos Requieren Implementación Real

- ⏳ `habit_tracker`: Fraud detection, streak calculation
- ⏳ `xp_calculator`: Complex rules, anti-cheat
- ⏳ `co2_tracker`: Real carbon calculations, ESG reporting
- ⏳ `policy_validator`: Legal compliance, audit trail

### Integraciones Pendientes

- ⏳ Database (PostgreSQL + SQLx)
- ⏳ Cache (Redis)
- ⏳ WebSocket (React communication)
- ⏳ External APIs (Mercado Pago, Carbon credits)

## Patrones para el Agente

### Al Crear Nuevo Módulo

1. Crear struct principal `XxxEngine`
2. Definir structs de datos (Config, Result, Status)
3. Implementar `new()` y métodos core
4. Agregar serialización serde
5. Escribir tests unitarios primero (TDD)
6. Crear property-based tests
7. Agregar benchmarks si es performance-critical
8. Crear API endpoints en `api/xxx.rs`
9. Actualizar `api/mod.rs` y `main.rs`
10. Documentar en este archivo

### Al Extender Módulo Existente

1. Revisar patrones establecidos en el módulo
2. Seguir convenciones de nomenclatura
3. Agregar tests para nueva funcionalidad
4. Actualizar documentación
5. Considerar impacto en performance
6. Actualizar este contexto si introduce nuevos patrones

### Al Optimizar Código

1. Ejecutar benchmarks primero
2. Medir impacto real
3. Considerar trade-offs (legibilidad vs performance)
4. Mantener tests pasando
5. Documentar optimización
6. Actualizar benchmarks si cambia performance

## Contexto de Negocio

### Dominios de ByeBut

- **Control Parental**: Curfews, límites de pantalla, bloqueos
- **Gamificación**: XP, medallas, recompensas, niveles
- **Salud Digital**: Hábitos, streaks, bienestar
- **Sostenibilidad**: CO2, créditos de carbono, ESG
- **Compliance**: Políticas, auditoría, legal

### Usuarios Objetivo

- **Familias**: Padres e hijos (B2C)
- **Empresas**: Coca-Cola, Nike, HP (B2B)
- **Gobiernos**: Sector público (B2G)
- **Hospitales**: Personal médico (B2H)

### Requisitos Críticos

- **Anti-tampering**: No se puede manipular el tiempo del sistema
- **Timezone-aware**: Funciona globalmente con diferentes zonas horarias
- **Performance**: <1ms para operaciones críticas
- **Seguridad**: Validación de todas las entradas
- **Compliance**: GDPR/LGPD, leyes laborales LATAM

## Próximos Pasos de Aprendizaje

### Contexto a Capturar

1. Patrones de código que surjan durante desarrollo
2. Decisiones arquitectónicas importantes
3. Optimizaciones de performance
4. Integraciones con sistemas externos
5. Lecciones aprendidas de bugs y fixes

### Métricas de Progreso

- Coverage de tests
- Performance de benchmarks
- Complejidad ciclomática
- Deprecaciones y breaking changes
- Adopción de nuevos patrones

---

**Última Actualización**: 21 Julio 2026  
**Próxima Revisión**: Después de completar paso 3 (WebSocket bridge)
