# Auditoría y Tasación — Órbita (ssgrok-workspace)

**Fecha**: 2026-12-16 · **Método**: pipeline swarm ByeBut (RepoProfilerAgent + PatentForgeAgent + rust-patent-forge) + evidencia manual
**Repo**: `C:\Users\byebu\Desktop\ssgrok-workspace` · **Repo intacto** (todo artifact del lado ByeBut)
**Naturaleza del documento**: auditoría técnica + evaluación de propiedad intelectual. La "tasación" es **cualitativa con drivers medidos** — NO es una valuación de mercado calibrada (no hay revenue, usuarios ni comparable de mercado en los datos).

---

## 1. Resumen ejecutivo

Órbita es una aplicación web full-stack ambiciosa: simulación espacial/solar 3D (Three.js), autenticación propia (better-auth), billing con Mercado Pago, multiplayer, orquestación multi-agente propia (**Nervio**, crate Rust + WASM), y un sistema de diseño completo. 590 archivos, ~61k LOC, 44 archivos de test (7%).

**Veredicto de madurez estructural: "established" (87/100, heurístico)** — pero con dos deudas serias: **performance web en 40/100 Lighthouse** y **108 cambios sin commitear** en el working tree.

**Activo IP más valioso**: `lib/multiplayer` — novelty semántico 0.88, el doble que cualquier otro módulo. Es el candidato #1 a defensive publication / patente si el proyecto se va a monetizar.

---

## 2. Identidad y stack

| Capa | Evidencia |
|---|---|
| Framework | React 19 + TanStack Start/Router/Query/Table + Vite |
| 3D | Three.js + @react-three/fiber + drei + postprocessing |
| Auth | better-auth (propio, no Supabase Auth) |
| Pagos | `mercadopago` SDK — billing real implementado |
| Datos | Supabase (Postgres) + migraciones numeradas (0001-0005+: auth, billing, ai_core, nasa) |
| Multi-agente | **Nervio**: crate Rust (`nervio/`, 21 archivos .rs), WASM bundleado base64 para serverless, ~30 scripts npm `nervio:*` |
| Estilo | Tailwind v4 + Radix UI + lucide |
| Deploy | Netlify + Vercel configs presentes |
| Deps | 61 prod + 22 dev — razonable para el alcance |

Señal de proyecto generado/asistido: `.grok/` (skills del app-builder), `nervio-astro/` (segundo frontend Astro), `package.json` name=`app-builder-workspace`. No es un defecto per se, pero la arquitectura tiene **dos frontends y un workspace sandbox** — hay que auditar cuál es el producto real.

---

## 3. Métricas duras

| Métrica | Valor | Referencia |
|---|---|---|
| Archivos (post-skip) | 590 | excluye node_modules/dist/.git/state.db/.netlify |
| LOC | ~61.078 | 359 archivos leídos (cap no truncado) |
| Tests | 44 archivos · ratio 7% | sano para early-stage, flojo para billing/auth |
| Dominios | 40 | ver §4 |
| Commits | 30 totales · último 2026-12-02 | racha reciente (12-13/14 hay builds en dist/) |
| **Cambios sin commitear** | **108 archivos** | riesgo de pérdida — commitear YA |
| dist/ | 69 MB (54 MB assets) | incluye **5 bundles `textures-*.js` de ~990 KB c/u** — builds viejos acumulados |
| Higiene | 2 `.env*` presentes, 1 archivo con patrones de secreto | conteo solamente — verificar que no estén commiteados |

---

## 4. Mapa de dominios (profiler, corregido)

Dominios reales bajo `src/` (fix `domain_of_rel` aplicado — antes se fusionaban `src/lib/solar` con `src/components/solar`):

