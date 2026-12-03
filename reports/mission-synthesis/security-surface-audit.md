# Mission synthesis: security-surface-audit

> Generado por InsightsAgent (PanelRagAgent mode=llm) vía context_from_results — swarm autónomo.
> Task: d7ab1d59-458c-4a42-a923-ac32f2a6bb94 — 2026-12-02T02:50:55.621Z

---

### Análisis de Misión y Clasificación de Seguridad (ByeBut Remix)

Según la política de **No Especulación**, los hallazgos a continuación se basan estrictamente en la evidencia estática recolectada en el repositorio (`server/middleware/`, `rust-prediction-sidecar/src/api/`) y en la infraestructura expuesta descrita en el contexto canónico.

---

### Clasificación de Hallazgos por Explotabilidad Externa

#### 1. Endpoints de Predicción y Cripto sin Autenticación (`rust-prediction-sidecar`)

- **Evidencia:** `rust-prediction-sidecar/src/main.rs` configura `.configure(rust_prediction_sidecar::api::configure_crypto_health)` y `/api/v1/predictions/tech-radar/signals` **antes** de evaluar el middleware de autenticación (`requireAuth`).
- **Severidad:** **Alto** (Explotable desde internet si el sidecar es accesible directamente o a través del proxy Express sin rate-limiting robusto).
- **Impacto:** Un atacante externo puede consumir cómputo del motor de predicción, realizar scraping de señales de tecnología/cripto o saturar la memoria del sidecar (`DoS`).
- **Fix Concreto:**
  - Archivo: `rust-prediction-sidecar/src/main.rs` y `rust-prediction-sidecar/src/api/crypto_health.rs`.
  - Middleware: Aplicar el extractor de API key / Bearer token o `require_auth` en el scope de Actix-web antes de registrar las rutas de predicción y salud criptográfica.
  - Esfuerzo estimado: Bajo (2-3 horas).

#### 2. Sanitización Inconsistente en Middleware de Errores Express (`server/middleware/`)

- **Evidencia:** `server/middleware/auth.ts`, `ageVerification.ts`, `dpaValidation.ts` y `adminAuth.ts` retornan mensajes de error crudos (`error.message`) en respuestas con códigos `4xx` (por ejemplo, `res.status(400).json({ error: error.message })`).
- **Severidad:** **Medio** (Explotable parcialmente según el stack trace o la librería de base de datos subyacente).
- **Impacto:** Filtración de rutas internas del servidor (`path` disclosure), nombres de tablas o detalles de bibliotecas ORM si las excepciones no son capturadas y mapeadas a códigos genéricos para el cliente.
- **Fix Concreto:**
  - Archivos: `server/middleware/*.ts` (refactorizar manejadores de catch).
  - Implementación: Centralizar en un interceptor/middleware global de errores (`server/middleware/errorHandler.ts`) que en entorno de producción oculte `error.message` para cualquier error que no sea un dominio controlado (ej. `AppError` tipado), devolviendo un ID de traza genérico.
  - Esfuerzo estimado: Medio (4-6 horas).

#### 3. Endpoints de IA, Speech y GIF con Rate Limit pero sin Auth Estricta

- **Evidencia:** `server/middleware/apoptosisRateLimiter.ts` provee limitación por caudal, pero ciertos endpoints de servicios creativos o generadores delegan directamente al sidecar sin requerir una sesión de usuario o créditos válidos de facturación (`factcheck_billing`).
- **Severidad:** **Medio**
- **Impacto:** Abuso de recursos de IA (agotamiento de cuotas de LLMs conectados u ommis de síntesis de voz/GIFs) por bots automatizados.
- **Fix Concreto:**
  - Archivos: `server/routes/` correspondientes a generadores multimedia/IA.
  - Middleware: Encadenar `requireAuth` + verificación de saldo/créditos de uso antes de invocar el middleware de rate limiting por apoptosis.
  - Esfuerzo estimado: Bajo (3 horas).

#### 4. Fallbacks `localhost` Hardcodeados en Bundle de Cliente

- **Evidencia:** Referencias a `localhost:3002` y `localhost:8087` en componentes de `landing-next` o vistas de estudio (`video-studio`, `factcheck`).
- **Severidad:** **Bajo** (Riesgo en producción limitado a errores de conectividad del cliente si fallan las variables de entorno de Vercel/Fly.io).
- **Impacto:** Fallos de carga silenciosos o exposición de puertos internos si los endpoints apuntan a localhost en builds de producción.
- **Fix Concreto:**
  - Archivos: `client bundle / landing-next` (configuraciones de API base URLs).
  - Fix: Reemplazar por variables de entorno obligatorias (`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SIDEBAR_URL`) con validación estricta en tiempo de build (`next.config.mjs`).
  - Esfuerzo estimado: Bajo (1-2 horas).

---

### Resumen de Recomendaciones de Arquitectura (Local-First & Blockchain L1)

1. **Zero-Trust en el Gateway Node.js (`server/`):** Todo proxy hacia los sidecars Rust (`:8083`, `:8084`, `:8087`) debe validar JWT o firma de L1 antes de enrutar el payload.
2. **Auditoría Walk-Forward:** No alterar las métricas de validación (`combination_search.rs`) sin mantener la restricción de que los scores fuera de muestra (OOS) utilicen la ventana temporal correcta para evitar sobreajuste (_overfitting_).
