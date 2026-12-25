> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# IP Registration — Repair Governance Loop (Auto-Remediación Autónoma con Gobernanza de Riesgo por Niveles)

**Registration Date**: 2026-11-17
**Priority Date**: 2026-11-17
**Inventor**: Andrés Pereira / ByeBut Foundation Sovereign Core
**Status**: CONFIDENTIAL — TRADE SECRET / PATENT PENDING
**Classification**: G06F 11/36, G06F 11/34, G06F 21/55, H04L 41/06, G06N 20/00
**Código fuente**: `rust-autonomous-sidecar/src/repair_policy.rs`, `rust-autonomous-sidecar/src/subagents/service_guardian_agent.rs`, `rust-autonomous-sidecar/src/subagents/observability_agent.rs`, `rust-shared-modules/src/events/mod.rs`, `rust-autonomous-sidecar/src/event_hub.rs`, `server/routes/autonomous-rust.ts`, `landing-next/src/app/ide/repairs/`

---

## 📋 1. RESUMEN DE LA INVENCIÓN (ABSTRACT)

**Título**: Sistema y Método de Remediación Autónoma de Sistemas Distribuidos con Gobernanza de Riesgo Jerárquica, Aprobación Humana de Un Solo Uso y Circuit Breakers Persistidos (Repair Governance Loop).

**Resumen**:

Un sistema computacional que cierra el ciclo completo _detectar → clasificar → autorizar → reparar → verificar → auditar_ para servicios distribuidos, donde un agente autónomo de observabilidad convierte alertas de infraestructura en acciones de remediación gobernadas por una política de riesgo explícita de cuatro niveles.

La invención combina cinco mecanismos que operan en conjunto:

1. **Clasificador de riesgo por tupla (agente, acción)** con default conservador: toda acción no catalogada se clasifica como `destructive` y exige aprobación humana; las acciones de escritura destructiva no admiten bypass por configuración.
2. **Puerta de aprobación de un solo uso (single-use approval gate)**: la aprobación humana queda ligada a un fingerprint estable de la solicitud (agente|acción|parámetros) y se consume exactamente una vez al re-ejecutar la tarea; no es transferible a otras solicitudes ni reutilizable.
3. **Circuit breakers persistidos con doble ventana** (máx. N reinicios por servicio por hora y M globales por día) más **leases de archivo atómicos** (`create_new`) que previenen reparaciones concurrentes duplicadas entre procesos.
4. **Pre-check de salud no-op**: antes de cualquier acción de reparación se verifica el estado del servicio; si ya responde saludable (alerta stale), la acción se aborta sin consumir aprobación ni contadores del circuit breaker.
5. **Loop de observabilidad cerrado**: un agente lee alertas de un gestor de alertas (Alertmanager), las mapea a tareas sugeridas para agentes reales del registro, y opcionalmente auto-despacha remediaciones de diagnóstico de solo-lectura con cooldown por fingerprint de alerta.

**Diferenciación clave**: Los sistemas existentes de auto-remediación (AWS DevOps Guru, Datadog Watchdog, incident.io, Rundeck Automation) ejecutan acciones predefinidas con políticas gruesas de "auto vs manual". Ninguno combina: taxonomía de riesgo por par (agente, acción) con default-deny, aprobaciones humanas criptográficamente ligadas al contenido exacto de la solicitud y de un solo uso, circuit breakers persistidos con doble ventana temporal, leases distribuidos anti-doble-ejecución, y un gate de observabilidad→remediación con niveles de autonomía graduados y cooldown anti-loop.

---

## 🔬 2. ANTECEDENTES Y PROBLEMA TÉCNICO

### 2.1 El problema: auto-remediación sin gobernanza

Los sistemas de observabilidad moderna (Prometheus + Alertmanager, Datadog, New Relic, PagerDuty) son **write-only**: detectan y notifican, pero la remediación es manual o depende de runbooks estáticos. Cuando se introduce auto-remediación, surgen problemas de seguridad operativa:

- **Remediaciones destructivas no autorizadas**: un agente que "arregla" borrando datos, reiniciando servicios en producción o recompilando binarios puede causar más daño que la falla original.
- **Loops de reparación**: una alerta que no resuelve la causa raíz re-dispara la remediación infinitamente (alerta → restart → falla → alerta).
- **Doble ejecución concurrente**: múltiples instancias del orquestador o retries solapados ejecutan la misma reparación simultáneamente.
- **Alertas stale**: alertas agrupadas con retardo ejecutan restarts innecesarios sobre servicios ya saludables.
- **Falta de audit trail forense**: no queda registro de quién aprobó qué, cuándo, ni del resultado de la ejecución.

### 2.2 Limitaciones del estado del arte

