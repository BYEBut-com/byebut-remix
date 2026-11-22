# CASINO_UX_SWARM_PLAN — Plan de fase UX casino delegada al swarm

> Fecha: 2026-11-22. Orquestador: Devin (solo supervisa, no escribe código de producto).
> Ejecutor: enjambre `rust-autonomous-sidecar` :8084 (missions + goal pipeline).
> Objetivo del humano: elevar el casino (ByeBut Games, play-money/B2B) a nivel
> "premium vendible" — game feel, UI, audio, loop de sesión completo — para que
> una empresa que evalúe el producto sienta seriedad y craft.

## 0. Alcance verificado en disco (análisis previo)

| Capa                          | Archivos                                                                                    | Estado                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Motor Rust                    | `rust-game-dev-sidecar/src/modules/casino/` (games/, rng.rs, manifest.rs) + `api/casino.rs` | Sólido: 10 builtins, provably-fair, pozos, stats                 |
| Vitrina                       | `landing-next/src/app/ide/casino/page.tsx` → `components/ide/casino/`                       | 12 componentes, ~4.7K líneas, ya "por encima del promedio indie" |
| Audio                         | `src/lib/casinoAudio.ts` (237 líneas, WebAudio sintetizado)                                 | Completo; faltan `reelTick`, `winTick`, ducking                  |
| Pacing                        | `components/ide/casino/gameFeel.ts` (PACING + useCountUp)                                   | Base correcta (timings NetEnt/Rise)                              |
| Host/3D                       | `CasinoHost.tsx`, `CasinoScene3D.tsx`, `AvatarFace`                                         | Procedural; avatar mejorable (blink/eye-track/drag)              |
| Panel hub                     | `CasinoPanel.tsx` (1228 líneas)                                                             | Catálogo+créditos+verify+skins; faltan featured/search/fuzzy     |
| Docs                          | `docs/CASINO_GAME_FEEL_RESEARCH.md` (470 líneas)                                            | **Ya contiene el gap analysis P0/P1/P2 con timings**             |
| Negocio                       | `docs/CASINO_B2B_PLAYBOOK.md`                                                               | ICP, pricing, diferenciador provably-fair                        |
| Landing `/casino`             | `src/app/casino/page.tsx` + `config/landings/casino-config.ts`                              | **OTRO producto** (eco-dimming B2B) — NO tocar en esta fase      |
| Dashboard `/dashboard/casino` | page.tsx                                                                                    | Dashboard de métricas eco-dimming — fuera de scope               |

**Regla de scope**: esta fase trabaja SOLO el vertical de juegos
(`/ide/casino` + `components/ide/casino/` + `lib/casinoAudio.ts` + docs
relacionados). No se toca la landing eco-dimming ni el dashboard de métricas.

## 1. Brechas priorizadas (de CASINO_GAME_FEEL_RESEARCH §7 — la "predicción")

### P0 — alto impacto / bajo esfuerzo

1. Win count-up con audio sincronizado (Starburst effect) — hoy `total_win`
   aparece de golpe. Counter eased + `casinoAudio.winTick(step)`.
2. Pre-bounce de rodillos (~30–50ms hacia atrás antes del spin).
3. `reelTick` durante el spin (~cada 120ms o por celda).
4. Balance delta animation en CasinoPanel (count-up + flash 300ms).
5. Hitstop 80–150ms antes de reveals grandes (jackpot/big-win).

### P1 — impacto medio

6. Anticipación hold/creep explícita (parcialmente hecha — documentado honesto).
7. Avatar procedural mejorado: blink 2.5–6.5s, eye-tracking al cursor, emotes,
   drag con inercia.
8. Provably-fair drawer pulido (commit hash + client seed + verify, progressive
   disclosure) — parcialmente hecho.
9. Session net position + RTP tooltip en lenguaje llano — HECHO 2026-11-20.
10. Crash polish: history strip color-coded + marcador cashout + slow-mo
    pre-bust — HECHO 2026-11-20.
11. Sound tiering por ratio win/bet + ducking.

### P2

12. Avatar GLB real (Tier B research §3.3) — solo si hay asset.
13. Lobby polish: featured rotativo, badges, búsqueda fuzzy, filtro volatilidad.
14. Reality check opt-in de sesión.
15. Celebration rig formal con más tiers (25×/50×/100×).

## 2. División del trabajo swarm

| Fase              | Mecanismo                                                             | Agentes                                                                       | Output                                         |
| ----------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------- |
| A. Baseline       | `POST :8084/api/v1/subagents/mission/casino-ux-baseline` (background) | RepoInspectorAgent, CasinoGameAgent ×2, WiringAuditAgent                      | `reports/`-style JSON en la respuesta del task |
| B. Implementación | `POST :8084/api/v1/subagents/goal` (background, auto_execute)         | PlanningAgent → CodeGenerationAgent / DocumentWriterAgent / UnitTest / Review | código + docs + verify                         |
| C. Verificación   | `GET /api/v1/subagents/tasks/{id}` + `git diff` (orquestador)         | TestExecutionAgent / SemanticReviewAgent / DIANA                              | diff revisado                                  |
| D. Reporte        | orquestador compila                                                   | —                                                                             | `reports/CASINO_UX_SWARM_REPORT_2026-11-22.md` |

## 3. Enseñanza al swarm (regla del humano)

- El orquestador NO escribe código de producto. Solo specs, planes, docs y
  supervisión.
- Si un step se detiene o falla: se le reinyecta conocimiento (paths exactos,
  nombres de funciones, valores de timing del research doc, contratos de
  `casinoAudio`/`gameFeel`) vía nuevo goal/mission o `step_parameters`.
- El goal pipeline ya tiene repair loop (reintenta codegen con el error real).
  Si se agota, el humano-orquestador eleva la instrucción, no el código.
- Todo queda persistido: missions versionadas en `.agents/missions/`, eventos
  en `.nervio/`, learnings en `.agents/training/canonical/self_generated/`.

## 4. Criterios de aceptación de la fase

- [ ] Mission baseline completa con catálogo no vacío y wiring sin fallos críticos.
- [ ] Al menos los 5 items P0 implementados O documentados honestamente como
      bloqueados (con razón técnica, no silencio).
- [ ] `npx tsc --noEmit` (o el typecheck disponible en landing-next) sin errores
      nuevos en archivos casino.
- [ ] Ningún archivo casino existente queda peor que antes (diff revisado).
- [ ] Reporte final con: qué hizo cada agente, qué falló, qué se enseñó,
      estado final verificable.

## 5. Riesgos conocidos (honestidad)

- **CodeGenerationAgent escribe archivos COMPLETOS sin ver el original**
  (qwen2.5-coder 7b/14b vía Ollama). Para archivos grandes existentes
  (`SlotsMachine.tsx` 639 líneas, `CasinoPanel.tsx` 1228) una reescritura
  ciega puede degradar funcionalidad aunque pase `tsc`. Mitigación en el
  goal: preferir cambios acotados, archivos nuevos, y verificación por diff.
- PatchAgent existe pero requiere search/replace exacto — si el swarm lo
  necesita, la "enseñanza" es proveer el spec preciso.
- Sidecars corriendo: :8080 (sidecar), :8084 (autonomous), :8087 (prediction,
  ONLINE aunque AGENTS.md lo marque offline), :8090 (game-dev, requiere
  X-Sidecar-Key — el agente lo maneja solo).
