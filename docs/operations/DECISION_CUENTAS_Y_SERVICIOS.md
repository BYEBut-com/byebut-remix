# 📌 DECISIÓN DE CUENTAS Y SERVICIOS — LEER SIEMPRE ANTES DE IMPLEMENTAR / COMMITEAR / PUSHEAR / DEPLOY

> ## ⚠️ REGLA DE ORO
>
> **LEER ESTE DOCUMENTO COMPLETO ANTES DE:**
>
> - ✅ Implementar cualquier feature que toque backend, base de datos, pagos o deployment
> - ✅ Hacer `git commit`
> - ✅ Hacer `git push`
> - ✅ Hacer deploy (Vercel, staging, producción)
> - ✅ Tocar variables de entorno (`.env`, Vercel dashboard, etc.)
> - ✅ Crear o modificar proyectos/cuentas en cualquier servicio
>
> **NO crear cuentas duplicadas. NO migrar un servicio a otro email sin actualizar este documento PRIMERO.**

---

## 🗂️ Situación clara: tenés dos identidades mezcladas

| Servicio                    | Email actual            | Estado                                                                |
| --------------------------- | ----------------------- | --------------------------------------------------------------------- |
| **Cloudflare (dominio)**    | `alltcoins@hotmail.com` | Dominio `byebut.com`                                                  |
| **Cloudflare (R2 Storage)** | `alltcoins@hotmail.com` | Token + credenciales S3 creados (pendiente habilitar R2 en Dashboard) |
| **Mercado Pago**            | `alltcoins@hotmail.com` | Listo para pagos reales                                               |
| **Vercel**                  | `alltcoins@hotmail.com` | Teléfono ya vinculado                                                 |
| **Supabase**                | `byebut@hotmail.com`    | Cuenta limpia nueva                                                   |
| **GitHub**                  | `byebut@hotmail.com`    | Sin repo del proyecto todavía                                         |

---

## 🚨 El problema concreto

> **Vercel no te deja crear otra cuenta con el mismo número de teléfono.**

El teléfono ya está "quemado" en la cuenta de Vercel de `alltcoins@hotmail.com`.
Crear una segunda cuenta de Vercel con `byebut@hotmail.com` requeriría otro número de teléfono.

---

## ✅ Recomendación (la más práctica)

**NO pelees por crear una segunda cuenta de Vercel. Quedate con esta estructura:**

| Servicio                    | Email a usar            | Motivo                                 |
| --------------------------- | ----------------------- | -------------------------------------- |
| **Vercel**                  | `alltcoins@hotmail.com` | El teléfono ya está vinculado          |
| **Cloudflare (dominio)**    | `alltcoins@hotmail.com` | El dominio `byebut.com` ya está ahí    |
| **Cloudflare (R2 Storage)** | `alltcoins@hotmail.com` | Misma cuenta Cloudflare (dominio + R2) |
| **Mercado Pago**            | `alltcoins@hotmail.com` | Listo para pagos reales                |
| **Supabase**                | `byebut@hotmail.com`    | Cuenta limpia y separada (ventaja)     |
| **GitHub**                  | `byebut@hotmail.com`    | Crear el repo del proyecto acá         |

---

## 🤔 Por qué esta es la mejor opción ahora

1. **El teléfono ya está "quemado"** en la cuenta de Vercel de `alltcoins`. No vale la pena pelear contra eso.
2. **Mercado Pago y el dominio ya están en `alltcoins`** → mejor no fragmentar pagos + dominio + hosting.
3. **Supabase en una cuenta limpia (`byebut@`)** es una ventaja, no un problema.
4. **Podés conectar perfectamente:**
   - El proyecto de Vercel (`alltcoins`) → dominio de Cloudflare (`byebut.com`)
   - Vercel → Supabase (usando las keys de la cuenta `byebut`)
   - Vercel → Mercado Pago (cuenta `alltcoins`)

---

## 🛠️ Qué hacer concretamente

### 1) En Vercel (cuenta `alltcoins@hotmail.com`)

- Crear el proyecto
- Conectarlo al repo de GitHub (cuando lo subas desde la cuenta `byebut`)
- Agregar el dominio `byebut.com` / `www.byebut.com`

### 2) En Cloudflare — apuntar `byebut.com` al proyecto de Vercel

