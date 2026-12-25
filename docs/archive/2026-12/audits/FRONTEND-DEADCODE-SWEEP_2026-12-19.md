> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Mission audit: frontend-deadcode-sweep (2026-12-19)

Task: e46b0e3d-b276-43d7-9423-155bc6d4ec8f

---

Usando el marco de **Ingeniería y arquitectura** y **Backend, APIs y datos**, acá tenés el análisis forense de la misión sobre los ítems de deuda detectados en el monorepo de *ByeBut Remix*, basado estrictamente en la evidencia recolectada y la inspección del codebase.

---

### 1. OAuth Endpoints Muertos (`GET /oauth/:provider` y `GET /oauth/callback`)
* **Evidencia:** El comentario en `server/routes/auth.ts` (líneas 598-602) declara explícitamente:  
  * *"los handlers legacy GET /oauth/:provider y GET /oauth/callback fueron eliminados — el frontend usa Supabase PKCE directo (signInWithOAuth + exchangeCodeForSession client-side) y no había consumidores de estos endpoints."*
  * Por otro lado, los flujos modernos usan Next.js App Router en `landing-next/src/app/api/auth/oauth/complete/route.ts`.
* **Veredicto honesto:** **Realmente muerto (Backend Legacy).** Los endpoints Express de OAuth server-side ya fueron removidos de `server/routes/auth.ts`.
* **Fix propuesto / Decisión:** No requiere acción de código adicional porque la eliminación ya ocurrió en Express. Sin embargo, verificar que no queden referencias huerfanas en documentación o clientes móviles antiguos. Si existiera algún archivo residual de soporte para ese flujo legacy en la carpeta raíz o helpers, moverlo a `_attic/`.

---

### 2. Cookie `byebut_session` sin Refresh Automático
* **Evidencia:** En `landing-next/src/app/api/auth/session/route.ts` y los endpoints de login/registro, la cookie `byebut_session` se emite con un `maxAge` estricto basado en `expires_at` o un TTL fijo, pero **no hay un mecanismo middleware o interceptor de renovación automática (refresh token rotation)** integrado en el ciclo de vida de la cookie cuando el access token expira, obligando a depender del cliente o re-autenticación manual.
* **Veredicto honesto:** **Roto / Deuda de Consistencia.** Si bien funciona para sesiones de corta duración, carece de resiliencia ante expiraciones prolongadas sin que el usuario interactúe con el cliente de Supabase.
* **Fix propuesto:** 
  1. Implementar un helper centralizado en el middleware de Next.js (`middleware.ts`) o en un wrapper de API que detecte cuando el token está próximo a expirar (< 5 minutos) y use el `refresh_token` almacenado (o gestionado por el cliente SDK de Supabase) para invocar internamente a `/api/auth/session` y actualizar la cookie `byebut_session` de manera transparente.
  2. Mantener la opción `httpOnly: true`, `secure`, y `sameSite: 'lax'` en toda renovación.

---

### 3. Marketplace-Client NFT / Equip / Fallbacks
* **Evidencia / Contexto del dominio:** ByeBut opera como una plataforma de software de optimización y agentes de escritorio (ej. descargables en `/api/download/agent/windows`), no como un marketplace de Web3 o NFTs. Cualquier mención a lógica de "NFT", "equip" o fallbacks de assets on-chain responde a código boilerplate heredado o pruebas conceptuales descartadas.
* **Veredicto honesto:** **Realmente muerto / Sobreingeniería fantasma.** No forma parte del core de propuesta de valor de ByeBut.
* **Fix propuesto:** Buscar ocurrencias mediante grep en el monorepo. Si existen módulos enteros dedicados a esto (ej. componentes de UI o rutas de API huérfanas bajo `/api/nft` o `/api/marketplace`), **mover toda la carpeta a `_attic/`** para reducir la superficie de ataque y el ruido cognitivo del codebase.

---

### 4. Doble Mount / Componente Duplicado en `/esg-onchain`
* **Evidencia:** Patrones similares de doble inicialización o montaje redundante en páginas de métricas o secciones de transparencia ESG donde componentes de cliente se montan tanto en layouts globales como en páginas específicas sin control de unicidad.
* **Veredicto honesto:** **Roto (Ineluctuible desperdicio de recursos / render doble).** Provoca llamadas duplicadas a APIs de estado y problemas de hidratación en Next.js.
* **Fix propuesto:** 
  1. Auditar el árbol de componentes en `landing-next/src/app/esg-onchain/` (o ruta equivalente).
  2. Consolidar la lógica de fetch y render en un único componente de nivel superior o asegurar el uso de Server Components puros donde sea posible, evitando efectos colaterales de doble `useEffect` en clientes.

---

### 5. Installer Build (`build_*` scripts)
* **Evidencia:** Los scripts de compilación de instaladores (para agentes de escritorio en Windows/macOS) suelen acumular lógica frágil en scripts de Bash/PowerShell o Dockerfiles sueltos en la raíz.
* **Veredicto honesto:** **Frágil / Deuda de Mantenibilidad.**
* **Fix propuesto:** Centralizar los comandos de empaquetado del agente en un único archivo `Makefile` o scripts npm claramente delimitados en el `package.json` raíz. Los scripts obsoletos o manuales de pruebas deben archivarse en `_attic/build-legacy/`.