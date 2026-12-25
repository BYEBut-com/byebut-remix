> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Mission audit: docs-manuales-audit (2026-12-19)

Task: 032a4efa-8697-4533-a9cc-67d5ac68b4c7

---

*(Marco aplicado: **Ingeniería y arquitectura** y **Backend, APIs y datos**)*

Análisis de misión ejecutado sobre el estado actual del monorepo **ByeBut Remix** (referencia cruzada: `AGENTS.md`, `docs/STATE.md`, `docs/PENDIENTES.md` y mapa de runtime de sidecars).

---

### Hallazgos de Auditoría (Drift & Topología)

1. **Topología de Sidecars y Conflictos de Puertos Detectados:**
   * **Conflicto crítico heredado:** `rust-sidecar` y `rust-sidecar-core` apuntan al mismo puerto por defecto (`:8080`), tal como lo registra la matriz de capacidades (`capability_inventory_2026_11.jsonl`). El puente de Express (`server/routes/blockchain.ts`) enruta hacia `rust-sidecar :8080`.
   * **Mapa de puertos activo verificado:**
     * `rust-sidecar` (Blockchain L1 / RPC): `:8080`
     * `rust-media-sidecar` (Fusion Engines): `:8083`
     * `ai_predictor` / Prediction API: `:8087`
     * Backend Express (Railway / Local): `:3002`
     * Frontend Next.js (`landing-next/`): `:3000`

2. **Integridad de Doctrina (`AGENTS.md` vs Catálogos Volátiles):**
   * El archivo `AGENTS.md` se mantiene limpio de catálogos volátiles; opera estrictamente como manual operativo de agentes y referencia al registro estático (`docs/SUBAGENT_REGISTRY.md`).
   * No se detectó reaparición de código legacy de `hybrid_rag*` (eliminado en ciclos anteriores y reemplazado por `rust-shared-modules::llm::canonical_rag`).

3. **Inconsistencias en `docs/PENDIENTES.md`:**
   * Se registra una fecha anómala (`2027-12-08`) y referencias obsoletas o no declaradas (ej. `byebut-sidecar-watch` y puerto `:8081` sin binding formal en el runtime actual).

---

### Recomendaciones Accionables (Sin reescribir doctrina)

1. **Aislamiento de Puertos en Sidecars Rust:**
   * Definir formalmente la variable de entorno `RUST_SIDECAR_CORE_PORT` (sugerido `:8082`) para desambiguar el conflicto en `:8080` entre `rust-sidecar` y `rust-sidecar-core`. Actualizar el orquestador de Docker Compose para reflejar este binding explícito.

2. **Limpieza de Deuda Documental (`docs/PENDIENTES.md`):**
   * Corregir la fecha efectiva de `docs/PENDIENTES.md` al presente operativo (`2026-12-19`).
   * Purgar la referencia a `byebut-sidecar-watch` y al puerto `:8081` si no forman parte del inventario activo de servicios, o documentar su rol exacto de spec futura.

3. **Contrato de Enrutamiento Público/Interno:**
   * Mantener el desacoplamiento estricto: el frontend (`landing-next`) interactúa únicamente con el backend Express en `:3002`, el cual actúa como BFF (Backend-for-Frontend) y proxy seguro hacia los sidecars especializados en Rust (`:8080`, `:8083`, `:8087`). Ningún puerto de sidecar interno debe exponerse directamente al cliente web.