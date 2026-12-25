> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Mission audit: higiene-huerfanos (2026-12-19)

Task: 0ba9ae65-ffe2-480d-9b90-f8bdc4ed0723

---

*Marco aplicado: Ingeniería y arquitectura / Debugging y performance (simplicidad operativa, límites claros, eliminación de peso muerto).*

---

### Mapeo de Elementos Huérfanos, Muertos y Desactivados (Evidencia y Clasificación)

Basado en el escaneo del monorepo **ByeBut Remix**, a continuación se clasifican los componentes inactivos, pruebas salteadas, dependencias deprecated y TODOs estructurales detectados en disco.

---

#### 1. Pruebas de Interfaz con Mocks Rotos (Next.js Router)
* **Evidencia en disco:** 
  * `landing-next/src/components/auth/authentication-form.a11y.test.tsx` (Líneas 25-43)
  * `landing-next/src/components/auth/authentication-form.test.tsx` (Líneas 25-71)
* **Descripción:** Múltiples tests unitarios y de accesibilidad (`it.skip`) están desactivados debido a que requieren un wrapper de `RouterContext.Provider` para el router de Next.js que no está configurado en el entorno de prueba actual.
* **Clasificación:** `wire`
* **Acción sugerida:** Proveer un mock global en `jest.setup.ts` o Vitest config para `next/navigation` / `next/router` y rehabilitar los tests.

#### 2. Tests de Componentes / Endpoints Faltantes (Backend / DB)
* **Evidencia en disco:**
  * `landing-next/src/components/dashboard/dashboard/OrganizationSynchronyPanel.tsx` (Línea 27): `// TODO(backend): no existe endpoint de objetivos compartidos del equipo.`
  * `landing-next/src/components/ide/BiologicalHealingPanel/PoliciesPanel.tsx` (Línea 746): `// TODO: Create an endpoint for simulation logs`
  * `server/routes/admin/subscriptions.ts` (Línea 332): `// paymentHistory: [] // TODO: Implement when payments table exists`
* **Descripción:** Interfaces de usuario preparadas para mostrar estados vacíos u ocultar secciones enteras porque los modelos de base de datos o endpoints de API subyacentes no fueron implementados.
* **Clasificación:** `needs_human_decision` (Evaluar si el feature es prioritario para el próximo release o si debe podarse de la UI actual para reducir la superficie de deuda técnica).

#### 3. Módulos Rust Deprecated y Consolidados
* **Evidencia en disco:**
  * `server/routes/analysis_sed.ts` (Líneas 95-108): Evidencia de migración donde `curfew_engine` y `habit_tracker` fueron unificados en `wellness_engine`; y `local_ai` / `rule_engine` consolidados en `intelligence_engine`.
  * `rust-sidecar/src/modules/` (anotados con `#[deprecated(note = "...")]`).
* **Descripción:** Código legacy mantenido temporalmente para compatibilidad hacia atrás pero formalmente obsoleto por refactorizaciones de arquitectura.
* **Clasificación:** `prune` (en la siguiente release mayor) / `keep` temporal.
* **Acción sugerida:** Programar la eliminación definitiva de los archivos source en Rust marcados como deprecated una vez verificado que ningún cliente consume sus rutas legacy.

#### 4. Dependencias con Advertencias de Deprecación (NPM)
* **Evidencia en disco:**
  * `server/package-lock.json`:
    * `uuid@10 and below` / `v4` (Líneas 4516, 5084, 6417) — No mantenidas o reemplazadas por `uuid@11+` o nativo.
    * `CryptoJS` (Línea 5112) — "Active development of CryptoJS has been discontinued."
    * `eslint` v8 (Línea 5335) — Versión sin soporte actual.
    * `glob` versiones antiguas (Línea 6558) — Vulnerabilidades conocidas resueltas en versiones recientes.
    * `safe-buffer` / `constants` (Línea 9348) — Sugiere usar APIs nativas de Node.js (`crypto.timingSafeEqual`, etc.).
* **Clasificación:** `prune` / `activate` (Actualización de dependencias).
* **Acción sugerida:** Planificar un sprint de saneamiento de dependencias en `server/package.json` para eliminar riesgos de seguridad y reducir warnings de compilación.

#### 5. Configuración de Meta-Datos de Usuario vs. Tabla Dedicada
* **Evidencia en disco:**
  * `landing-next/src/components/dashboard/DashboardShell.tsx` (Línea 178): `// TODO(@byebu/platform) 2026-11-30: migrar a tabla accounts (account_type, role) una vez que exista la migración — leer desde /api/accounts/me en lugar de user_metadata.`
* **Descripción:** Dependencia temporal de metadatos dentro del objeto de sesión de Supabase en lugar de una tabla relacional normalizada.
* **Clasificación:** `activate` (Requiere ejecución de script de migración SQL y cableado del endpoint `/api/accounts/me`).

---

### Resumen de Acciones Recomendadas (Prioridad Operativa)

1. **Prune (Eliminar peso muerto):** Programar la purga de los módulos Rust legacy (`local_ai`, `rule_engine`, `curfew_engine`) y actualizar dependencias NPM obsoletas en el backend (`server/package.json`).
2. **Wire (Conectar / Reparar):** Resolver el mock de Next.js Router en los tests unitarios (`authentication-form.test.tsx`) para restaurar cobertura de código real.
3. **Activate (Activar / Migrar):** Ejecutar la migración pendiente de `accounts` para desacoplar roles de usuario de `user_metadata`.
4. **Needs Human Decision:** Decidir si las secciones de UI con endpoints faltantes (`paymentHistory`, `simulation logs`) se mantienen ocultas o se prioriza su desarrollo backend.