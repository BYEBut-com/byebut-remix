# Decision: Polifonía de lenguajes vs Rust-everywhere

**Date**: 2026-12-02
**Decision ID**: POLYGLOT-VS-RUST-001
**Status**: Approved
**Contexto**: consulta al predictor (:8087 `strategic-query`, depth=deep, job `c9eee99c`) + análisis técnico directo.

## Context

ByeBut tiene su núcleo en Rust (9 sidecars: :8084 agentes, :8087 predicción, :8083 media, :8091 core, etc.) pero los productos-sonda (AbisaliS, ConsenShield) y la UI (`landing-next`) son TypeScript/Next.js. Surgió la pregunta: ¿conviene portar todo a Rust por coherencia, o mantener cada repo en su mejor lenguaje?

El predictor respondió (confidence 0.335, dominio resolvió "general" — baja confianza estadística pero análisis LLM razonado): **mantener arquitectura poliglota**. Evidencia que recopiló: `@swc/core` (Rust compilando TS en producción), `@temporalio/core-bridge` (sidecar Rust sirviendo SDK Node), `@codemirror/lang-rust` (coexistencia asumida por la comunidad), y detectó que ByeBut ya opera híbrido en producción (Express TS :3002 → sidecars Rust).

## Decision

**Políglota por capas — Rust donde performance/correctness importa, TypeScript donde ecosistema/velocidad de producto importa.**

| Capa                                               | Lenguaje           | Razón                                                                  |
| -------------------------------------------------- | ------------------ | ---------------------------------------------------------------------- |
| Sidecars Rust (:8084, :8087, :8083, :8091…)        | Rust               | Concurrencia sin GC, binario único, latencia predecible, ya construido |
| `rust-sidecar` monolito L1                         | Rust               | Ya existe, no tocar                                                    |
| Productos-sonda (AbisaliS, ConsenShield, IAgentAI) | TypeScript/Next.js | Ecosistema React/auth/payments/SEO; el puente es HTTP al sidecar Rust  |
| `landing-next` (UI ByeBut)                         | TypeScript         | Yew/Leptos/Dioxus existen pero con <10% del ecosistema de Next.js      |

## Regla operativa para código nuevo

1. **NO portar repos existentes a Rust** — reescritura de ~50K líneas sin ganancia de usuario final.
2. Feature compute-bound o 24/7 → **sidecar Rust nuevo** que expone HTTP; el consumidor queda en TS.
3. Si una feature TS muestra un hotspot real de performance → **extraer esa pieza** a sidecar Rust, no reescribir el repo.
4. El swarm multi-root (`BYEBUT_WORKSPACE_ROOTS`) permite que agentes escriban en cualquier repo registrado sin importar su lenguaje.

## Consecuencias

- El puente AbisaliS→:8087 se implementa como `server/forecastBridge.ts` (TS) llamando por HTTP a `:8087` — AbisaliS NO se porta.
- Criterio de decisión futuro: impacto en usuario vs esfuerzo de migración; benchmarks concretos antes de cualquier port.

## Review Date

2027-06-02 (o ante el primer hotspot de performance real en un repo TS)