> **Referencia oficial:** [Get started - Cloudflare DNS](https://developers.cloudflare.com/dns/get-started/)
> El dominio `byebut.com` ya está en la cuenta `alltcoins@hotmail.com`.

Pasos concretos (cuenta `alltcoins@hotmail.com` → Cloudflare Dashboard):

1. **Añadir el sitio a Cloudflare** (si no está ya agregado)
   - Ir a Cloudflare Dashboard → **Add a site**
   - Ingresar `byebut.com` → elegir plan **Free**
   - Cloudflare escanea automáticamente los registros DNS existentes

2. **Cambiar los nameservers en el registrador de dominios**
   - Cloudflare te asigna **2 nameservers** (ej: `algo.ns.cloudflare.com`)
   - Ir al registrador donde compraste `byebut.com` y reemplazar los nameservers actuales por los de Cloudflare
   - La propagación puede tardar hasta 24h (Cloudflare te avisa por email cuando está activo)

3. **Crear los registros DNS para apuntar a Vercel**
   - En Cloudflare Dashboard → **DNS → Records**, agregar:

   | Tipo    | Nombre                   | Contenido                                                                     | Proxy      |
   | ------- | ------------------------ | ----------------------------------------------------------------------------- | ---------- |
   | `CNAME` | `byebut.com` (apex/raíz) | el target que te da Vercel (ej: `cname.vercel-dns.com` o `byebut.vercel.app`) | 🟠 Proxied |
   | `CNAME` | `www`                    | `byebut.vercel.app` (o el mismo target de Vercel)                             | 🟠 Proxied |

   > Si Vercel te da IPs para el dominio raíz (A records, ej: `76.76.21.21`), usá esos **A records** en vez del CNAME apex.
   > En el dashboard de **Vercel → Project → Domains** te muestra exactamente qué registros crear (A y/o CNAME). Seguí los que te indique Vercel.

4. **Activar el proxy de Cloudflare (nube naranja 🟠)**
   - Cuando el estado del sitio sea **Active**, asegurate de que los registros estén en **Proxied** (nube naranja)
   - Así Cloudflare protege, cachea y sirve el tráfico de `byebut.com` y `www.byebut.com`

5. **Agregar el dominio en Vercel**
   - En **Vercel (cuenta `alltcoins`) → Project → Settings → Domains**
   - Agregar `byebut.com` y `www.byebut.com`
   - Vercel verifica que el DNS ya apunta correctamente

### 3) En GitHub (cuenta `byebut@hotmail.com`)

- Crear el repositorio del proyecto en la cuenta `byebut`
- Aunque Vercel esté en la otra cuenta (`alltcoins`), se puede conectar igual

### 3.5) En Cloudflare — Origin CA keys (SSL entre Cloudflare y Vercel)

> **Referencia oficial:** [Get Origin CA keys](https://developers.cloudflare.com/fundamentals/api/get-started/ca-keys/)
> ⚠️ **Importante:** Origin CA keys (Service Keys) están **deprecadas** y se eliminarán el **30 de septiembre de 2026**.

Para autenticar requests del API de certificados **Origin CA** (los certificados SSL que se instalan en el servidor de origen — en este caso Vercel — para que el tráfico entre Cloudflare y el origen sea cifrado), **NO usar Origin CA keys**. En su lugar:

1. Crear un **API Token** en Cloudflare Dashboard → **My Profile → API Tokens → Create Token**
2. Con permisos: **Zone → SSL and Certificates → Edit** (sobre el dominio `byebut.com`)
3. Usar ese token en el header `X-AUTH-USER-SERVICE-KEY` en las requests al API de Origin CA

Esto aplica a la configuración SSL/TLS de `byebut.com` entre Cloudflare y Vercel (modo SSL **Full**). Las Origin CA keys quedan fuera de uso por deprecación.

### 3.6) En Cloudflare — MCP server portals (AI controls)

> **Referencia oficial:** [MCP server portals](https://developers.cloudflare.com/cloudflare-one/access-controls/ai-controls/mcp-portals/)

Los **MCP server portals** centralizan múltiples servidores [Model Context Protocol (MCP)](https://www.cloudflare.com/learning/ai/what-is-model-context-protocol-mcp/) en un único endpoint HTTP, protegidos por Cloudflare Access. Útil cuando se quiera exponer herramientas/prompts de IA a agentes (Claude, Code Mode, etc.) de forma segura.

Características clave:

- **Acceso a múltiples MCP servers** desde un solo portal URL (soportan MCP servers sin auth y con OAuth vía Access for SaaS)
- **Herramientas personalizadas por portal**: elegir qué tools y prompts exponer a los usuarios/agentes
- **Aliases y descripciones editables** sin modificar el upstream
- **Code Mode**: colapsa todas las tools en una sola tool `code` (el agente escribe JavaScript que corre en un Dynamic Worker aislado)
- **Observabilidad**: Cloudflare Access loguea cada request de las tools
- **Soporte OAuth 2.0** para clientes no-browser (reciben `401` con `WWW-Authenticate` → endpoints OAuth de Access) y **service tokens** para machine-to-machine

Prerequisitos:

- Dominio activo en Cloudflare (`byebut.com` — ya está en cuenta `alltcoins`)
- Full setup o partial (CNAME) setup en DNS
- Un **identity provider** configurado en **Cloudflare Zero Trust**

Dónde se configura:

- Cloudflare Dashboard → **Zero Trust → Access controls → AI controls → MCP servers** (agregar server) y **MCP server portals** (crear portal)

### 4) En Cloudflare R2 — Storage de archivos (S3-compatible)

> **Referencia oficial:** [Cloudflare R2 - S3 API](https://developers.cloudflare.com/r2/api/s3/api/)
> Las credenciales (Access Key ID + Secret Access Key) se crean en **Cloudflare Dashboard → R2 → Manage R2 API Tokens**.

Estado actual (2026-08):

- ✅ Token de API creado (`ByeBut-1.0`, cuenta `3855e5c720be5faa832a4e663172a56e`)
- ✅ Access Key ID y Secret Access Key creados
- ✅ Endpoint S3: `https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com`
- ⚠️ **PENDIENTE:** Habilitar R2 en el Dashboard de Cloudflare (la API devuelve `Please enable R2 through the Cloudflare Dashboard`)
- ⚠️ **PENDIENTE:** Crear el bucket (recomendado: `byebut`)

Pasos pendientes:

1. Ir a **Cloudflare Dashboard** (cuenta `alltcoins@hotmail.com`)
2. **R2 → Get started** para activar el servicio (plan gratuito incluido)
3. **R2 → Create bucket** → nombre `byebut` (o `byebut-assets`)
4. Verificar que el token `ByeBut-1.0` tenga permiso **Object Read & Write** sobre el bucket
5. Guardar las credenciales en las variables de entorno (ver abajo)

Variables de entorno (`.env` local y **Vercel → Settings → Environment Variables**):

```bash
R2_ACCOUNT_ID="3855e5c720be5faa832a4e663172a56e"
R2_ACCESS_KEY_ID="<Access Key ID>"
R2_SECRET_ACCESS_KEY="<Secret Access Key>"
R2_BUCKET="byebut"
R2_ENDPOINT="https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com"
```

> ⚠️ **Seguridad:** Estas credenciales van en `.env` (local, ignorado por git) y en Vercel. **NUNCA** en código o archivos versionados.

### 5) Variables de entorno en Vercel

- Las de **Supabase** (de la cuenta `byebut@hotmail.com`)
- Las de **Mercado Pago** (de la cuenta `alltcoins@hotmail.com`)
- Las de **Cloudflare R2** (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_ENDPOINT` — cuenta `alltcoins`)
- Cualquier secret relacionado con `byebut.com` (dominio de Cloudflare, cuenta `alltcoins`)

---

## 📊 Resumen de decisión final

| Servicio                    | Email a usar            | Motivo                                             |
| --------------------------- | ----------------------- | -------------------------------------------------- |
| **Vercel**                  | `alltcoins@hotmail.com` | Teléfono ya usado                                  |
| **Cloudflare (dominio)**    | `alltcoins@hotmail.com` | Dominio ya está                                    |
| **Cloudflare (R2 Storage)** | `alltcoins@hotmail.com` | Storage de archivos (avatares, imágenes, adjuntos) |
| **Mercado Pago**            | `alltcoins@hotmail.com` | Pagos                                              |
| **Supabase**                | `byebut@hotmail.com`    | Ya está limpio                                     |
| **GitHub**                  | `byebut@hotmail.com`    | Crear el repo acá                                  |

---

## 🚫 Qué NO hacer

- ❌ **NO** intentar crear una segunda cuenta de Vercel con el mismo teléfono.
- ❌ **NO** mover el dominio `byebut.com` fuera de Cloudflare/`alltcoins`.
- ❌ **NO** mezclar las credenciales de Supabase de la cuenta `byebut` con la cuenta `alltcoins`.
- ❌ **NO** hardcodear emails o credenciales en el código.
- ❌ **NO** cambiar la estructura de cuentas sin actualizar ESTE documento primero y commitearlo junto con el cambio.

---

## 📁 Archivos relacionados

- `README.md` — vista rápida con enlace a este documento
- `docs/DEPLOYMENT_GUIDE.md` — guía de deployment (referencia a esta decisión)
- `.env.example` / `.env.staging.example` — variables de entorno (verificar que usen los valores de estas cuentas)
- `server/services/storageR2.ts` — servicio de Cloudflare R2 (S3-compatible) ya implementado
- `server/index.ts` — health check R2 (`/api/health/r2`) y config (`/api/r2/config`)
- `scripts/setup/setup-r2-env.ps1` — helper retirado por contener credenciales. La integración R2 de `server/services/storageR2.ts` sigue pendiente de revisión; no copiar claves de la documentación histórica.
- Guía oficial de Cloudflare DNS: https://developers.cloudflare.com/dns/get-started/
- Guía oficial de Cloudflare R2 (S3 API): https://developers.cloudflare.com/r2/api/s3/api/
- Guía oficial de Cloudflare Origin CA keys: https://developers.cloudflare.com/fundamentals/api/get-started/ca-keys/
- Guía oficial de Cloudflare MCP server portals: https://developers.cloudflare.com/cloudflare-one/access-controls/ai-controls/mcp-portals/

---

## ✅ Checklist pre-commit / pre-push / pre-deploy

- [ ] Leí `DECISION_CUENTAS_Y_SERVICIOS.md`
- [ ] Las credenciales que voy a usar pertenecen a la cuenta correcta según la tabla de resumen
- [ ] No estoy creando cuentas duplicadas ni migrando servicios de email
- [ ] Si cambié la estructura de cuentas → actualicé este documento primero y lo incluí en el commit

---

_Última actualización: 2026-08 · Decisión tomada y confirmada._
