# LOCAL AUTH GAP ANALYSIS — 2026-11-06

> Objetivo: cerrar el ciclo "registro con email en servidor propio" (self-hosted,
> sin Google/Supabase Cloud) para familias, empresas y gobierno. Este documento
> mapea el estado real del código y las inconsistencias encontradas.

## 1. Arquitectura de auth real (verificada en disco)

**Todo el auth converge en Supabase Auth (GoTrue). No existe auth propio con
bcrypt en runtime.** Cuatro entry points, todos terminan en Supabase:

| Entry point                               | Archivo                                                                                 | Mecanismo                                                                                           |
| ----------------------------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Browser (registro/login UI)               | `landing-next/src/contexts/AuthContext.tsx:142-169`                                     | `supabase.auth.signUp/signInWithPassword` directo a `NEXT_PUBLIC_SUPABASE_URL`                      |
| Browser (auth-store, versión alternativa) | `landing-next/src/contexts/auth-store.ts:185-243`                                       | `fetch(NEXT_PUBLIC_API_URL + /api/auth/register)` → Express :3002, luego `supabase.auth.setSession` |
| Next.js API routes                        | `landing-next/src/app/api/auth/{register,login,logout,session,reset-password}/route.ts` | supabase-js con service/anon key                                                                    |
| Express backend                           | `server/routes/auth.ts`                                                                 | `supabaseAdmin.auth.admin.createUser` / `signInWithPassword` / `refreshSession`                     |

Verificación de token: `server/middleware/auth.ts` → `verifySupabaseToken()` →
`supabaseAdmin.auth.getUser(token)` (`server/services/supabaseClient.ts:79-89`).
Es decir: **sin un GoTrue alcanzable, no hay auth — punto.**

Tablas que el código espera (todas del linaje Supabase): `profiles`,
`accounts`, `account_members`, `verification_codes`, `devices_unified`,
`audit_log`, `subscriptions`, etc. — definidas en `supabase/migrations/` y
SQL suelto en `supabase/`.

## 2. La pieza faltante NO es "implementar login"

El producto ya está construido sobre Supabase Auth. La pieza faltante es
**un Supabase funcional y completo en modo local**. El stack local de
Supabase CLI ya corre (`127.0.0.1:54321` API / `54322` Postgres / `54324`
Mailpit), pero hoy está roto en tres puntos:

### Bug A — Keys Supabase aleatorias en el arranque local

`scripts/setup/local-env.mjs:103-105, 122-126` genera
`SUPABASE_ANON_KEY`/`SUPABASE_SERVICE_ROLE_KEY` como
`randomBytes(32).toString('hex')` — strings hex aleatorios que **no son
JWTs ni keys sb_*** válidas. Todo `auth.*` contra `127.0.0.1:54321`
responde 401. Debe usar las keys reales que imprime `npx supabase status`
(`ANON_KEY`, `SERVICE_ROLE_KEY` JWT demo, o `PUBLISHABLE_KEY`/`SECRET_KEY`).

### Bug B — DATABASE_URL apunta al Postgres equivocado

`local-env.mjs:115-120` fija `DATABASE_URL=...@127.0.0.1:5432/byebut_staging`,
pero `docker-compose.yml:13` publica Postgres en **`127.0.0.1:5433`**. El
puerto 5432 lo ocupa un **PostgreSQL nativo de Windows** (PID 4116, servicio
local) — o sea, el backend se conecta a una base distinta de la del compose
(`byebut-postgres` container). Tres Postgres conviviendo: nativo :5432,
compose :5433, Supabase :54322.

### Bug C — Supabase local sin esquema de aplicación

`GET /rest/v1/profiles` contra `127.0.0.1:54321` → `PGRST205: Could not find
the table 'public.profiles'`. Las migraciones de `supabase/migrations/`
nunca se aplicaron al stack local. Además **no existe `supabase/config.toml`**
en el repo → el workflow `supabase db push`/`migration` no está configurado;
`supabase status` funciona pero el proyecto no es gestionable como código.

## 3. Inconsistencias estructurales (no bugs, pero bloquean coherencia)

1. **Dos linajes de esquema divergentes.**
   - Linaje Supabase (el que el código usa): `supabase/migrations/` (14
     archivos activos + backups en `.temp_*`) + ~30 SQL sueltos en
     `supabase/` raíz + `migrations/` (31 archivos) +
     `server/supabase/migrations/` (11). **4 directorios de migraciones.**
   - Linaje local-first (muerto): `local/migrations/` (3 archivos) crea
     `users` con `password_hash` bcrypt — nada en el runtime la consulta.
     Se monta en el compose DB (`docker-entrypoint-initdb.d`) pero el server
     busca `profiles`/`accounts`/`account_members`, que ahí no existen.

2. **Dos caminos de registro con semántica distinta.**
   - Express `/api/auth/register`: `email_confirm: true` (auto-confirma).
   - Browser `supabase.auth.signUp`: NO auto-confirma → en local requiere
     leer el email de confirmación en Mailpit (:54324). Mismo producto,
     dos comportamientos.

3. **`accountType` se descarta.** El register UI ofrece
   family/enterprise/school/government (`register/page.tsx:21-32`) pero
   `AuthContext.signUp` hardcodea `user_type: 'family'`
   (`AuthContext.tsx:153`). El selector es cosmético hoy.