| Dominio | Archivos | LOC | Rol |
|---|---|---|---|
| `src/routes/api` | 34 | 2.228 | API routes (server functions) |
| `src/lib/astro` | 26 | 3.903 | Catálogos/lógica astronómica |
| `src/components/solar` | 22 | 7.663 | **Rendering 3D solar — el más grande** |
| `src/lib/nasa` | 21 | 2.467 | Integración NASA (APOD, exoplanets, markets) |
| `src/lib/solar` | 19 | 3.543 | Lógica solar (bodies, lenses, JWST catalog) |
| `src/lib/auth` | 19 | 2.329 | Autenticación |
| `src/components/overlay` | 16 | 6.117 | Overlay/UI sobre la escena 3D |
| `src/lib/billing` | 11 | 2.274 | Mercado Pago |
| `src/lib/multiplayer` | 2 | 579 | **Multiplayer — archivos pocos pero densos en invariantes** |
| `nervio/` + `nervio-astro/` | ~50 | ~5k | Sistema nervioso multi-agente propio |

---

## 5. Mapa de originalidad (patent-forge, 8 scans focused)

Novelty semántico por módulo (embeddings hashing-tfidf; corpus = seed de 18 entries, sin `--expand-corpus`). **Caveat**: es señal léxica/semántica local, no búsqueda de prior art real en Google Patents.

| Módulo | Mean novelty | Unidades | Lectura IP |
|---|---|---|---|
| **`lib/multiplayer`** | **0.881** | 69 | 🥇 Outlier — el doble del promedio. Activo diferenciado |
| `lib/auth` | 0.584 | 117 | Integración auth+sesiones propia |
| `lib/billing` | 0.577 | 266 | Billing UY (MP) — valor de mercado si hay revenue |
| `scripts` | 0.478 | 251 | Tooling interno |
| `nervio/src` | 0.459 | 246 | Coordinación multi-agente — alineado con ByeBut |
| `lib/astro` | 0.431 | 489 | Soporte dominado por datos públicos |
| `components/overlay` | 0.432 | 324 | UI — baja originalidad esperable |
| `components/solar` | **0.355** | 422 | Rendering 3D — mucho prior art (three.js ecosystem) |

**Global**: novelty_delta lexical 0.9946 · semantic 0.8818 · **FTO risk: low** · Merkle seal `9a569fde…418d` (sello de prioridad criptográfico del estado exacto del repo, ledger en ByeBut).

**Implicancia de tasación**: el valor IP de Órbita está **concentrado en multiplayer + la integración auth/billing/nervio**, no en el renderizado solar (que es commodity). Si hay patente que presentar, es sobre el protocolo/estado multiplayer — no sobre la visualización.

---

## 6. Auditoría por dimensión (audit_plan del profiler, evaluado con evidencia)

