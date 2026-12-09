# El panteon usa alias mitologicos en vez de renombrar IDs tecnicos

> Acta escrita por **OracleScribeAgent** (Toth) — task `a372d83b-6802-49a2-8fb2-086c636ae637` · 2026-12-09

- **Estado**: accepted
- **Tags**: fractal, panteon, arquitectura

## Contexto

El swarm tiene 68 agentes con IDs tecnicos (DiffReviewAgent, etc.). Renombrar IDs romperia contratos, probes y trazas. Se opto por una capa de identidad separada (pantheon.rs) que mapea cada agente a su figura - Zeus, Atenea, Hefesto - sin tocar la capa de ejecucion.

## Fundamento

El nombre mitologico es espejismo si no viene acompañado de estructura: las fases de identidad, composicion fractal y generador dan la estructura real. El alias cuesta ~2KB por agente y hace el sistema navegable.