4. **OTP telefónico depende de Twilio** (`server/services/otpService.ts`)
   — externo, y `local-env.mjs` lo deshabilita (`TWILIO_*=''`). El
   consentimiento parental por OTP no funciona en modo local; la tabla
   `verification_codes` solo existe en el linaje Supabase. Mailpit cubre
   email, no SMS.

5. **OAuth Google/Facebook siempre visible** pero en Supabase local no hay
   credenciales OAuth configuradas → botones muertos en modo local.
   Aceptable si email+password es el camino local, pero la UI no lo
   comunica.

6. **`requireAuthDevBypass`** (`server/middleware/auth.ts:508-534`): con
   `NODE_ENV=development` devuelve un user admin falso sin token. Si un
   despliegue "local-first" de cliente corre con NODE_ENV=development,
   toda la API queda abierta. Verificar que ningún arranque de producción
   local use ese middleware.

7. **`BYEBUT_STORAGE_MODE=cloud`** (.env:206) + `getStorageMode()` default
   `'cloud'` (`localDatabase.ts:108-115`): la garantía "datos de menores no
   salen" depende de seteo explícito por dispositivo, no es automática.

## 4. Camino coherente para cerrar (recomendación)

**Opción A — Supabase self-hosted como única fuente (recomendada).**
El producto ya vive en GoTrue/PostgREST/RLS; reinventar auth propio
(`local/migrations`) duplicaría GoTrue y todas las RLS policies.

1. Fix `local-env.mjs`: leer keys reales de `supabase status` (o archivo
   generado por `scripts/setup/`), no `randomBytes`.
2. Fix `DATABASE_URL`: `127.0.0.1:5433` (compose) o decidir que la DB de
   datos ES la de Supabase local (`127.0.0.1:54322`) — una sola, no dos.
3. Crear `supabase/config.toml` y consolidar migraciones: aplicar
   `supabase/migrations/` al stack local (`supabase db reset`/`db push`).
   Archivar `local/migrations/` como referencia o eliminarlo del compose.
4. OTP: definir fallback local (código fijo/log en Mailpit/Redis) o
   documentar que OTP parental requiere Twilio incluso en self-hosted.
5. `accountType`: propagarlo a `user_metadata.user_type` o quitar el
   selector hasta implementarlo.
6. AuthContext.signUp: decidir una sola semántica de confirmación de email.

**Opción B — auth propio (bcrypt + JWT)**: solo si se quiere eliminar la
dependencia de Supabase por completo. Costo alto: reimplementar GoTrue,
sesiones, refresh tokens, RLS-equivalente en Express, y migrar 4 entry
points. No recomendado salvo requisito de air-gap total.

## 5. Estado de verificación

- [x] Auth 100% Supabase Auth (4 entry points verificados en código)
- [x] Keys aleatorias en `local-env.mjs` (bug confirmado leyendo el archivo)
- [x] DATABASE_URL :5432 vs compose :5433 (bug confirmado + 3 Postgres vivos)
- [x] `public.profiles` ausente en Supabase local (PGRST205 vía REST)
- [x] Sin `supabase/config.toml` en el repo
- [ ] No se verificó si `byebut_staging` existe en el Postgres nativo :5432
- [ ] No se auditaron `rust-sidecar`/`go-backend`/`device-agent` a fondo
      (usan DEVICE_JWT_SECRET propio + DATABASE_URL; auth de usuario sigue
      siendo Supabase del lado Express)

## 6. RESUELTO (2026-11-06, misma sesión)

Implementado el camino A. Verificado end-to-end contra el stack local:

1. **`scripts/setup/local-env.mjs`**: `resolveLocalSupabaseCredentials()` lee
   las keys reales vía `npx supabase status -o env` (cacheado, fallback a las
   demo keys públicas del CLI). `DATABASE_URL` ahora apunta al Postgres de
   Supabase local `127.0.0.1:54322/postgres` — una sola fuente de datos en
   modo host. Tests actualizados (`local-env.test.mjs`, 8/8 pass).
2. **`supabase/config.toml`**: creado vía `npx supabase init`
   (`project_id = "ByeBut_Remix"`, coincide con contenedores corriendo).
3. **`supabase db reset --local`**: aplicadas las 14 migraciones curadas +
   nueva `20261106000001_api_role_grants.sql` (grants estándar de Supabase
   que faltaban: `devices_unified`, `verification_codes` devolvían 42501).
4. **Verificación E2E**: `admin.createUser` → `signInWithPassword` →
   `getUser(token)` (idéntico a `verifySupabaseToken`) → trigger
   `on_auth_user_created` crea la fila en `public.profiles`. Signup anterior
   vía `/auth/v1/signup` también OK.

### Pendiente conocido tras el fix

- Tablas de features no-auth ausentes del set curado: `accounts`,
  `account_members`, `child_profiles`, `organizations`, `audit_log`
  (existen definiciones en `supabase/migrations/.temp_migration_backup/`
  pero son interdependientes — promoverlas requiere la consolidación de
  migraciones, no un fix puntual).
- OTP telefónico sigue dependiendo de Twilio (externo).
- OAuth Google/FB no configurado en el stack local.
- Dump del schema remoto → local no fue posible (IPv6/SSL/PAM en
  `db.<ref>.supabase.co:5432`); si se requiere paridad total de datos,
  usar el pooler `aws-0-<region>.pooler.supabase.com` con
  `postgres.<ref>` como usuario.
- `local/migrations/` sigue siendo esquema muerto (linaje alternativo);
  candidato a archivar una vez validado el camino Supabase local.
