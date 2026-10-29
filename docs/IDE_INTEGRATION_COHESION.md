# IDE Interno - Coherencia de Integración

**Fecha**: 2026-10-13
**Estado**: ✅ COHESIÓN COMPLETADA

## 🎯 Propósito del IDE

El IDE (`/ide`) es una herramienta **INTERNA para desarrollo del sistema**, NO para el usuario final. Permite:

- Edición de código con Monaco Editor
- Auditoría de integridad del repositorio
- Visualización de 5 Loops de Aprendizaje Rust
- Monitoreo de DRP Orchestrator
- Generación de apps autónomas
- Tech Radar y Predictions

## 🏗️ Arquitectura de Conexión

### Antes (Desconectado - ❌)

```Next.js (3000) → Express Backend (3002) → Rust Sidecar (8080)
     ↓              ↓ [JWT Required]              ↓
   IDE            /api/agent/* (401)         Endpoints

```text
**Problemas**:

- Express requiere JWT en todos los endpoints `/api/agent/*`
- IDE interno no tenía usuario autenticado
- CORS bloqueaba Next.js → Rust Sidecar
- Resultado: "desconectado", "compilando", loops offline

### Después (Conectado - ✅)

```Next.js (3000) → Rust Sidecar (8080) [Directo]
     ↓                 ↓
   IDE           /health (no auth)
                 /api/agent/* (AgentAuth loopback)
                 /api/v1/swarm/metrics (no auth)

```text
**Soluciones**:

- Conexión directa Next.js → Rust Sidecar (sin Express)
- CORS configurado: `CORS_ALLOWED_ORIGINS=[http://localhost:3000,http://127.0.0.1:3000`](http://localhost:3000,http://127.0.0.1:3000`)
- AgentAuth permite loopback sin JWT
- Resultado: "healthy", auditoría funcional, loops activos

## 🔐 Modelo de Seguridad

### AgentAuth (Rust Sidecar)

```rust
pub struct AgentAuth;

impl FromRequest for AgentAuth {
    fn from_request(request: &HttpRequest, _payload: &mut Payload) -> Self::Future {
        let is_loopback = request.peer_addr()
            .map( | address | address.ip().is_loopback())
            .unwrap_or(false);

        if is_loopback {
            std::future::ready(Ok(AgentAuth))  // ✅ Permite localhost sin JWT
        } else {
            std::future::ready(Err(ErrorForbidden(
                "Agent endpoints are restricted to the local development host"
            )))
        }
    }
}

```text
**Reglas**:

- ✅ Loopback (127.0.0.1, localhost) → Permite sin JWT
- ❌ Remoto → Bloquea con 403 Forbidden

### Endpoints del IDE

| Endpoint                          | Auth                    | CORS        | Uso IDE              |
| --------------------------------- | ----------------------- | ----------- | -------------------- |
| `GET /health`                     | ❌ No                   | ✅ Loopback | Health check         |
| `GET /api/agent/capabilities`     | ✅ AgentAuth (loopback) | ✅ Loopback | Capacidades Rust     |
| `POST /api/agent/integrity-audit` | ✅ AgentAuth (loopback) | ✅ Loopback | Auditoría            |
| `GET /api/v1/swarm/metrics`       | ❌ No                   | ✅ Loopback | Loops de aprendizaje |

## 📝 Archivos Modificados

### 1. `.env`

```env
# CORS para Rust Sidecar (permite Next.js → :8080)

CORS_ALLOWED_ORIGINS=[http://localhost:3000,http://127.0.0.1:3000](http://localhost:3000,http://127.0.0.1:3000)

```text
### 2. `landing-next/src/components/ide/IDEDashboard.tsx`

- ❌ Eliminado: `authenticatedFetch('/api/agent/status')`
- ✅ Agregado: `fetch('[http://localhost:8080/health'](http://localhost:8080/health'))`
- Conexión directa sin JWT

### 3. `landing-next/src/components/ide/TechnicalDebtPanel.tsx`

- ❌ Eliminado: `authenticatedFetch('/api/agent/integrity-audit')`
- ✅ Agregado: `fetch('[http://localhost:8080/api/agent/integrity-audit'](http://localhost:8080/api/agent/integrity-audit'))`
- Eliminada importación de `authenticatedFetch`

### 4. `landing-next/src/components/ide/ContinuousLearningPanel.tsx`

- ✅ Mantenido: `fetch('[http://localhost:8080/api/v1/swarm/metrics'](http://localhost:8080/api/v1/swarm/metrics'))`
- Ya estaba conectado directamente

## ✅ Verificación de Cohesión

### Coherencia Documentación ↔ Código

**AGENTS.md** dice:

> "/ide es para uso INTERNO de desarrollo, no para el usuario final"

**Implementación**:

- ✅ Conexión directa a Rust Sidecar (bypass Express auth)
- ✅ No expone herramientas autónomas al público
- ✅ Solo accesible desde localhost

### Coherencia Seguridad ↔ Funcionalidad

**Política**:

- Endpoints públicos → JWT required
- Endpoints internos (IDE) → Loopback allowed

**Implementación**:

- ✅ AgentAuth permite loopback sin JWT
- ✅ Bloquea acceso remoto
- ✅ CORS restringido a localhost

### Coherencia Arquitectura ↔ Performance

**Diseño**:

- IDE debe ser responsive (no latencia de Express)

**Implementación**:

- ✅ Conexión directa Next.js → Rust (1 hop)
- ✅ Eliminado Express como bottleneck
- ✅ Health checks cada 15s sin overhead

## 🚀 Flujo de Usuario en IDE

1. **Usuario abre `/ide`**
   - Next.js inicia IDE Dashboard
   - useEffect inicia health check

1. **Health Check**

   ```typescript
   fetch('[http://localhost:8080/health'](http://localhost:8080/health'));
   ```

   - Rust Sidecar responde: `{ status: "healthy", version: "0.1.0" }`
   - IDE muestra: "Rust :8080 LIVE"

1. **Capacidades**

   ```typescript
   fetch('[http://localhost:8080/api/agent/capabilities'](http://localhost:8080/api/agent/capabilities'));
   ```

   - AgentAuth valida loopback ✅
   - Rust Sidecar responde: `{ capabilities: [...] }`
   - IDE muestra badges de capacidades

1. **Auditoría**
   - Usuario clic "Ejecutar auditoría"

   ```typescript
   fetch('[http://localhost:8080/api/agent/integrity-audit',](http://localhost:8080/api/agent/integrity-audit',) {
     method: 'POST',
     body: JSON.stringify({}),
   });
   ```

   - AgentAuth valida loopback ✅
   - Rust Sidecar escanea workspace
   - IDE muestra resultados

1. **Loops de Aprendizaje**
   ```typescript
   fetch('[http://localhost:8080/api/v1/swarm/metrics'](http://localhost:8080/api/v1/swarm/metrics'));
   ```

   - Rust Sidecar responde métricas Swarm
   - Panel ContinuousLearning muestra datos

## 📊 Estado Actual

| Componente      | Puerto | Estado     | IDE Connection    |
| --------------- | ------ | ---------- | ----------------- |
| Next.js         | 3000   | ✅ Running | Origin            |
| Express Backend | 3002   | ✅ Running | No usado por IDE  |
| Rust Sidecar    | 8080   | ✅ Running | Direct connection |
| PostgreSQL      | 5432   | ✅ Running | Rust Sidecar      |

## 🔧 Troubleshooting

### Si IDE muestra "desconectado"

1. Verificar Rust Sidecar corriendo:

   ```bash
   cd rust-sidecar && cargo run
   ```

1. Verificar puerto 8080:

   ```bash
   netstat -ano | findstr :8080
   ```

1. Verificar CORS:

   ```bash
   # Debe ver en logs de Rust Sidecar:
   # No CORS warning (debe estar configurado)
   ```

1. Verificar health endpoint:
   ```bash
   curl [http://localhost:8080/health](http://localhost:8080/health)
   # Debe responder: {"status":"healthy",...}
   ```

### Si auditoría falla

1. Verificar endpoint directo:

   ```bash
   curl -X POST [http://localhost:8080/api/agent/integrity-audit](http://localhost:8080/api/agent/integrity-audit)
   ```

1. Verificar loopback permitido:
   - Debe responder desde 127.0.0.1
   - Si responde desde otra IP → 403 Forbidden

## 📚 Referencias

- **AGENTS.md**: Diferencia entre componentes PÚBLICOS e INTERNOS
- **Rust Sidecar**: `src/api/agent.rs` (AgentAuth)
- **Express Backend**: `server/routes/agent.ts` (JWT required)
- **IDE Frontend**: `landing-next/src/components/ide/*.tsx`

## ✅ Checklist de Cohesión

- [x] Documentación AGENTS.md especifica uso interno del IDE
- [x] Implementación conecta directamente a Rust Sidecar
- [x] CORS configurado para localhost
- [x] AgentAuth permite loopback sin JWT
- [x] Bloquea acceso remoto por seguridad
- [x] Auditoría funciona sin Express
- [x] Loops de aprendizaje conectados
- [x] Health checks funcionales
- [x] No deuda técnica nueva
- [x] Coherencia documentación ↔ código

---

**Conclusión**: El IDE interno ahora tiene cohesión completa. Conecta directamente al Rust Sidecar con CORS configurado, usa AgentAuth para seguridad loopback, y cumple con la especificación de AGENTS.md de ser una herramienta interna de desarrollo.