| Dimensión | Criterios | Estado | Evidencia |
|---|---|---|---|
| **documentation** | README, LICENSE, .env.example | ⚠️ parcial | README ✓, .env.example ✓, **LICENSE ✗**, CONTRIBUTING ✗, CHANGELOG ✗ |
| **repo_hygiene** | .gitignore, lockfile, secrets | ✅ | gitignore ✓, package-lock ✓, secrets solo conteo (verificar .env no commiteado) |
| **typecheck/lint/build** | scripts existen | ✅ wiring | `typecheck`, `lint`, `build`, `validate:precommit` en package.json + CI |
| **tests** | correr + ratio | ⚠️ | 44 test files (7%) — ratio justo; `test:e2e` existe (Playwright) |
| **architecture** | dominios, split FE/BE | ✅ | 40 dominios limpios, routes/api separado de components/lib |
| **security** | secrets, CI, env contract | ⚠️ | CI ✓; **1 archivo con patrones de secreto + 2 .env** — correr sec scan antes de abrir repo |
| **operations** | CI verde | ❓ | workflow existe; **no verificado** si corre verde en GitHub |
| **performance** | Lighthouse, bundle | ❌ **CRÍTICO** | **Lighthouse Performance 40** · TBT 5.5s · LCP 3.9s · bundle `index-*.js` 10.2s CPU (task 4.7s) · `textures-*.js` ~1MB casi todo unused · **5 bundles textures viejos de ~990KB acumulados en dist/** |

---

## 7. Hallazgos priorizados

### P0 — antes de cualquier demo/venta
1. **Committear los 108 cambios pendientes** — trabajo de ~2 semanas en riesgo.
2. **Performance 40**: el bundle de texturas Three.js (~1MB, 248KiB unused) + eval JS son el 80% del problema. Fixes: code-split del módulo textures, lazy-load de la escena 3D, limpiar `dist/` viejo (esos 5 `textures-*.js` son builds anteriores que no se borraron).
3. **Verificar que `.env*` no esté commiteado** (`git ls-files | grep env`).

### P1 — para tasar en serio
4. **LICENSE**: sin licencia = "all rights reserved" por defecto — bloquea venta/adopción. Elegir (MIT/Apache/proprietary según estrategia).
5. **Security scan real**: 1 archivo con patrones de secreto + endpoints auth/billing propios — correr un audit antes de exponer.
6. **CI verde verificado**: correr el workflow y confirmar.

### P2 — fortaleza
7. **Tests en billing/auth/multiplayer**: son los módulos que más valen (novelty 0.58-0.88) y los de menor cobertura probable.
8. **Documentación de arquitectura**: Nervio tiene guía propia (bien), pero falta un README de arquitectura del producto.

---

## 8. Tasación — evaluación honesta

**Lo que vale (drivers medidos)**:
- Producto funcional completo: 3D solar + auth + pagos reales + multiplayer + orquestación propia. No es un prototipo.
- IP concentrada y medible: multiplayer (0.88) + auth/billing (0.58) — candidate a defensive publication si se monetiza.
- Infra de coordinación propia (Nervio) — aunque_overlap con ByeBut (mismo patrón, es primogénito del concepto).

**Lo que descuenta**:
- Performance 40 Lighthouse — mata conversión/demo.
- Sin LICENSE, sin CHANGELOG, 108 cambios sin commitear — higiene de "proyecto en construcción", no de "producto".
- Test ratio 7% en módulos de dinero (billing).
- Dos frontends (`src/` TanStack + `nervio-astro/`) — ambigüedad de producto.
- Solo 30 commits — historial corto; valor de código > valor de tracción.

**Escenarios cualitativos** (sin datos de mercado — NO calibrados):
- **Como activo de código**: valor = costo de reconstrucción (~2-4 meses de dev senior) + prima IP multiplayer. Rango indicativo USD 15k-60k según completitud percibida.
- **Como producto**: necesita fix P0 (perf) + usuarios/revenue para valer más que su costo de construcción. Hoy vale más como **base tecnológica** que como negocio.
- **Como IP defensiva**: filing INPI (~USD 1.400) solo tendría sentido sobre multiplayer si hay intención de comercializar; si no, **defensive publication** (publicar el código con fecha) ya capturó la prioridad — el sello Merkle `9a569fde` es evidencia interna, no prioridad legal.

**Recomendación**: tratar Órbita como **plataforma/assets**, no como producto listo. El próximo paso de mayor ROI no es código — es decidir: ¿demo pública (fix perf primero), ¿licenciamiento del engine solar, o ¿absorber multiplayer/nervio dentro de ByeBut?

---

## 9. Criterios de aceptación del plan de remediación

| # | Acción | Criterio medible |
|---|---|---|
| 1 | Commit working tree | `git status` limpio, 0 uncommitted |
| 2 | Perf bundle | Lighthouse Performance ≥70, LCP <2.5s, TBT <1s |
| 3 | Bundle hygiene | `dist/` sin builds viejos; textures lazy-loaded (<100KB inicial) |
| 4 | Secrets | `git ls-files \| grep -i env` vacío; sec scan 0 findings |
| 5 | LICENSE | archivo presente + decisión documentada |
| 6 | CI | workflow verde en GitHub (verificado, no asumido) |
| 7 | Tests billing/auth | ratio ≥15% en `src/lib/billing` + `src/lib/auth` |

---

## Apéndice — evidencia

- `reports/repo-profile-orbita.json` — perfil completo (dominios, métricas, hygiene, audit_plan, timing)
- `reports/patent-forge/ssgrok-workspace/<focus>/patent-report.json` ×8 — scans focused por módulo
- `reports/patent-forge-ledger/` — ledger Merkle (sello de prioridad)
- Lighthouse: datos provistos por el usuario (Performance 40, TBT 5.5s, LCP 3.9s)
- Comandos de verificación: `git -C ssgrok-workspace status`, `du -sh dist`, `npm run speed:bench` (lado ByeBut)
