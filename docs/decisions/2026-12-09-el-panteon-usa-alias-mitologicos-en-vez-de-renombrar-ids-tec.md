# El panteon usa alias mitologicos en vez de renombrar IDs tecnicos

> Acta escrita por **OracleScribeAgent** (Toth) — task `620db1eb-e1f8-47af-a9ac-26c575277877` · 2026-12-09

- **Estado**: accepted
- **Tags**: fractal, panteon, arquitectura

## Contexto

El swarm tiene 68 agentes con IDs tecnicos (DiffReviewAgent, etc.). Renombrar IDs romperia contratos, probes y trazas. Se opto por una capa de identidad separada (pantheon.rs) que mapea cada agente a su figura - Zeus, Atenea, Hefesto - sin tocar la capa de ejecucion.

## Fundamento

El nombre mitologico es espejismo si no viene acompañado de estructura: las fases de identidad, composicion fractal y generador dan la estructura real. El alias cuesta ~2KB por agente y hace el sistema navegable.
