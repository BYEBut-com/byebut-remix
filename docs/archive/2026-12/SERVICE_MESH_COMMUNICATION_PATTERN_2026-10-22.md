> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Service Mesh Communication Pattern

**Fecha**: 2026-10-22
**Objetivo**: Documentar el patrón de comunicación inter-servicios para la arquitectura de microservicios de Rust.

## Concepto

Los microservicios de Rust deben poder comunicarse entre sí de forma cohesiva. No deben estar aislados completamente. Por ejemplo:

- **rust-biological-sidecar** (8082) puede necesitar llamar a **rust-autonomous-sidecar** (8084) para orquestar tareas complejas
- **rust-media-sidecar** (8081) puede necesitar llamar a **rust-prediction-sidecar** (8085) para predictions de generación
- **rust-autonomous-sidecar** (8084) puede necesitar llamar a **rust-knowledge-sidecar** (8087) para consultas de conocimiento

## Service Bridge - Inter-Service Communication Layer

### Ubicación

`rust-sidecar/src/services/service_bridge.rs`

### Componentes

#### 1. Service Registry

Registro centralizado de todos los microservicios disponibles.

````rust
pub struct ServiceRegistry {
    services: HashMap<String, ServiceConfig>,
}

```text
**Funciones**:

- `get_service(name)` - Obtener configuración de un servicio
- `get_enabled_services()` - Obtener solo servicios habilitados
- `get_service_url(name)` - Obtener URL de un servicio habilitado

**Servicios registrados**:

| Servicio                | Puerto | Estado                     |
| ----------------------- | ------ | -------------------------- |
| rust-sidecar-core       | 8080   | enabled                    |
| rust-media-sidecar      | 8081   | enabled                    |
| rust-biological-sidecar | 8082   | disabled (no implementado) |
| rust-energy-sidecar     | 8083   | disabled (no implementado) |
| rust-autonomous-sidecar | 8084   | disabled (no implementado) |
| rust-prediction-sidecar | 8085   | disabled (no implementado) |
| rust-blockchain-sidecar | 8086   | disabled (no implementado) |
| rust-knowledge-sidecar  | 8087   | disabled (no implementado) |

#### 2. Service Bridge

Cliente para comunicación inter-servicios.

```rust
pub struct ServiceBridge {
    registry: Arc<RwLock<ServiceRegistry>>,
    client: Client,
}

```text
**Funciones**:

- `call_service<T, R>(service_name, endpoint, payload)` - Llamar a un endpoint de otro servicio
- `health_check(service_name)` - Obtener health check de un servicio
- `is_service_available(service_name)` - Verificar si un servicio está disponible

## Flujo de Comunicación

### Ejemplo 1: rust-biological-sidecar llama a rust-autonomous-sidecar

**Caso de uso**: rust-biological-sidecar necesita orquestar una tarea de healing compleja.

**Código en rust-biological-sidecar**:

```rust
use byebut_sidecar::services::{ServiceBridge, ServiceBridgeError};

// Inyectar ServiceBridge como dependency en Actix
async fn complex_healing_task(
    bridge: web::Data<Arc<ServiceBridge>>,
    req: web::Json<HealingRequest>,
) -> impl Responder {
    // Preparar request para orquestación
    let orchestration_request = OrchestrationRequest {
        task_type: "biological_healing".to_string(),
        prompt: req.prompt.clone(),
        context: Some(serde_json::json!({
            "biological_system": req.system,
            "severity": req.severity
        })),
    };

    // Llamar a rust-autonomous-sidecar
    match bridge.call_service(
        "rust-autonomous-sidecar",
        "/api/v1/autonomous/orchestrate",
        Some(&orchestration_request),
    ).await {
        Ok(response) => {
            // Procesar respuesta de orquestación
            HttpResponse::Ok().json(response)
        }
        Err(ServiceBridgeError::ServiceNotFound(_)) => {
            // Servicio no disponible - fallback
            HttpResponse::ServiceUnavailable().json(json!({
                "error": "autonomous_service_unavailable",
                "message": "Orquestación no disponible, usando modo fallback"
            }))
        }
        Err(e) => {
            // Otro error
            HttpResponse::InternalServerError().json(json!({
                "error": "orchestration_failed",
                "message": e.to_string()
            }))
        }
    }
}

```text
### Ejemplo 2: rust-media-sidecar llama a rust-prediction-sidecar

**Caso de uso**: rust-media-sidecar necesita predictions para optimizar generación de imágenes.

**Código en rust-media-sidecar**:

```rust
use byebut_sidecar::services::{ServiceBridge, ServiceBridgeError};

async fn generate_image_with_prediction(
    bridge: web::Data<Arc<ServiceBridge>>,
    req: web::Json<ImageGenerationRequest>,
) -> impl Responder {
    // Primero, obtener prediction del tiempo de generación
    #[derive(Serialize)]
    struct PredictionRequest {
        task_type: String,
        complexity: String,
    }

    let prediction_request = PredictionRequest {
        task_type: "image_generation".to_string(),
        complexity: req.complexity.clone(),
    };

    let prediction = match bridge.call_service(
        "rust-prediction-sidecar",
        "/api/v1/predictions/timing",
        Some(&prediction_request),
    ).await {
        Ok(p) => p,
        Err(_) => {
            // Prediction no disponible - usar default
            TimingPrediction { estimated_ms: 5000 }
        }
    };

    // Generar imagen con el prediction
    let image = generate_image(req).await;

    HttpResponse::Ok().json(json!({
        "image": image,
        "predicted_time_ms": prediction.estimated_ms,
        "actual_time_ms": actual_time
    }))
}

