> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Pipeline de Despliegue Continuo Unificado (CI/CD) — ByeBut Remix

> **Estado**: Activo / Producción y Staging  
> **Workflow**: [`.github/workflows/deploy-production.yml`](../.github/workflows/deploy-production.yml)  
> **Fecha de Unificación**: 2026-11-02  
> **Rol Responsable**: Principal DevOps Engineer

---

## 1. Diagnóstico y Auditoría de los Workflows `.disabled`

Durante la auditoría del monorepo ByeBut Remix, se detectaron 17 flujos de trabajo marcados con la extensión `.disabled`. Las causas técnicas de su desactivación fueron:

1. **Monolito Rust Legacy vs. Arquitectura Modular**:
   - Los workflows previos (`railway-vercel-integrated-deploy.yml.disabled`, `rust-sidecar-god-mode.yml.disabled`) intentaban compilar `rust-sidecar/src/main.rs`, el cual sufría **timeouts en CI de GitHub Actions** (>20 min) y timeouts de conexión HTTP (`rust-sidecar/src/main.rs:319`).
   - El ecosistema migró hacia sidecars especializados independientes: `rust-sidecar-core` (puerto 8080), `rust-prediction-sidecar` (puerto 8087) y `rust-dev-core-gateway` (puerto 4040).
2. **Falta de Caché de BICC y Webpack Assets**:
   - `deploy.yml.disabled` y `vercel-deploy.yml.disabled` fallaban o reconstruían desde cero sin persistir los artefactos de Webpack ni los cachés de paquetes BICC (`rust-shared-modules/src/bicc/`), inflando los tiempos de compilación.
3. **Colisiones de Dependencias en el Monorepo**:
   - Ejecución de comandos `npm ci` sin sincronizar la raíz con los submódulos `server/` y `landing-next/`, causando inconsistencias de tipos (`tsc`) y linters desalineados.
4. **Falta de Idempotencia y Tokens en Migraciones**:
   - `supabase-migrations.yml.disabled` fallaba cuando no se proveía `SUPABASE_ACCESS_TOKEN` o cuando la base de datos contenía scripts con duplicados históricos en `migrations/`.

---

## 2. Arquitectura de Despliegue Unificado

El nuevo workflow unificado [`.github/workflows/deploy-production.yml`](../.github/workflows/deploy-production.yml) centraliza el despliegue tanto para **Staging** (rama `staging`) como para **Producción** (rama `main`), soportando además ejecución manual vía `workflow_dispatch`.

```mermaid
flowchart TD
    A[Push main / staging ó workflow_dispatch] --> B[Stage 0: resolve-env]
    B --> C[Stage 1: quality-gate]
    C -->|Lint, Types & Unit Tests OK| D[Stage 2: database-migrations]
    D -->|Supabase CLI / Verification OK| E[Stage 3: deploy-backend-services]
    E -->|Deploy Express + Rust Sidecars| F[Stage 4: deploy-frontend-vercel]
    F -->|BICC / Next.js Cache & Vercel Deploy| G[Stage 5: deployment-summary]
    G --> H[Smoke Tests & Live URL Verification]
```

### Orden de Ejecución de Etapas (Stages)

1. **Stage 0: `resolve-env`**
   - Determina dinámicamente si el destino es Staging o Producción.
   - Enruta los IDs de proyecto correspondientes para Vercel y Railway.
2. **Stage 1: `quality-gate`**
   - Valida dependencias de monorepo con `npm ci`.
   - Ejecuta `type-check` en monorepo raíz, frontend (`landing-next`) y backend (`server`).
   - Corre el linter y la suite de pruebas unitarias críticas (`npm test -- --run`).
3. **Stage 2: `database-migrations`**
   - Realiza un enlace seguro con Supabase mediante `supabase/setup-cli@v1`.
   - Aplica migraciones pendientes con `supabase db push` o ejecuta el verificador `server/scripts/verifyMigrations.ts`.
4. **Stage 3: `deploy-backend-services`**
   - Despliega el backend Express en Railway mediante el CLI oficial `@railway/cli`.
   - Compila y despliega en paralelo los sidecars activos (`rust-sidecar-core`, `rust-prediction-sidecar`, `rust-dev-core-gateway`) utilizando el contenedor multipropósito `Dockerfile.rust-sidecars`.
   - Realiza un health check activo contra el endpoint `/health` del backend con reintentos exponenciales.
