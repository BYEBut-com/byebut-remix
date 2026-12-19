# ADR-0001: Headers de correlación unificados

- **Estado**: aceptado (2026-12-18)
- **Contexto**: el stack tiene UI (Next.js) → Express (`server/`) → Rust sidecars → Postgres. Para correlacionar un error "en un pase" hace falta un solo ID por request en toda la cadena. Históricamente convivían dos headers: `requestLogger` inyectaba `x-correlation-id` y varias rutas (`drp`, `quantum_swarm`, `speculative`, `payments`, `dlocal`) leían `x-request-id` de forma ad-hoc, generando IDs distintos y desconectados.
- **Decisión**: `server/middleware/requestLogger.ts` es el punto único de correlación. Acepta `x-request-id` **o** `x-correlation-id` entrante (gana el primero), genera un UUID si no hay ninguno, y **inyecta ambos headers en `req.headers`** y los devuelve en la respuesta. Todo código downstream que lea cualquiera de los dos headers obtiene el mismo ID.
- **Propagación a sidecars**: `requestLogger` guarda el ID en `AsyncLocalStorage` (`server/services/requestContext.ts`) y un interceptor de axios en `RustSidecarBridge` (`server/services/rustBridge.ts`) lo reenvía como `x-correlation-id` + `x-request-id` en **todas** las llamadas salientes (`proxyRequest`, `proxyAgentRequest`, `proxyAgentStream`, `callRustFunction`). Cero cambios de firma; requests sin contexto HTTP (crons) no llevan header.
- **Consecuencias**:
  - Las rutas que ya leen `x-request-id` quedan cableadas sin refactor.
  - Proxies/sidecars que reenvíen headers propagan la traza gratis.
  - Código nuevo NO debe inventar un tercer header de correlación ni un ID propio si el request ya tiene uno; para propagar a otros clientes salientes, leer `getCorrelationId()` de `requestContext.ts` en un interceptor equivalente.
  - DB/logs: los `request_id` persistidos (webhooks, deletion requests, etc.) usan el mismo valor cuando vienen del header.
