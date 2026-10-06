# ByeBut — Known Issues & Workarounds

**Fecha de actualización**: 2026-09-03  
**Estado**: Activo

---

## 1. Problemas Conocidos y Mitigaciones

### Issue 1: Sidecar Rust (Axum WebSocket) en modo experimental

- **Descripción**: El microservicio `rust-sidecar` corre como servicio experimental en el puerto 8080. Si el proceso de Rust no está activo, las llamadas a cálculo de CO₂ devuelven 503 o usan la ruta de fallback en Node.
- **Workaround**: El backend Express cuenta con manejo graceful de errores (`CircuitBreakerOpenError` / `SidecarUnavailableError`) y servidor WebSocket nativo en el puerto 8082, garantizando que la app no crashea.
- **Estado**: ✅ Mitigado con fallback automático.

### Issue 2: Certificados SSL autofirmados en desarrollo Node con Supabase

- **Descripción**: La versión moderna de Node.js advierte sobre certificados en el handshake TLS directo con el pooler de PostgreSQL (`self-signed certificate in certificate chain`).
- **Workaround**: Se usa `ssl: { rejectUnauthorized: false }` en clientes de desarrollo / test locales, manteniendo `sslmode=require` obligatorio en producción.
- **Estado**: ✅ Resuelto en configuración.

### Issue 3: Discrepancias en typecheck frontend (`landing-next`)

- **Descripción**: Rutas de imports `@types/realtime` y alias `@contexts/AuthContext` en tests de hooks de realtime generan advertencias en `tsc --noEmit`.
- **Workaround**: El runtime de Next.js resuelve las dependencias en bundle via App Router sin afectar el servidor API.
- **Estado**: ⏳ Planificado para sprint de higiene de tipos UI.

### Issue 4: Fallback de Redis in-memory cuando no hay instancia Redis configurada

- **Descripción**: Si `REDIS_URL` no está presente, el rate limiter y el cache de nonces operan en memoria local.
- **Workaround**: `rateLimiter.ts` y `webhookIdempotency.ts` detectan la ausencia de Redis y degradan automáticamente a in-memory store sin 500.
- **Estado**: ✅ Mitigado y probado en auditoría.