5. **Stage 4: `deploy-frontend-vercel`**
   - Restaura el caché optimizado de Webpack y BICC (`landing-next/.next/cache`).
   - Inyecta las variables de entorno de producción (`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_RUST_SIDECAR_URL`, etc.) obtenidas de la etapa backend.
   - Realiza `vercel pull`, `vercel build --prod` y `vercel deploy --prebuilt`.
6. **Stage 5: `deployment-summary`**
   - Ejecuta smoke tests automáticos (`curl`) contra la URL desplegada en Vercel.
   - Emite un resumen consolidado con las URLs de todos los servicios activos.

---

## 3. Secretos y Variables de Entorno Requeridos

Para que el pipeline funcione de forma desatendida y segura, deben configurarse los siguientes secretos en el repositorio GitHub (**Settings > Secrets and variables > Actions**):

### Vercel (Frontend Next.js)

| Secreto                     | Descripción                                                                                                | Obligatorio |
| :-------------------------- | :--------------------------------------------------------------------------------------------------------- | :---------- |
| `VERCEL_TOKEN`              | Token de acceso generado en Vercel Dashboard (Account Settings > Tokens).                                  | Sí          |
| `VERCEL_ORG_ID`             | Identificador de organización o equipo en Vercel.                                                          | Sí          |
| `VERCEL_PROJECT_ID`         | ID del proyecto de producción en Vercel para `landing-next`.                                               | Sí          |
| `VERCEL_PROJECT_ID_STAGING` | (Opcional) ID del proyecto de staging en Vercel. Si no se provee, usa preview sobre el proyecto principal. | No          |

### Railway (Backend Express & Sidecars Rust)

| Secreto                         | Descripción                                                            | Obligatorio |
| :------------------------------ | :--------------------------------------------------------------------- | :---------- |
| `RAILWAY_TOKEN`                 | Token de cuenta o de proyecto generado en Railway (`railway login`).   | Sí          |
| `RAILWAY_PROJECT_ID`            | ID del proyecto de producción en Railway.                              | Sí          |
| `RAILWAY_PROJECT_ID_STAGING`    | ID del proyecto de staging en Railway.                                 | No          |
| `RAILWAY_BACKEND_SERVICE_ID`    | Nombre o ID del servicio para el backend Express (default: `backend`). | No          |
| `RAILWAY_BACKEND_URL`           | URL pública canónica del backend (fallback para comprobaciones).       | No          |
| `RAILWAY_RUST_SIDECAR_CORE_URL` | URL del servicio `rust-sidecar-core`.                                  | No          |
| `RAILWAY_RUST_PREDICTION_URL`   | URL del servicio `rust-prediction-sidecar`.                            | No          |
| `RAILWAY_RUST_GATEWAY_URL`      | URL del servicio `rust-dev-core-gateway`.                              | No          |

### Supabase (Base de Datos & Auth)

| Secreto                 | Descripción                                                                                           | Obligatorio                   |
| :---------------------- | :---------------------------------------------------------------------------------------------------- | :---------------------------- |
| `SUPABASE_ACCESS_TOKEN` | Personal Access Token de Supabase para CLI (`supabase link` / `supabase db push`).                    | Sí (para migraciones CLI)     |
| `SUPABASE_PROJECT_ID`   | Reference ID del proyecto (`bcnlkieshcjseyyqnrwx`).                                                   | Sí                            |
| `SUPABASE_DB_PASSWORD`  | Contraseña del usuario Postgres en Supabase.                                                          | Sí                            |
| `DATABASE_URL`          | Cadena de conexión Postgres directa (`postgres://postgres:...@...pooler.supabase.com:6543/postgres`). | Sí (para scripts de fallback) |

---

## 4. Estrategia para Rust Sidecars y BICC Caching

1. **Docker Container Multi-Target (`Dockerfile.rust-sidecars`)**:
   - En lugar de compilar el monolito legacy con timeouts, se compilan los sidecars necesarios utilizando una imagen base Debian Bookworm y Rust estable con dependencias de C (`build-essential`, `pkg-config`, `libssl-dev`).
2. **Caché de Artefactos BICC / Next.js**:
   - En GitHub Actions, se implementa `actions/cache@v4` apuntando a:
     ```yaml
     path: |
       landing-next/.next/cache
       landing-next/node_modules/.cache
     ```
   - Esto acelera los builds de Next.js de ~7 minutos a <90 segundos, preservando la deduplicación de BICC.
