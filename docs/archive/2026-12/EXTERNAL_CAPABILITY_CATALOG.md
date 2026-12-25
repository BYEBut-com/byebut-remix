> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Catalogo de capacidades externas

**Fecha:** 2026-09-09
**Alcance:** inspeccion de solo lectura de `IAgentAI`, `dEEp FakE/ConsenShield` y `utheux`.

## Regla de integracion

No se copian repositorios completos. Cada capacidad debe tener:

- procedencia y licencia verificadas;
- responsabilidad unica;
- interfaz compatible con el Rust Sidecar;
- evidencia de funcionamiento;
- tests propios o adaptados;
- limites de seguridad y privacidad;
- decision explicita de integrar, adaptar, mantener separada o descartar.

La documentacion de los proyectos es evidencia historica hasta que el codigo vivo y los
comandos actuales confirmen sus afirmaciones.

## Mapa de origen

| Capacidad                        | Origen                                            | Evidencia observada                                         | Destino propuesto                  | Estado                     |
| -------------------------------- | ------------------------------------------------- | ----------------------------------------------------------- | ---------------------------------- | -------------------------- |
| Proteccion de rutas sensibles    | IAgentAI `src/protector.ts`, `patterns.ts`        | Implementacion TypeScript con modos `block`/`ask`           | `SecuritySentry` y `Policy Engine` | Adaptar                    |
| Escaneo de secretos en contenido | IAgentAI `src/secretScanner.ts`                   | Reglas AWS, OpenAI, GitHub, Stripe, PEM, Slack y JWT        | `code_evolution::security_scanner` | Adaptar y ampliar          |
| Alertas de lectura sensible      | IAgentAI `src/readProtector.ts`                   | Evento VS Code con deduplicacion temporal                   | IDE y auditoria de herramientas    | Adaptar                    |
| Whitelist temporal               | IAgentAI `src/whitelist.ts`                       | Excepcion por path y TTL                                    | Aprobacion temporal de herramienta | Adaptar con actor y hash   |
| Auditoria JSONL                  | IAgentAI `src/auditLog.ts`                        | Registro de operaciones bloqueadas                          | `RunEvidence` / ledger             | Adaptar                    |
| Cadena de custodia               | ConsenShield `app/services`, `app/core/crypto.py` | Arquitectura documentada; requiere verificacion ejecutable  | Evidence Ledger                    | Reusar patrones, no claims |
| Cifrado de payload sensible      | ConsenShield `app/core/security.py`               | AES-GCM documentado                                         | `crypto_envelope`                  | Comparar antes de unificar |
| Firma y hash forense             | ConsenShield `app/core/crypto.py`                 | RSA-PSS/SHA-256 documentados                                | Certificados y evidencia           | Investigar compatibilidad  |
| Workflows con retry/backoff      | ConsenShield `takedown_worker.py`                 | Implementacion reportada en deuda tecnica                   | Runtime de tareas                  | Extraer interfaz           |
| Memoria sensible                 | ConsenShield `security_engine.py`                 | Shredding de buffers; limitacion conocida de strings Python | Modulo de manejo sensible          | Investigar en Rust         |
| Auditoria UX y saliency          | Utheux `src/modules/audit`                        | Arquitectura y servicios descritos                          | Capacidad de auditoria de producto | Adaptar como servicio      |
| ROI y priorizacion               | Utheux `src/modules/roadmap`                      | Servicios descritos y tipos canonicos                       | Decision Engine / roadmap          | Adaptar                    |
| Generacion de roadmap y PR       | Utheux `src/modules/roadmap`, GitHub services     | Flujo descrito; integracion actual por verificar            | Application Factory                | Verificar y adaptar        |
| Repositorios intercambiables     | Utheux `src/core`, `src/services/repositories`    | Interfaces y separacion por capas                           | Adapters del Sidecar               | Reusar patron              |
| Code splitting y medicion        | Utheux `vite.config.ts`, reportes                 | Reportado; status historico contiene discrepancias          | Tool de performance                | Verificar antes de afirmar |

