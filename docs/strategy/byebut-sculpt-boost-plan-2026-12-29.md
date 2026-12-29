# Motor 3D (byebut-sculpt) — Plan de potenciación

**Fecha**: 2026-12-29 (UYT)
**Estado**: ✅ PLAN + TOP-1 + PASO 2 IMPLEMENTADOS (fem/sheet portados y expuestos vía media-sidecar)
**Alcance pedido**: las 4 capas — integración ByeBut, addon 3D printing, core del motor, addon Unreal Engine.
**Método**: oráculo/predictor (:8087) → scraping GitHub/crates.io/arXiv (research service) → PlanningAgent (:8084, plan_id `cbc82812-53bc-484c-8dd7-fe94b9e403db`) → verificación contra disco.

## Evidencia recolectada

| Fuente | Hallazgo |
|---|---|
| Oráculo :8087 `unified/predict` | Devolvió predicciones genéricas de codebase (CDN, DB) — sin dominio 3D. Declarado `oracle_unavailable` para priorización fina; se usó como consulta registrada. |
| GitHub research (`github_repos`/`github_readmes`) | `wrong-nebula/sculta` ★41.7k — motor Rust puro para agentes, **proyecto padre del fork**. Ecosistema de forks: `bharinosha/sculta`, `sculta-rattle`, `Marmor`, `Edge-Sculta`. |
| crates.io research | `ogeom-*` (suite B-rep pure Rust), `haecceity` (reader STEP exacto), `meshbrep` (B-rep desde mesh), `oxideav-step` (STEP/AP242), `brepkit-io`, `csgrs` (CSG por BSP). |
| arXiv research | MIRAGE-CAD, CAD-MLLM — generación de programas CAD ejecutables (alimenta el roadmap "LLM→script"). |
| Disco: `git fetch` byebut-sculpt | Fork de Sculta 0.4.6 (2026-12-10), ahora v0.9.1 propio. **Upstream Sculta va v0.4.6→v0.6.0 con 590 commits que el fork NO tiene**, incluyendo 2 crates nuevos: `sculta-fem` y `sculta-sheet`. |
| Disco: rust-media-sidecar | La integración ByeBut ya NO es "tonta": `byebut_templates.rs` (50+ templates paramétricos), `byebut_scene.rs`, `byebut_cad.rs`, `byebut_textures.rs` — 2.763 líneas. El doc `byebut-sculpt-sovereign-3d.md` quedó viejo. |

## Lo implementado esta sesión (top-1)

**Port de `sculta-fem` y `sculta-sheet` → `byebut-sculpt-fem` y `byebut-sculpt-sheet`** (crates opt-in, fuera de `default-members`, mismo patrón que `byebut-sculpt-print`):

- `byebut-sculpt-fem`: análisis estructural estático (elementos H8, solver PCG) — tensiones von Mises, deflexión, factor de seguridad. Binario propio + modo `mcp`.
- `byebut-sculpt-sheet`: matemática de doblado de chapa, unfold DXF plano R12 por capas, fold analítico watertight con export STEP.

**Verificación**: `cargo build` ✅ · `cargo test` 9/9 fem + 2/2 sheet ✅ · `cargo check --workspace` ✅ · smoke `--help` de ambos binarios ✅. Docs: `NOTICE.md` (entrada 0.9.2) y `ROADMAP.md` actualizados.

## Roadmap priorizado (próximas sesiones)

| # | Item | Capa | Esfuerzo | Valor |
|---|------|------|----------|-------|
| 1 | **Sync selectivo con upstream Sculta**: evaluar cherry-pick de perf passes (BVH4 SIMD, Passes 1-46) y fixes MCP/CLI/export de v0.4.6→v0.6.0. Merge completo NO recomendado (590 commits entrelazados + divergencia propia del fork). | Core | Alto | Alto — upstream triplicó actividad; hay que pisar el drift antes de que crezca. |
| 2 | ✅ **Exponer fem/sheet al producto**: endpoints en rust-media-sidecar como path-deps directas (sin binarios): `POST /api/v1/media/byebut-fem/{materials,check}` + `POST /api/v1/media/byebut-sheet/{materials,bend,unfold,fold}`. Módulos `byebut_fem.rs`/`byebut_sheet.rs`, outputs DXF/STEP en `outputs/byebut_sheet/`. Pendiente: tools MCP del engine (los crates ya tienen modo `mcp` stdio propio). | Integración ByeBut | Bajo | ✅ hecho 2026-12-29 |
| 3 | **Parser NL → templates** (la pieza que falta de la integración): regex/rules sobre `byebut_templates.rs` para prompts tipo "silla de madera 60cm". | Integración ByeBut | Medio | Alto — es lo que falta para el flujo prompt→GLB sin LLM. |
| 4 | 🟡 **Print Tier 2**: **LAN dispatch ya implementado 2026-12-29** — cola de impresión en `byebut-sculpt-server` (`/v1/print/*`: enqueue con script o mesh → DFM audit → .3mf → poll/claim/download/status, commit `3cf9bca`). Falta: nesting 2D, dovetails auto-split, PIP hinges. | 3D printing | Alto | 🟡 en progreso |
| 5 | **B-rep real vía crates ecosistema**: spike de `haecceity`/`ogeom-*`/`meshbrep` para import STEP→mesh o mejora del `byebut-sculpt-cad`. Alternativa a reescribir el kernel. | Core | Medio | Medio — research antes de comprometer. |
| 6 | 🟡 **UE addon `byebut-sculpt-ue`** (Milestone #3): **Phase 1a hecha 2026-12-29** — crate scaffold + `units.rs`/`pivot.rs`/`naming.rs` (spec `contribute/byebut-sculpt-ue.md`), 9/9 tests, commit `9c1341e` en byebut-sculpt. Falta: merge/uv_box/uv_lightmap/tangent/collision/lod/export_glb/export_usda/verify + CLI/MCP. | Unreal | Medio-Alto | 🟡 en progreso |
| 7 | **Retopo/NURBS**: deferred upstream también (`contribute/retopo.md`) — alto costo, esperar a que el syncing baje el drift. | Core | Alto | Medio. |

## Notas

- Licencia: crates portados MIT→GPL-3.0-or-later, consistente con el fork; `NOTICE.md` ya acredita copyright de wrong-nebula/Sculta.
- Upstream Sculta está VERY activo (commits diarios, v0.6.0 salió hoy). Considerar un cadence de sync trimestral o un `git remote` de tracking.
- `sculta` ★41.7k es probablemente inflado por el hype MCP/agents, pero la actividad de commits es real.
