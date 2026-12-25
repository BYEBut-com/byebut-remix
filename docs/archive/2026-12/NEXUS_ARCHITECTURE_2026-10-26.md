> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# NEXUS — Autonomous Agent Mesh Network

## Documento de Arquitectura y Patentes (2026-10-26)

**Innovación #4**: NEXUS — Cuarta Prioridad Estratégica
**Estado**: LIVE Alpha en `rust-shared-modules/src/nexus/` y `rust-prediction-sidecar` (puerto 8087)
**Clasificación**: CONFIDENTIAL — BYEBUT TRADE SECRET & PATENT PENDING

---

## 1. Visión Ejecutiva

ByeBut orquesta más de 42 subagentes autónomos (Curfew, CO2, Security, Relay, Prediction, Diana, Spark, OmniTest). Para evitar cuellos de botella en proxies centralizados y resolver contenciones de recursos, NEXUS proporciona una malla peer-to-peer descentralizada, balanceo dinámico de carga, sincronización mediante CRDTs y resolución automática de bloqueos mutuos (deadlocks).

---

## 2. Componentes del Motor (`rust-shared-modules/src/nexus/`)

````┌────────────────────────────────────────────────────────┐
│                   NEXUS Core Engine                    │
├────────────────────────────────────────────────────────┤
│  ┌─────────────────┐  ┌─────────────────────────────┐  │
│  │    AgentMesh    │  │      MeshLoadBalancer       │  │
│  │ (P2P Discovery) │  │  (Capacity & Latency Score) │  │
│  └─────────────────┘  └─────────────────────────────┘  │
│           │                          │                 │
│  ┌────────▼────────┐  ┌──────────────▼──────────────┐  │
│  │DeadlockResolver │  │          CRDTState          │  │
│  │ (Wait-For Graph)│  │    (LWW-Reg & PN-Counter)   │  │
│  └─────────────────┘  └─────────────────────────────┘  │
│           │                          │                 │
│  ┌────────▼──────────────────────────▼──────────────┐  │
│  │                 MeshAutoHealing                  │  │
│  │           (Heartbeat Audit & Failover)           │  │
│  └──────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────┘

```text
### 2.1 `agent_mesh.rs` (Malla Descentralizada P2P)

- Registro y catálogo de capacidades (`co2_audit`, `merkle_cert`, `zk_proof`, `curfew`, etc.).
- Enrutamiento directo entre nodos sin punto único de fallo.

### 2.2 `load_balancer.rs` (Balanceo Dinámico)

- Asigna tareas evaluando la carga actual de CPU ($100 - \text{load}$) y la latencia ponderada ($1000 / (\text{latencia} + 10)$).
- Recomienda rebalanceo cuando la disparidad entre el nodo más cargado y la media excede el 35%.

### 2.3 `deadlock_resolver.rs` (Detección y Ruptura de Deadlocks)

- Construye un Grafo de Esperas (Wait-For Graph - WFG).
- Ejecuta detección de ciclos mediante DFS y pila de recursión.
- Ante ciclos circulares, selecciona a la víctima con menor prioridad y aborta con backoff exponencial.

### 2.4 `crdt_state.rs` (Estado Replicado Sin Conflictos)

- Implementa `LWWRegister<T>` (Last-Write-Wins con desempate determinista por Node ID).
- Implementa `PNCounter` (Contador de incremento/decremento distribuido con preservación aditiva).

### 2.5 `auto_healing.rs` (Auto-Recuperación de Nodos)

- Vigila los latidos cardíacos (heartbeats).
- Si un agente se atrasa > 15s pasa a `Degraded`. Si supera 2x el timeout pasa a `Offline` y transfiere sus tareas a un standby.

---

## 3. Endpoints REST Activos

### Prediction Sidecar (Puerto 8087)

- `POST /api/v1/predictions/nexus/route`: Enrutamiento óptimo de tareas según capacidad y estado del agente.
- `GET /api/v1/predictions/nexus/mesh`: Auditoría integral de la malla, estados CRDT y deadlocks resueltos.

### Express Backend Proxy (Puerto 3002)

- Mapeado en `server/routes/prediction-learning.ts`:
  - `POST /api/v1/predictions/nexus/route`
  - `GET /api/v1/predictions/nexus/mesh`

---

## 4. Reclamaciones de Patente (4 Claims)

1. **Claim 1 (P2P Capability-Indexed Autonomous Agent Mesh)**: Enrutamiento descentralizado y descubrimiento dinámico de subagentes por capacidades sintéticas sin proxy maestro.
2. **Claim 2 (Dynamic Wait-For Graph Priority-Aware Deadlock Abort)**: Detección y ruptura en tiempo real de interbloqueos cíclicos en redes de agentes autónomos preservando transacciones de alta prioridad.
3. **Claim 3 (CRDT Shared Convergence for Micro-Sidecar Swarms)**: Estructura de datos libre de conflictos para el cómputo distribuido de métricas y contadores de balance en agentes autónomos.
4. **Claim 4 (Predictive Multi-Threshold Heartbeat Failover)**: Protocolo de degradación preventiva y migración automática de cargas ante retardo de señales de vida.
````
