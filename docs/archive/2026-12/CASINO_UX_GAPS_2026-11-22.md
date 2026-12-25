> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# CASINO_UX_GAPS — Estado real de la UX casino y lecciones del swarm (2026-11-22)

> Generado por orquestación Devin + swarm rust-autonomous-sidecar (:8084).
> Ver plan: docs/CASINO_UX_SWARM_PLAN_2026-11-22.md

## 1. Estado verificado (post-ejecución)

### YA implementado (commits 36087325 / 1db56de2, 2026-11-20/21)

- Win count-up eased + winTick sincronizado (SlotsMachine.tsx)
- reelTick cada ~120ms durante spin (casinoAudio.ts + SlotsMachine)
- Pre-bounce ~12px/50ms antes del spin
- Hitstop ~130ms antes de celebración grande
- Balance delta animation + sessionNet + RTP tooltip llano (CasinoPanel)
- Crash: history strip color-coded + slow-mo pre-bust (research P1 #10)
- Anticipación hold/creep en último rodillo (P1 #6, honesto: no cell-by-cell)

### Pendiente real (lo que falta de verdad)

- Avatar procedural: blink 2.5-6.5s, eye-tracking al cursor, emotes, drag con inercia (P1 #7)
- Audio: winTier(ratio) formal + ducking del master al hablar host (P1 #11)
- Lobby: featured/recientes, badges NEW/HOT, búsqueda fuzzy, filtros por tipo (P2 #13)
- Celebration rig formal con tiers 25x/50x/100x (P2 #15)
- Reality check opt-in de sesión (P2 #14)
- Avatar GLB real (P2 #12, requiere asset externo)

## 2. LECCIONES DEL SWARM (persistir — no repetir el error)

1. **CodeGenerationAgent reescribe archivos COMPLETOS a ciegas** (no ve el
   contenido actual; build_prompt no incluye el archivo existente). En esta
   fase destruyó casinoAudio.ts (237→27 líneas inválidas) y avatars.tsx
   (250→~34 líneas). REGLA: nunca Overwrite de archivos existentes >150
   líneas sin spec línea a línea; preferir Create de archivos nuevos o
   PatchAgent con search/replace exactos.
2. **codegen_verifier usa ts.transpileModule = solo sintaxis**, no typecheck
   real ni validación de exports. Un archivo puede "pasar" y romper imports.
   Verificación real = `npx tsc --noEmit` en landing-next + git diff review.
3. **El goal pipeline deriva a agentes read-only**: PlanningAgent eligió
   RepoInspector/Documentation/WebSearch/Insights para un goal de
   implementación (goal1). Para código hace falta pipeline/mission con
   agent_name explícito o un goal que nombre CodeGenerationAgent.
4. **El sidecar :8084 se reinició 2 veces durante goals pesados** (~15-20min,
   carga Ollama CPU). Las tasks background son IN-MEMORY: un restart pierde
   el task_id (404). Mitigación: tasks más chicas, no paralelizar goals
   pesados, y re-despachar si 404.
5. **Mission baseline funcionó perfecto**: mission explícita
   (.agents/missions/casino-ux-baseline.json) → 4/4 steps OK en 98s.
   Patrón ganador: missions deterministas para auditoría; goals solo
   para exploración.

## 3. Recomendación de ejecución para la próxima fase

- Edits quirúrgicos → PatchAgent (search/replace exacto, atómico, EOL-safe)
  con specs generadas por un agente que SÍ lee archivos (RepoInspector/
  DiffReview) o por humano.
- Archivos nuevos autocontenidos → CodeGenerationAgent Create (seguro).
- Archivos existentes grandes → NUNCA codegen Overwrite; sí PatchAgent.
- Cada fase: baseline mission → pipeline explícito → tsc --noEmit →
  SemanticReviewAgent/DiffReviewAgent → reporte.