- **AWS DevOps Guru / Azure Automanage**: remediación automática con playbooks fijos; sin aprobación humana granular por acción ni fingerprint de solicitud.
- **Rundeck / Ansible Automation**: orquestación de tareas con roles y approvals binarios (sí/no) — no hay clasificación de riesgo por tupla ni consumo de un solo uso.
- **Kubernetes operators (Litmus, Keptn)**: auto-remediación declarativa; la autorización es estática por recurso, no por acción evaluada en runtime.
- **LLM agents con tool use**: frameworks de agentes (LangGraph, CrewAI, AutoGen) ejecutan herramientas sin una capa de política de riesgo intermedia entre "el agente decidió" y "el sistema mutó".
- **Ningún sistema conocido** combina los cinco mecanismos de la Reivindicación 1 en un único loop cerrado con persistencia de estado.

---

## 🛡️ 3. REIVINDICACIONES DE PATENTE (PATENT CLAIMS)

### Reivindicación 1: Método de Remediación Autónoma con Gobernanza de Riesgo Jerárquica (Reivindicación Independiente)

**Claim**: Un método implementado por uno o más procesadores para la remediación autónoma de servicios distribuidos, que comprende:

1. **Clasificación de riesgo por tupla (agente, acción)**: recibir una solicitud de acción de remediación que identifica un agente ejecutor y una acción; clasificar la tupla (agente, acción) en uno de al menos cuatro niveles de riesgo ordenados — `read_only`, `safe_write`, `process_control` y `destructive` — donde toda tupla no explícitamente catalogada se clasifica por defecto como `destructive`, de modo que agregar una acción nueva al sistema exige su clasificación explícita o será tratada como destructiva;

2. **Puerta de autorización diferenciada por nivel**: para acciones de nivel `read_only` o `safe_write`, permitir la ejecución directa; para `process_control`, exigir una aprobación humana persistida salvo bypass explícito de configuración; para `destructive`, exigir siempre aprobación humana sin posibilidad de bypass por configuración;

3. **Aprobación humana de un solo uso ligada a fingerprint**: al recibir una solicitud que requiere aprobación, generar una entrada de aprobación con un fingerprint calculado como función del agente, la acción y los parámetros normalizados de la solicitud (excluyendo identificadores de sesión); deduplicar solicitudes pendientes con fingerprint idéntico; permitir que un autorizador apruebe o deniegue la entrada; y al re-ejecutar la tarea con el identificador de aprobación, verificar que la entrada esté aprobada, no expirada según un TTL configurable, y que el fingerprint recalculado coincida — consumiendo la aprobación marcándola como ejecutada de modo que no pueda reutilizarse;

4. **Verificación previa de salud (no-op sobre estado sano)**: antes de invocar la puerta de autorización, consultar el estado de salud del servicio objetivo; si el servicio ya responde saludable, abortar la acción como no-op sin crear entrada de aprobación ni consumir contadores de limitación;

5. **Circuit breaker persistido con doble ventana**: registrar cada ejecución de reparación en un estado persistente; rechazar nuevas reparaciones sobre un servicio cuando el conteo de reparaciones del mismo servicio en la última hora alcance un primer umbral, o cuando el conteo global de reparaciones en las últimas 24 horas alcance un segundo umbral; persistir el estado entre reinicios del proceso;

6. **Lease distribuido anti-ejecución duplicada**: adquirir un lease representado por un archivo creado atómicamente con semántica `create_new` antes de ejecutar acciones que mutan estado compartido, con tiempo de vida máximo y ruptura de leases huérfanos; liberar el lease al completar la acción;

7. **Auditoría append-only**: registrar cada solicitud, decisión de aprobación, resultado de ejecución y evento de ciclo de vida en un log de eventos y una base de datos de aprobaciones consultables, de modo que cada mutación del sistema quede asociada a una cadena causal verificable.

---

### Reivindicación 2: Loop de Observabilidad Cerrado con Despacho Gradual (Reivindicación Dependiente)

**Claim**: El método de la Reivindicación 1, caracterizado porque comprende además:

- Un agente de observabilidad que consulta periódicamente un gestor de alertas externo y recupera alertas activas con su severidad y etiquetas;
- Un mapeo determinista que traduce cada alerta a una o más tareas sugeridas dirigidas a agentes concretos de un registro de agentes;
- Un modo de auto-despacho opcional, deshabilitado por defecto, que ejecuta únicamente tareas de diagnóstico de una lista blanca verificada de agentes de solo-lectura mediante una llamada HTTP autenticada al propio servicio;
- Un mecanismo de cooldown por fingerprint de alerta que impide re-despachar la misma alerta dentro de una ventana temporal configurable, cortando loops de la forma alerta→despacho→alerta;
- Publicación de eventos de solicitud de reparación a un bus de eventos pub/sub para que otros componentes del sistema reaccionen o auditen el ciclo.

