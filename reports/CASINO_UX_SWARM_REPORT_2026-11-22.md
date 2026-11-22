# CASINO_UX_SWARM_REPORT — Fase UX casino delegada al enjambre (2026-11-22)

> Orquestador: Devin (supervisión, specs, verificación — sin código de producto).
> Ejecutor: rust-autonomous-sidecar :8084 (missions, goals, pipeline).
> Plan: `docs/CASINO_UX_SWARM_PLAN_2026-11-22.md`
> Gaps/lecciones persistidas por el swarm: `docs/CASINO_UX_GAPS_2026-11-22.md`

## 1. Resumen ejecutivo

La fase corrió end-to-end y el resultado más valioso es **diagnóstico de
capacidad real del enjambre**, no features nuevas: la mayor parte del game
feel P0 **ya estaba implementada** (commits 36087325/1db56de2), el baseline
del motor está sano, y se detectaron dos límites serios del swarm
(estabilidad + código a ciegas) que quedaron documentados para que persistan.

## 2. Línea de tiempo de ejecución

| Hora (UTC) | Acción                                        | Resultado                                                   |
| ---------- | --------------------------------------------- | ----------------------------------------------------------- |
| 03:31      | Mission `casino-ux-baseline` (background)     | Task perdida: sidecar se reinició ~03:39                    |
| 03:36      | Goal1 game-feel (background)                  | Task perdida en el mismo restart                            |
| 03:40      | Mission baseline re-despachada (`-r2`)        | ✅ 4/4 steps OK en 98s                                      |
| 03:42      | Goal1 re-despachado (`-r2`)                   | ✅ "success" pero plan = solo investigación                 |
| 03:46      | Goal2 avatar/audio/lobby (`-r3`)              | ⚠️ sidecar se reinició ~04:01; dejó escrituras destructivas |
| 04:02      | Restore de archivos rotos por codegen         | ✅ `git checkout` de casinoAudio.ts + avatars.tsx           |
| 04:03      | WorkspaceWriterAgent escribe doc de lecciones | ✅ `docs/CASINO_UX_GAPS_2026-11-22.md` (3219 bytes)         |

## 3. Baseline del motor (verificado por el swarm)

- `CasinoGameAgent list`: catálogo vivo — builtins slots (olympus/classic/
  megaways/fruity), ruleta ×3, crash, dice, baccarat + 1 juego generado por
  Ollama (`byebut-roulette-roulette-vintage`). Pozos vivos: olympus 1004,
  fruity 516, megaways 2000, classic 564.
- `get byebut-slots-olympus`: manifest + `server_seed_commit` + `next_nonce`
  - `pot` — provably-fair operativo.
- `WiringAuditAgent`: summary global sin fallos críticos nuevos.
- `RepoInspectorAgent`: 12.832 archivos escaneados (lento: ~81s — patrón
  útil solo con target_path acotado).

## 4. Hallazgo clave: el P0 ya existía

Al auditar el código real, los 5 items P0 del research doc (§7) **ya están
implementados** desde el 2026-11-20/21: win count-up + winTick, reelTick,
pre-bounce, hitstop, balance delta, sessionNet, RTP llano, crash polish.
El research doc quedó desactualizado en su sección P0 (no se marcó como
hecho). Pendiente real: avatar procedural mejorado, winTier+ducking de
audio, lobby featured/search/fuzzy, celebration tiers, reality check.

## 5. Incidente: escrituras destructivas del codegen

Goal2 asignó CodeGenerationAgent y este **sobrescribió archivos existentes
a ciegas** (no ve el contenido actual):

- `casinoAudio.ts`: 237 líneas → 27 líneas inválidas (`import { useEffect }`
  en `.ts`, sin exports). Rompe a todos los consumidores.
- `avatars.tsx`: ~250 líneas → ~34. Pierde AvatarFace completo.

Ambos restaurados con `git checkout`. **Estado final: árbol limpio en paths
casino.** El `codegen_verifier` (ts.transpileModule) es solo sintaxis — no
atrapó el desastre; la verificación real es `tsc --noEmit` + revisión de diff.

## 6. Estabilidad del sidecar

`:8084` se reinició **2 veces** durante ejecución de goals (~15-20 min,
sospecha: carga Ollama en CPU por PlanningAgent/codegen). Las tasks
background son in-memory → el restart las pierde (404). Las missions
explícitas livianas (baseline, docs) funcionaron perfecto.

## 7. Qué persistió (aprendizaje del enjambre)

- `.agents/missions/casino-ux-baseline.json` — misión versionada reutilizable.
- `docs/CASINO_UX_SWARM_PLAN_2026-11-22.md` — plan de fase.
- `docs/CASINO_UX_GAPS_2026-11-22.md` — **escrito por el propio swarm**
  (WorkspaceWriterAgent): estado real + 5 lecciones operativas
  (no Overwrite de archivos grandes, verifier débil, goals derivan a
  read-only, tasks in-memory, missions > goals para trabajo conocido).
- Eventos `mission.completed`/`goal` en event_hub + training data del swarm.

## 8. Recomendación para la próxima fase (ejecutable ya)

1. Edits en archivos existentes → **PatchAgent** con search/replace exactos
   (atómico, EOL-safe) — specs generadas por un agente que lee archivos o
   por humano. NUNCA CodeGenerationAgent Overwrite en archivos >150 líneas.
2. Componentes nuevos autocontenidos → CodeGenerationAgent Create (seguro,
   pero requiere wiring posterior).
3. Cada tanda: mission baseline → pipeline explícito → `tsc --noEmit` →
   DiffReviewAgent → reporte. Tasks chicas para evitar el restart.

## 9. Estado final verificable

- `git status` en paths casino: **limpio** (sin cambios de código).
- Docs nuevos sin trackear: plan + gaps + mission baseline.
- Sidecars: :8080/:8084/:8087/:8090/:11434 todos healthy post-restart.
