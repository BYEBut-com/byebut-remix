> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Mission audit: security-surface-audit (2026-12-19)

Task: 86821072-d151-4879-a6b1-ab131a3b51ad

---

**Marco seleccionado:** Ingeniería y arquitectura + Backend, APIs y datos.

---

### Análisis de Misión y Clasificación de Hallazgos de Seguridad
*Foco: Explotabilidad real desde internet (ataque externo sin privilegios previos).*

A partir de la inspección del repositorio `ByeBut Remix` en los middlewares de autenticación, control de acceso y validación (`server/middleware/`), se identifican los siguientes vectores de ataque reales y sus remediaciones concretas.

---

### 1. Hallazgos Críticos y Altos (Explotables desde Internet)

#### H1. Inconsistencia en la Resolución de Claims de Roles (Privilege Escalation potencial)
* **Severidad:** **ALTO**
* **Evidencia:** En `server/middleware/adminAuth.ts` (línea 31) y `server/middleware/auth.ts` (línea 505), la extracción del rol del usuario revisa múltiples rutas:
  ```ts
  const rawRole = user.app_metadata?.role ?? user.role ?? user.metadata?.role ?? user.user_metadata?.role;
  ```
* **Explotabilidad:** Si la API de Supabase o el flujo de actualización de perfil permite que un usuario modifique sus propios datos en `user_metadata` o `profiles` sin validación estricta de servidor (haciendo que un middleware posterior o JWT alterado refleje esos campos en el objeto de sesión), un usuario estándar podría inyectar `role: 'admin'` o `role: 'super_admin'`. `app_metadata` es seguro porque solo se puede modificar desde el backend (Service Role), pero el fallback a `user_metadata` o campos planos en `user` abre la puerta si el token JWT no está firmemente acotado.
* **Fix concreto:**
  * **Archivo:** `server/middleware/adminAuth.ts` y `server/middleware/auth.ts`.
  * **Acción:** Restringir estrictamente la lectura del rol **únicamente** a `user.app_metadata?.role`. Nunca confiar en `user_metadata` para autorizaciones de administración.
  * **Código propuesto:**
    ```ts
    const role = typeof user.app_metadata?.role === 'string' ? user.app_metadata.role : undefined;
    ```
* **Esfuerzo:** Bajo (30 minutos).

---

#### H2. Exposición de Endpoints de Dispositivos sin Rate Limiting Robusto o Aislamiento de Contexto
* **Severidad:** **MEDIO-ALTO**
* **Evidencia:** En `server/middleware/deviceAuth.ts`, el middleware valida tokens de dispositivos (`device_uuid`), pero la falta de correlación estricta entre el token del usuario autenticado y el `device_uuid` en ciertas rutas puede permitir ataques deplantación (device spoofing).
* **Explotabilidad:** Si un atacante roba o intercepta un token de dispositivo de un usuario, puede suplantarlo en endpoints que usen `requireDeviceAuth`.
* **Fix concreto:**
  * **Archivo:** `server/middleware/deviceAuth.ts`
  * **Acción:** Asegurar que el payload del JWT de dispositivo verifique la vigencia en base de datos (tabla de dispositivos activos) y no solo la firma criptográfica del JWT, mitigando el impacto de tokens filtrados que no hayan pasado por revocación explícita.
* **Esfuerzo:** Medio (2 horas).

---

#### H3. Manejo de Errores con Fuga de Detalles de Base de Datos
* **Severidad:** **MEDIO**
* **Evidencia:** En middlewares como `server/middleware/ageVerification.ts` y `server/middleware/dpaValidation.ts`:
  ```ts
  return { success: false, error: error.message };
  ```
* **Explotabilidad:** Si estos errores se propagan directamente a las respuestas HTTP del cliente (`res.status(500).json({ error: error.message })`), exponen detalles internos de Supabase/PostgreSQL (nombres de tablas, restricciones violadas, tipos de datos).
* **Fix concreto:**
  * **Archivos:** `server/middleware/ageVerification.ts`, `server/middleware/dpaValidation.ts`.
  * **Acción:** Sanitizar los mensajes de error devueltos al cliente en producción. Loguear el error completo en el servidor con `logger.error` y devolver un mensaje genérico al usuario (ej: `'Internal server error'` o `'Database operation failed'`).
* **Esfuerzo:** Bajo (1 hora).

---

### 2. Hallazgos Medios y Bajos (Endurecimiento)

#### H4. Ausencia de Rate Limiting Uniforme en Rutas de Autenticación
* **Severidad:** **MEDIO**
* **Evidencia:** Si bien existe `apoptosisRateLimiter.ts`, su aplicación no parece universal en todas las rutas de entrada de credenciales o verificación de tokens.
* **Fix concreto:**
  * **Archivo:** `server/middleware/apoptosisRateLimiter.ts` y rutas principales de express.
  * **Acción:** Aplicar el rate limiter por defecto en el middleware global para rutas bajo `/api/auth/*` y `/api/admin/*`.
* **Esfuerzo:** Bajo (1 hora).

---

### Resumen de Plan de Acción Priorizado

| # | Hallazgo | Severidad | Archivo Principal | Fix Propuesto | Esfuerzo Estimado |
|---|---|---|---|---|---|
| 1 | Fallback inseguro de roles (`user_metadata`) | **ALTO** | `server/middleware/adminAuth.ts`, `auth.ts` | Forzar lectura exclusiva de `app_metadata.role` | 30 min |
| 2 | Fuga de mensajes de error de DB | **MEDIO** | `ageVerification.ts`, `dpaValidation.ts` | Sanitizar errores hacia el cliente, loguear en servidor | 1 hora |
| 3 | Validación de sesión de dispositivos | **MEDIO-ALTO** | `deviceAuth.ts` | Validar contra estado activo en BD además de JWT | 2 horas |
| 4 | Uniformidad de Rate Limiting | **MEDIO** | Archivos de rutas / `apoptosisRateLimiter.ts` | Extender aplicación a endpoints críticos | 1 hora |