---

### Reivindicación 3: Reparación de Servicios por Reinicio, Rebuild y Recuperación de Locks (Reivindicación Dependiente)

**Claim**: El método de la Reivindicación 1, caracterizado porque las acciones de remediación comprenden:

- `health_sweep`: sondeo de salud de todos los servicios de una lista blanca de servicios reparables;
- `restart_sidecar`: identificación del proceso que escucha un puerto mediante inspección de la tabla de sockets del sistema operativo, terminación del proceso, relanzamiento del binario correspondiente con su configuración de entorno, y verificación de salud post-reinicio dentro de un timeout acotado;
- `rebuild_sidecar`: terminación del proceso seguido de recompilación del crate correspondiente y relanzamiento del binario resultante o del binario previo como fallback si la compilación falla;
- `clear_stale_locks`: eliminación de archivos de bloqueo cuyo tiempo de vida supere el umbral de validez del proceso que los creó;
- `disk_report` y `disk_cleanup`: reporte de uso de disco y limpieza de directorios regenerables, esta última clasificada `destructive` y por lo tanto siempre sujeta a aprobación humana.

---

### Reivindicación 4: Sistema con Persistencia de Estado de Reparación (Reivindicación Dependiente)

**Claim**: El sistema que implementa el método de la Reivindicación 1, caracterizado porque:

- El estado del circuit breaker se persiste en un archivo JSON con poda temporal de entradas mayores a 24 horas, sobreviviendo reinicios del proceso orquestador;
- Las aprobaciones se persisten en un almacén con capacidad máxima y política de poda de las entradas más antiguas, cada una con identificador único, fingerprint, agente, acción, parámetros, nivel de riesgo, estado (`pending|approved|denied|executed`), marca temporal de solicitud y decisión, y resultado de ejecución opcional;
- Las entradas de aprobación expiran tras un TTL configurable (default 24 horas), de modo que una aprobación no usada no permanece válida indefinidamente;
- Un kill-switch de configuración desactiva las acciones de escritura del agente de reparación sin afectar las acciones de solo-lectura.

---

### Reivindicación 5: Servicio de Gobernanza de Reparación como Plataforma (Reivindicación Dependiente)

**Claim**: El sistema de la Reivindicación 1, caracterizado porque la puerta de autorización y la cola de aprobaciones se exponen como endpoints de API REST que permiten a operadores humanos listar aprobaciones pendientes, aprobar o denegar cada una con registro del decisor, y consultar el resultado de ejecución, junto con una interfaz de usuario que visualiza la cola y permite la decisión interactiva — convirtiendo la gobernanza de auto-remediación en un producto administrable.

---

## 💼 4. POTENCIAL DE NEGOCIO Y VALUACIÓN DE MERCADO

- **Categoría de producto**: AIOps / Autonomous SRE con governance — "AI SRE con aprobación humana granular".
- **Mercado objetivo**: empresas que operan microservicios y no pueden o no quieren dar a un agente autonomía irrestricta sobre producción (fintech, healthcare, gobierno); MSPs que gestionan flotas de clientes.
- **Diferenciador comercial**: es el único sistema donde la auto-remediación es _opt-in por nivel de riesgo_ y cada acción destructiva queda ligada a una aprobación humana de un solo uso con audit trail — directamente vendible como feature de compliance.
- **Estado de implementación**: PROD — implementado y verificado en `rust-autonomous-sidecar` (:8084), con tests unitarios del clasificador y del gate, cola de aprobaciones expuesta vía API y UI.

---

## ⚠️ 5. NOTAS DE HONESTIDAD PARA ATTORNEY REVIEW

- Las cifras de límites (3 reinicios/hora, 8/día, TTL 10min de lease, TTL 24h de aprobación, cooldown 30min) son **parámetros configurables con defaults**, no constantes del claims — las reivindicaciones los recitan como "umbral configurable" deliberadamente.
- El bus de eventos usa Redis Streams con fallback in-process; la reivindicación 1.7 dice "log de eventos y base de datos de aprobaciones" — ambas existen (`repair_approvals.json`, stream `byebut:agent_events`, `event_hub` en memoria).
- No hay métricas de efectividad de reparación medidas aún — **no declarar accuracy ni reduction-of-MTTR en ningún filing** hasta medirlas.
- Prior art a revisar en FTO: Rundeck job approvals, OPA/Cedar policy engines, Kubernetes operators con remediation hooks, Temporal/Cadence human-in-the-loop workflows.