```text
### Ejemplo 3: Health Check con Dependencias

**Caso de uso**: Verificar que los servicios dependientes estén disponibles.

**Código en cualquier servicio**:

```rust
use byebut_sidecar::services::{ServiceBridge, ServiceHealth};

async fn health_with_dependencies(
    bridge: web::Data<Arc<ServiceBridge>>,
) -> impl Responder {
    #[derive(Serialize)]
    struct HealthResponse {
        status: String,
        service: String,
        dependencies: Vec<ServiceHealth>,
    }

    // Verificar servicios dependientes
    let mut dependencies = Vec::new();

    for service_name in &["rust-autonomous-sidecar", "rust-prediction-sidecar"] {
        match bridge.health_check(service_name).await {
            Ok(health) => dependencies.push(health),
            Err(_) => {
                dependencies.push(ServiceHealth {
                    name: service_name.to_string(),
                    status: "unavailable".to_string(),
                    version: "unknown".to_string(),
                    timestamp: chrono::Utc::now().to_rfc3339(),
                });
            }
        }
    }

    HttpResponse::Ok().json(HealthResponse {
        status: "healthy".to_string(),
        service: "current_service".to_string(),
        dependencies,
    })
}

```text
## Patrones de Comunicación

### 1. Synchronous Request-Response

El servicio A llama al servicio B y espera la respuesta.

**Uso**: Cuando se necesita el resultado inmediatamente.

**Ventajas**:

- Simple de implementar
- Consistencia fuerte

**Desventajas**:

- Acoplamiento temporal
- Latencia acumulada

### 2. Asynchronous Fire-and-Forget

El servicio A llama al servicio B y no espera respuesta.

**Uso**: Para tareas background, logging, analytics.

**Ventajas**:

- Baja latencia
- Decoupling temporal

**Desventajas**:

- Sin confirmación de entrega
- Difícil de depurar

### 3. Fallback Pattern

El servicio A intenta llamar al servicio B, si falla usa un fallback local.

**Uso**: Cuando el servicio dependiente es opcional.

**Ventajas**:

- Resiliencia
- No bloquea funcionalidad

**Desventajas**:

- Complejidad adicional
- Posible degradación de calidad

### 4. Circuit Breaker Pattern

El servicio A monitorea los fallos del servicio B y deja de intentar si hay muchos fallos consecutivos.

**Uso**: Para evitar cascading failures.

**Ventajas**:

- Previene overload
- Recovery rápido

**Desventajas**:

- Complejidad de configuración
- Requiere tuning

## Configuración de Variables de Entorno

Cada servicio debe tener las URLs de los servicios que puede necesitar:

```bash
# En rust-biological-sidecar

RUST_AUTONOMOUS_SIDECAR_URL=[http://localhost:8084](http://localhost:8084)
RUST_PREDICTION_SIDECAR_URL=[http://localhost:8085](http://localhost:8085)

# En rust-media-sidecar

RUST_PREDICTION_SIDECAR_URL=[http://localhost:8085](http://localhost:8085)
RUST_KNOWLEDGE_SIDECAR_URL=[http://localhost:8087](http://localhost:8087)

# En rust-autonomous-sidecar

RUST_KNOWLEDGE_SIDECAR_URL=[http://localhost:8087](http://localhost:8087)
RUST_BIOLOGICAL_SIDECAR_URL=[http://localhost:8082](http://localhost:8082)

```text
## Implementación en rust-media-sidecar

**Archivo**: `rust-media-sidecar/src/service_bridge_example.rs`

**Endpoints de ejemplo**:

- `POST /api/v1/orchestrate-media` - Orquestar tarea en rust-autonomous-sidecar
- `GET /health/with-dependencies` - Health check con verificación de dependencias

## Error Handling

El Service Bridge define varios tipos de errores:

```rust
pub enum ServiceBridgeError {
    ServiceNotFound(String),    // Servicio no existe en registry
    RequestFailed(String),     // Error de red/HTTP
    ServiceError(u16, String), // Servicio devolvió error HTTP
    ParseError(String),        // Error al parsear respuesta
}

```text
**Recomendación**: Siempre implementar fallbacks para errores de servicio no disponible.

## Testing

**Test unitario de Service Registry**:

```rust
#[test]
fn test_service_registry() {
    let registry = ServiceRegistry::new();
    assert!(registry.get_service("rust-media-sidecar").is_some());
    assert!(registry.get_service("nonexistent").is_none());
}

```text
**Test de comunicación entre servicios**:

```rust
#[tokio::test]
async fn test_service_bridge_call() {
    let bridge = ServiceBridge::new();

    // Llamar a servicio (si está corriendo)
    match bridge.call_service::<(), _>(
        "rust-media-sidecar",
        "/health",
        None,
    ).await {
        Ok(_) => println!("Comunicación exitosa"),
        Err(e) => println!("Error: {}", e),
    }
}

```text
## Próximos Pasos

1. **Implementar rust-autonomous-sidecar (8084)**
   - Migrar 42 subagentes
   - Implementar Service Bridge
   - Probar comunicación con rust-media-sidecar

1. **Implementar rust-prediction-sidecar (8085)**
   - Migrar Prediction Engine
   - Implementar Service Bridge
   - Probar comunicación con rust-media-sidecar

1. **Implementar Circuit Breaker**
   - Agregar retry con exponential backoff
   - Implementar circuit breaker para cascading failures
   - Configurar timeouts por servicio

1. **Monitoring & Observability**
   - Agregar métricas de llamadas inter-servicios
   - Implementar distributed tracing
   - Configurar alerts para servicios caídos

## Conclusión

El Service Bridge permite que los microservicios de Rust se comuniquen entre sí de forma cohesiva. Cada servicio puede llamar a otros servicios cuando necesita funcionalidad específica, pero siempre con fallbacks y error handling apropiados para mantener resiliencia.
````