## Duplicaciones ya existentes en ByeBut

El Rust Sidecar ya contiene capacidades relacionadas con:

- `agent_interface::security_sentry`;
- `modules::crypto_envelope`;
- `modules::data_loss_prevention`;
- `modules::data_sovereignty`;
- `code_evolution::security_scanner`;
- `autonomous::run_orchestrator`;
- `autonomous::adaptive_decision`;
- `autonomous::staging`;
- `modules::policy_validator`;
- `modules::command_executor` y `modules::file_system`.

No se debe crear un segundo scanner criptografico, un segundo policy engine o un segundo
ledger sin comparar primero sus contratos, amenazas y tests.

## SA<>

Unificar el concepto de operacion protegida:

````text
actor + account + project + workspace + tool + operation + target + content_hash
    -> policy evaluation
    -> allow | deny | approval_required
    -> evidence

```text
La regla de IAgentAI de `fail open` ante errores no debe copiarse para operaciones
sensibles. En el Sidecar, un error de validacion debe fallar cerrado.

### 2. Secret scanning con procedencia

Comparar las reglas de IAgentAI con el scanner Rust actual y conservar:

- nombre de regla;
- ubicacion;
- match ofuscado;
- severidad;
- confianza;
- hash del archivo;
- evidencia de la version de reglas.

Las reglas son heuristicas: una coincidencia no prueba por si sola que un valor sea un
secreto valido.

### 3. Evidence Ledger

Extender `RunEvidence` sin persistir secretos ni datos privados. El ledger debe guardar
hashes, fuente, actor, accion, timestamp, resultado y nivel de evidencia.

### 4. Decision and ROI adapter

Incorporar el patron de Utheux para expresar una recomendacion como:

```text
problema + impacto + probabilidad + esfuerzo + riesgo + reversibilidad -> prioridad

```text
Toda cifra comercial o de conversion debe quedar marcada como observada, inferida o
propuesta hasta tener medicion real.

### 5. Async capability runtime

Extraer de ConsenShield una interfaz de tareas con idempotency key, retry policy,
backoff, timeout, cancellation y resultado auditable.

## Proyectos que se mantienen separados por ahora

- `IAgentAI`: puede seguir siendo extension de VS Code y cliente visual del Policy Engine.
- `ConsenShield`: mantiene su dominio forense y legal; no se mezclan tablas ni claims.
- `utheux`: mantiene su producto CRO; sus servicios de UX/ROI se adaptan por interfaz.

## Criterio de madurez

- **Observed:** existe en codigo, documento o comando reproducible.
- **Inferred:** conclusion razonada a partir de evidencia observada.
- **Proposed:** idea de integracion aun no probada.
- **Validated:** prueba reproducible en el workspace destino.

Este catalogo es una guia de integracion, no una afirmacion de que todas las capacidades
externas esten listas para produccion.

## Mapa de mercados y adaptadores

El runtime no debe convertirse en una aplicacion distinta por industria. Cada mercado usa
un adaptador de dominio sobre la misma raiz:

```text
fuentes -> evidencia -> calculo -> validacion -> instrumento -> decision

```text
Mercados iniciales del control plane:

```text
software-engineering       agricultura              hemp-biomass
ux-cro                      reforestacion           renewable-energy
water                       logistics               manufacturing
finance                     insurance               compliance
health-wellbeing            education               cybersecurity
forensics                   government-public-sector
real-estate-construction    retail-ecommerce        media-creative
space-aerospace             research-biotech

```text
Cada adaptador debe declarar:

```text
family
stage: ready | pilot | research
data_sources
capabilities
evidence_requirements
outputs
methodology
jurisdiction

```text
El cáñamo es un caso piloto de biomasa y activos ambientales. No es el límite del producto
ni una afirmación de que un certificado tenga valor financiero o regulatorio sin metodología,
revisión independiente y jurisdicción aplicable.
````
