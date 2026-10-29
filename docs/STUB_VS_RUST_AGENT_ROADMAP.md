# Hoja de Ruta: Validation Stub C# vs Agente Nativo Rust y Gaps de Producción

## 📌 1. Clarificación Arquitectónica: Validation Stub vs. Agent Nativo

> [!IMPORTANT]
> **REGLA DE DESARROLLO DEL PROYECTO:**
> El binario C# (`ByeButInstallerStub.cs` / `ByeBut_Setup_v1.0.0.exe`) es exclusivamente un **Validation Stub** creado para validar el contrato de onboarding, descarga de 1 clic, registro, pairing con código de 6 dígitos y recepción de latidos (_heartbeat_).
> **NO se agregarán más funcionalidades al stub C#.** Toda la lógica de enforcement nativo, anti-tampering, tiempo de pantalla y criptografía se desarrolla y mantiene en el agente oficial en **Rust** (`rust-device-agent`).
>
> **Rol actual del stub C# (congelado):** pairing validation únicamente.
> El enforcement mínimo del backend ya está vivo — ver § 0 más abajo.

---

## ✅ 0. Enforcement Mínimo — Estado Actual (VIVO desde 2026-08-01)

Este apartado documenta qué capas de seguridad están **activas en producción hoy**.
El stub C# no participa en ninguna de ellas.

### 0.1 Pipeline de seguridad del heartbeat (backend)

Cada heartbeat del agente Rust pasa por las siguientes validaciones **en orden**,
y es rechazado en la primera que falla:

| #   | Check                                                    | Código                            | Error HTTP                   |
| --- | -------------------------------------------------------- | --------------------------------- | ---------------------------- |
| 1   | JWT device-token válido (`requireDeviceAuth`)            | `server/middleware/deviceAuth.ts` | 401                          |
| 2   | `device_id` del param coincide con el claim del JWT      | `server/routes/childDevices.ts`   | 401                          |
| 3   | Skew de timestamp ≤ 60 s                                 | ídem                              | 401 `TIMESTAMP_SKEW`         |
| 4   | Nonce no reutilizado (ventana 5 min)                     | `server/services/nonceStore.ts`   | 401 `NONCE_REPLAY`           |
| 5   | Firma Ed25519 sobre payload canónico verificada          | `verifyHeartbeatSignature()`      | 401 `UNAUTHORIZED_SIGNATURE` |
| 6   | Rate-limit 10 req/min **por device_id** (sliding window) | `heartbeatRateLimiter`            | 429                          |

El mismo pipeline (pasos 2–5) aplica a cada **command ack** firmado por el agente.

> **Criterio de hecho cumplido:**
>
> - No se pueden inyectar comandos sin firma Ed25519 válida → verificado en paso 5.
> - No se pueden reutilizar nonces → verificado en paso 4.
> - El sistema es idempotente: `POST /:device_id/reconcile` reencola el estado actual
>   sin borrar historial (reversible con otro reconcile o con pause/resume explícito).

### 0.2 Rotación y limpieza de nonces (`NonceStore`)

- **Ventana de retención:** 5 minutos (≥ skew máximo de 60 s → sin huecos de replay).
- **GC background:** cada 60 s, limpia entradas expiradas (memoria acotada).
- **`forceEvict(deviceId)`:** elimina todos los nonces activos de un device de forma
  inmediata. Se llama automáticamente en `POST /:device_id/reconcile`, garantizando
  que ningún mensaje firmado en vuelo de la sesión anterior sea aceptado tras un
  reconcile.

- **Logging:** el valor completo del nonce nunca se escribe en logs
  (clave `nonce` está en `SENSITIVE_KEYS`); solo se registra `nonce_prefix`
  (primeros 8 chars) para correlación forense.

### 0.3 Logging estructurado sin secretos

El logger (`server/services/logger.ts`) garantiza:

- **Campos estructurados** en el JSON de producción: `deviceId`, `correlationId`,
  `userId`, `commandId`, `event` — promovidos al nivel raíz para facilitar queries
  en cualquier sistema de observabilidad (Datadog, CloudWatch, etc.).

- **Redacción automática** de claves sensibles (`SENSITIVE_KEYS`): `token`,
  `private_key`, `signing_key`, `nonce`, `secret`, `api_key`, `webhook_secret`,
  `password`, `card_number`, `cvv`, etc. Valores reemplazados por `[REDACTED]`.

- **Sin stack traces en producción** — rutas internas no se exponen.
- **Eventos nombrados** (`event: "heartbeat.rejected.nonce_replay"`) para alertas
  basadas en patrones sin parsear mensajes de texto libre.

### 0.4 Endpoint de Force Reconcile (`POST /:device_id/reconcile`)

Disponible para el padre autenticado. Operación **idempotente y reversible**:

1. Expira todos los comandos pendientes obsoletos (`status → 'expired'`).
2. Encola el comando correcto (`pause` o `resume`) según `enforcement_status` actual.
3. Llama a `nonceStore.forceEvict(deviceId)` — invalida sesión anterior del agente.
4. Emite `device_force_reconciled` en `audit_log` para trazabilidad GDPR.

El agente aplica el comando en el próximo heartbeat. Si el agente ya estaba en el
estado correcto, el ack no produce efecto visible (idempotencia end-to-end).

---

## 🔒 2. Gaps No Negociables para Producción y Plan de Acción

