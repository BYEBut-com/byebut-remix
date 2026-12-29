# ADR 0003: No migrar a Upstash para infraestructura core y ruta serverless opcional

- **Fecha:** 2026-12-27
- **Estado:** Aceptada
- **Última verificación:** 2026-12-27 (contra disco en `server/`, `landing-next/`, `rust-*/`, `ecosystem.config.cjs`)

## Contexto

Se evaluó el catálogo completo de Upstash (Redis, Vector, QStash, Workflow, Search, Box, Blob, Realtime, Rate Limit, AI Tracking y Agent Setup) frente a la infraestructura real ya implementada en ByeBut Remix.

## Decisión

1. **No migrar ni contratar Upstash** para capacidades ya cubiertas en el monorepo:
   - **Blob**: cubierto por Cloudflare R2 vía `@aws-sdk/client-s3` y `getSignedUrl` (`server/services/storageR2.ts`, `server/utils/r2Storage.ts`).
   - **Realtime**: cubierto por WebSocket server (`server/services/websocketServer.ts`, `byebut-ws-server` en pm2), `systemEventBus.ts`, `rustWsProxy.ts` y `landing-next/src/hooks/useRealtime.ts`.
   - **Rate Limit**: cubierto por `express-rate-limit` + `rate-limit-redis` con circuit breaker y fallback a memoria (`server/middleware/rateLimiter.ts`), `apoptosisRateLimiter.ts`, y `HierarchicalLimiter` en Rust (`rust-shared-modules/src/common/resilience/hierarchical_limiter.rs`).
   - **Redis**: cubierto por `ioredis`/`redis` (`server/lib/redis.ts`, `redisCache.ts`, `distributedLock.ts`, `dashboardCache.ts`) y `rust-intelligent-cache` (BICC).

2. **Ruta serverless opcional (solo bajo demanda, sin costo por defecto)**:
   - Si en el futuro algún despliegue corre en modo **serverless puro** (ej. Vercel/Edge sin Express ni pm2 activos 24/7):
     - **Redis REST**: usar `REDIS_URL` apuntando a un endpoint Redis serverless (ya documentado en `server/REDIS_SETUP.md`, `server/utils/CACHE_SETUP.md` y `server/scripts/configureRedisRailway.ts`).
     - **QStash / Workflow**: evaluar solo para reemplazar `node-cron` (`server/cron/*`), colas `bull` y flujos HTTP largos con retries/DLQ que hoy corren en procesos persistentes.
   - No se habilitan credenciales ni llamadas a proveedores pagos sin autorización explícita del usuario.

3. **Gaps reales que sí se atacan adentro del repo (gratis, self-hosted)**:
   - **AI Tracking**: detección y conteo de crawlers/agentes de IA y hits a `/llms.txt` en `landing-next/src/proxy.ts` + auditoría `robots.ts` vs `public/llms.txt`.
   - **Box / Sandboxing**: capa de aislamiento real de procesos/subprocesos para complementar la contención lógica de `rust-autonomous-sidecar/src/containment.rs`.
   - **Búsqueda multi-tenant en Postgres**: preparar migración con `tsvector` + `pgvector` directo en Supabase como evolución de `canonical_fts.rs` y `semantic_store.rs` (pensados hoy para corpus interno/local).

## Consecuencias

- **Positivas**: cero duplicación de infraestructura, cero costo recurrente innecesario, se mantiene la precedencia local-first.
- **Trade-off**: mientras se use pm2/Express/sidecars persistentes se mantiene la operación de esos procesos; la opción serverless queda documentada sin acoplar el código.
