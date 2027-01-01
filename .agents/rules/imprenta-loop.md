# Regla: IMPRENTA_LOOP — el método probado en Studio (2026-12-31)

> Nace de la sesión que llevó `/studio` de "pipeline que fallaba en silencio"
> a "loop verde de punta a punta". Complementa `pipeline-loop.md` (fases) y
> `three-lenses-verification.md` (qué cuenta como verdad). Esta regla define
> **cómo se ataca un flujo roto de principio a fin**.

## El loop obligatorio

Para cada flujo/feature que se declara funcionando:

1. **Recorrer el loop completo de verdad** — no una etapa: prompt → interpretación
   → generación → verificación → persistencia → salida visible (UI/galería/ZIP).
2. **Probar qué falla** — ejecutar el camino real (API en vivo, no lectura de código).
3. **Encontrar la causa raíz** — el síntoma no es la causa. Log + disco + endpoint vivo.
4. **Resolver** — el fix más chico que ataca la raíz, no el síntoma.
5. **Re-probar** — misma entrada, verificar que el check que fallaba ahora corre
   y pasa. Si falla otra cosa, volver al paso 2 con la siguiente inconsistencia.
6. **Seguir** — no parar en el primer verde: hay más eslabones (persistencia,
   galería, descarga, repair, timeout). Se cierra cuando el loop ENTERO funciona.

## Principios probados (doctrina)

### 1. LLM entiende, la imprenta construye

El LLM local **nunca escribe el artefacto completo** — extrae intención
(JSON chico y validable) y un compilador/motor determinista expande.
Mismo patrón que byebut-sculpt: el modelo elige parámetros, el motor escupe
el resultado en ms. Pedirle al LLM que escriba ~1400 tokens de JSON estructurado
en CPU = 138s + output inválido (bug real medido). Pedirle ~200 tokens de
intención = ~55s y válido.

### 2. Determinista primero, LLM después

En toda cadena de reparación/mejora: primero transforms mecánicos
(imports faltantes, unused vars, implicit any, schemas, sanitización),
después el LLM solo para lo que el determinista no puede razonar.
El LLM repair reescribe archivos enteros: minutos por archivo en CPU local.

### 3. Verificación REAL o nada

Un check que no corrió no es un check que falló — es un check que **mintió**.
Bug real: `npm run type-check` sin `node_modules` fallaba en 1s y el sistema
reportaba "typecheck failed" + intentaba reparar código sano. Regla:
- Antes de confiar en un gate, verificar que la herramienta EXISTE en el entorno
  (`tsc`, `ffmpeg`, binarios) — no asumir.
- Si un paso "falla instantáneamente", sospechar infra antes que código.
- Reportar honestamente qué no se pudo verificar.

### 4. Sin GPU, sin remoto, todo local

- Modelos: runners llama.cpp locales vía **ByeMind** (`rust-llm-sidecar`, :8092).
  `qwen2.5:1.5b-instruct` y `qwen3.5:4b` instalados. NO hay `qwen2.5-coder:7b`.
- Embeddings: `nomic-embed-text` (caché semántica + RAG battery).
- Motores deterministas: byebut-sculpt (3D), GeneratorEngine (apps),
  SovereignRenderEngine (imagen), rust-sidecar+ffmpeg (video).
- Env canónico: `BYEMIND_URL` > `OLLAMA_URL` > default. Ambos apuntan a :8092.

### 5. Migraciones y persistencia son parte del loop

Una feature no está "hecha" hasta que el dato persiste y se puede leer de
vuelta (tabla existe en la DB local, no solo en migraciones). El cache
en memoria no es persistencia.

## Anti-patrones prohibidos

- Declarar un flujo "funciona" sin haber ejecutado el camino real completo.
- Arreglar el síntoma (retry, timeout más largo, fallback silencioso) sin
  encontrar la causa raíz.
- Dejar fallos "no bloqueantes" sin registrarlos — se reportan en el resumen.
- Pedirle al LLM tareas que un motor determinista ya resuelve mejor.

## Referencias del caso fundacional

- `server/services/promptInterpreter.ts` — arquitectura imprenta (intent → compile)
- `server/services/deterministicRepair.ts` + `llmRepairLoop.ts` — orden de repair
- `server/services/advancedGeneratorIntegration.ts` — junction node_modules + orden repair
- `server/services/verificationPipeline.ts` — timeouts reales (240s typecheck)
- `supabase/migrations/20261115000000_missing_pool_tables.sql` — tablas faltantes
