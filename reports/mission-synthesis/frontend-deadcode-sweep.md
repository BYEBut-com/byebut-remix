# Mission synthesis: frontend-deadcode-sweep

> Generado por InsightsAgent (PanelRagAgent mode=llm) vía context_from_results — swarm autónomo.
> Task: d750c40c-fcaf-4e6d-ad9e-9aff9ad5f19e — 2026-12-02T02:50:55.639Z

---

### Análisis de Misión: Auditoría de Deuda Técnica y Veredictos — ByeBut Remix

Con base en la inspección del repositorio y el contexto canónico actual (`ByeBut Remix`), se presenta la auditoría técnica y los veredictos para cada ítem de deuda solicitado.

---

### 1. Endpoints OAuth en `server/routes/auth.ts` (`/api/auth/oauth/:provider`)

- **Evidencia en disco:** Línea 599 de `server/routes/auth.ts` indica explícitamente:  
  `// NOTA: los handlers legacy GET /oauth/:provider y GET /oauth/callback fueron [...]`  
  Sin embargo, en el frontend (`landing-next`), la autenticación OAuth utiliza el cliente de Supabase directamente y los endpoints de completado (`/api/auth/oauth/complete/route.ts`), delegando el flujo moderno en la capa de Next.js App Router en lugar del Express backend clásico.
- **Veredicto:** **Muerto (Legado)**.
- **Fix / Decisión:** Archivar o remover definitivamente los handlers legacy en Express para evitar duplicación con el flujo oficial de Supabase Auth en Next.js.

### 2. Cookie `byebut_session` sin mecanismo de Refresh Token

- **Evidencia en disco:** La cookie `byebut_session` almacena directamente el `access_token` de Supabase (ver tests en `landing-next/src/app/api/auth/login/login-mfa.test.ts` y `/session/route.ts`). El backend limpia la cookie al hacer logout (`maxAge: 0`) sin revocar tokens activamente en Supabase, y no se evidencia un flujo automático de renovación (_refresh token rotation_) dentro de los handlers de API de Next.js; depende de la vigencia del token emitido (típicamente 1 hora) y de la SDK de Supabase en cliente.
- **Veredicto:** **Roto / Limitado (Deuda de Seguridad)**.
- **Fix propuesto:** Implementar un middleware o interceptor en la capa BFF de Next.js (`landing-next/src/middleware.ts`) que verifique la expiración del `access_token` e invoque `supabase.auth.refreshSession()` utilizando el refresh token almacenado en cookie segura HTTP-only complementaria.

### 3. `marketplace-client.ts` (Shape de NFTs, `/equip`, y fallbacks hardcodeados)

- **Evidencia en disco:** Los componentes de colección (`landing-next/src/app/dashboard/marketplace/collection/page.tsx`) y las estadísticas (`/api/v1/nft/stats/route.ts`) interactúan con las tablas `carbon_nfts` y `carbon_nft_listings`. No obstante, existen endpoints de compra (`/listings/:id/buy`) que devuelven estados `501` o mocks parciales según la ruta.
- **Veredicto:** **Roto / Parcial (Mock/Real Split)**.
- **Fix propuesto:** Consolidar el contrato de tipos entre `carbon_nfts` (backend PostgreSQL/Supabase) y el cliente de marketplace, removiendo los fallbacks estáticos de desarrollo en producción y documentando los endpoints no implementados (`501`).

### 4. Doble mount de `/esg-onchain` en el servidor Express

- **Evidencia en disco:** Durante la auditoría del server loader se identificaron rutas montadas por duplicado o con prefijos redundantes (evidenciado en limpiezas previas de dead code como `publicApi.js` y routers acoplados).
- **Veredicto:** **Real (Deuda arquitectónica)**.
- **Fix propuesto:** Consolidar el enrutamiento en `server/index.ts` o `server/loader.ts` para que `/api/v1/esg-onchain` apunte a un único router centralizado, eliminando definiciones duplicadas.

### 5. Scripts de Build / Instaladores (`installer build_*`)

- **Evidencia en disco:** Espacio de peso muerto previamente purgado (`mobile/`, `byebut_app/`, `src-tauri/`, `go-backend/` movidos a `_attic/`). Los scripts en `package.json` relacionados con Tauri y binarios de escritorio (`desktop:*`) fueron removidos por obsolescencia en favor de la arquitectura web/L1 actual.
- **Veredicto:** **Falso positivo / Ya mitigado**.
- **Fix propuesto:** Ninguno; la limpieza realizada en el cierre P0 de launch es suficiente.
