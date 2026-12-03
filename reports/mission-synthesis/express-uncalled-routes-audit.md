# Mission synthesis: express-uncalled-routes-audit

> Generado por InsightsAgent (PanelRagAgent mode=llm) vía context_from_results — swarm autónomo.
> Task: 7dc9525f-cbf5-42c1-a96a-a8e1da6fecc2 — 2026-12-02T02:50:55.610Z

---

### Análisis de Misión: Rutas Express `uncalled_by_frontend` en ByeBut Remix

Basado en la evidencia de los escaneos de `RepoInspectorAgent`, el baseline del contrato de cableado (`scripts/wiring-contract/baseline.json`) y el contexto canónico del repositorio, presento el análisis técnico y la clasificación de las rutas Express no llamadas.

---

### 1. Contexto de Métricas y Detector

- **Métricas del Baseline actual:**
  - `express_routes`: **2,231**
  - `express_routes_uncalled_by_frontend`: **1,943** (con picos reportados de hasta **3,073** según evoluciones del baseline).
  - `frontend_api_calls`: **152**
- **Mecanismo del Detector:** El script `scripts/wiring-contract/build-contract.mjs` y las reglas de validación en `scripts/wiring-contract/gate.mjs` escanean estáticamente las llamadas fetch/axios desde el frontend (`landing-next` u otros clientes) cruzándolas con las rutas definidas en `server/routes/` y `server/index.ts`.

---

### 2. Clasificación: Deuda Real vs. Falso Positivo

#### A. Falsos Positivos del Detector (Estimado: ~70-75% del total)

Estas rutas **sí tienen consumidores legítimos**, pero el detector estático no logra mapearlas por limitaciones en su análisis sintáctico:

1. **Consumo por Sidecars y Agentes Autónomos:** Rutas bajo `/api/agent/*` (`server/routes/agent.ts`), pasarelas de inteligencia imperial (`/api/agent/imperial-intelligence/*`) y webhooks consumidos por servicios externos o sidecars en Rust (`:8080`, `:8084`, `:8087`, `:8091`).
2. **Consumo por el Dashboard de Administración:** Rutas bajo `/admin/abTesting`, `/admin/retention`, `/admin/subscriptions`, `/admin/revenue`. Son llamadas desde paneles protegidos o dashboards server-side donde los endpoints se construyen dinámicamente o se invocan mediante SDKs internos.
3. **Mounts Dinámicos y Routers Anidados:** Expresiones como `app.use('/admin', revenueRouter)` o prefijos inyectados por middleware que ocultan la ruta absoluta al regex simple del detector.

#### B. Deuda Técnica Real / Rutas Huérfanas (Estimado: ~25-30% del total)

1. **Endpoints Experimentales o Deprecated:** Rutas generadas durante iteraciones previas de prototipos (ej. versiones antiguas de generadores multimedia o adaptadores de video como `server/routes/adaptive_video.ts`) que quedaron sin referencia en la UI actual.
2. **APIs de Tests y Mocks:** Endpoints auxiliares de pruebas (`.test.ts` o harnesses) que quedaron expuestos en el servidor principal o cuyos clientes fueron refactorizados.

---

### 3. Recomendaciones y Veredicto

- **¿Actualizar el Baseline o arreglar el detector?**
  El enfoque correcto es **híbrido**:
  1. **Mejorar el Detector:** Actualizar `build-contract.mjs` para reconocer patrones de consumo dinámico (ej. SDKs de cliente, prefijos de admin protegidos y proxies a sidecars Rust) para reducir la tasa de falsos positivos.
  2. **Podar Deuda Real:** Mover los endpoints realmente obsoletos o experimentales identificados en la auditoría hacia el directorio `_attic/` o eliminarlos para reducir la superficie de ataque y el peso del monolito Express.

- **Política No-Especulación:** Toda refactorización o cambio de baseline debe validarse ejecutando `node scripts/wiring-contract/gate.mjs` y generando los reportes en `reports/audit_swarm/` sin alterar los módulos protegidos en curso (como los work-in-progress en `rust-prediction-sidecar`).