### Gap 1: Firma de Código (Code Signing) — Prioridad P1

- **Riesgo:** Los binarios no firmados activan advertencias severas de Windows SmartScreen ("Editor desconocido") y la retención por Gatekeeper en macOS, causando alta tasa de abandono tras la descarga.
- **Plan de Acción (P1):**
  1. Adquisición de Certificado de Firma de Código (Standard / EV Code Signing Certificate).
  2. Integración de `signtool.exe` en el script de build para Windows (`.exe` y `.msi`):
     ```cmd
     signtool sign /f ByeButCert.pfx /p <PASSWORD> /tr [http://timestamp.digicert.com](http://timestamp.digicert.com) /td sha256 public\downloads\ByeBut_Setup_v1.0.0.exe
     ```

  1. Firma y notarización en macOS con `codesign` y `xcrun notarytool` para paquetes `.dmg`.

---

### Gap 2: Autenticación Criptográfica del Dispositivo (Firma Ed25519) — Prioridad P1 ✅ BACKEND VIVO

- **Estado:** El backend ya verifica firmas Ed25519 en cada heartbeat y ack (ver § 0.1).
  El agente Rust debe generar el par de claves en primer arranque y registrar la clave pública en el pairing.

- **Riesgo residual:** La autenticación está completa en el backend. El gap pendiente
  es que el agente Rust en el dispositivo del menor genere y custodie la clave privada
  en el almacén seguro del OS (Windows Credential Manager / macOS Keychain).

- **Plan de Acción (P1):**
  1. En el primer arranque, el agente nativo en Rust genera un par de claves asimétricas **Ed25519** guardado de forma segura en el almacenamiento de credenciales del OS (Windows Credential Manager / macOS Keychain / Linux Secret Service).
  2. La clave pública se registra en la base de datos Supabase durante el pairing.
  3. Cada _heartbeat_ y solicitud de enforcement incluye un timestamp y una firma criptográfica realizada con la clave privada del dispositivo (`Ed25519Signature`), impidiendo la suplantación.

---

### Gap 3: Cierre del Loop de Enforcement Nativo — Prioridad P1 ✅ LOOP BACKEND CERRADO

- **Estado:** El loop backend→agente está operativo. El padre encola un comando,
  el agente lo recibe en el siguiente heartbeat, lo ejecuta y confirma con ack firmado.
  El endpoint `reconcile` permite forzar resincronización sin esperar al próximo ciclo.

- **Riesgo residual:** El bloqueo nativo a nivel de red en Windows (WFP) y macOS
  (Network Extension) depende de `enforcement.rs` en el agente Rust, que debe
  interactuar con las APIs del SO.

- **Camino Crítico:**
  ```  [ Dashboard / Swarm ]
          |  (Decisión: LOCK_DEVICE / CURFEW_ACTIVE)
          v
  [ Servidor Express / Supabase ]  ← VIVO: encola comando, verifica firma, rate-limit
          |  (Invalidación de UnlockToken / Estado 'paused' / reconcile)
          v
  [ Rust Device Agent (enforcement.rs / platform/windows.rs) ]  ← PENDIENTE: WFP nativo
          |  (Bloqueo de socket / Filtro WFP de Windows / Firewall)
          v
  [ Dispositivo del Menor Bloqueado Real ]
  ```

---

### Gap 4: Escalabilidad en la Entrega de Binarios (CDN / Storage) — Prioridad P2

- **Diagnóstico:** El servicio actual en Express sirve archivos locales como respaldo para desarrollo local y staging.
- **Plan de Producción:**
  - Migrar la entrega de archivos a Cloudflare R2 / AWS S3.
  - El endpoint `/api/downloads/:platform` generará **URLs firmadas presignadas** con TTL corto y cabeceras de caché versionadas (`Cache-Control: public, max-age=31536000, immutable`).

---

## 📋 3. Resumen de Estado por Capa

| Capa                              | Estado       | Notas                                             |
| --------------------------------- | ------------ | ------------------------------------------------- |
| JWT device-token                  | ✅ Vivo      | `requireDeviceAuth` middleware                    |
| Firma Ed25519 heartbeat           | ✅ Vivo      | Verificación en backend                           |
| Firma Ed25519 command ack         | ✅ Vivo      | Verificación en backend                           |
| Nonce anti-replay (5 min)         | ✅ Vivo      | `NonceStore` con GC + `forceEvict`                |
| Rate-limit heartbeat per-device   | ✅ Vivo      | 10 req/min sliding window + logging estructurado  |
| Logging estructurado sin secretos | ✅ Vivo      | `LogContext`, `SENSITIVE_KEYS`, eventos nombrados |
| Force reconcile (padre)           | ✅ Vivo      | `POST /:device_id/reconcile`                      |
| Clave privada en keystore del OS  | ⏳ Pendiente | Lado Rust del agente                              |
| Bloqueo WFP / firewall nativo     | ⏳ Pendiente | `enforcement.rs` en agente Rust                   |
| Code signing binarios             | ⏳ Pendiente | Certificado EV (P1)                               |
| CDN para binarios                 | ⏳ Pendiente | Cloudflare R2 / S3 (P2)                           |

> **Stub C# — rol congelado:** pairing validation (onboarding, registro, código 6 dígitos,
> heartbeat de demostración). No recibirá más funcionalidades. Todo enforcement real
> reside en el backend Express y en el agente Rust.
