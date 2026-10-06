# Stack técnico real — ByeBut Remix

**Última actualización**: 2026-08-27

---

## Frontend

**Landing**: Next.js 14+ (App Router)  
**Path**: `landing-next/`  
**Deploy**: Vercel (configurado)

**UI**: Tailwind CSS + shadcn/ui (si aplica)  
**Forms**: React Hook Form + Zod validation

**NO usar**:

- ❌ Remix (nombre legacy del repo, pero es Next.js)
- ❌ Vite (no es el bundler)

---

## Backend

**API principal**: Express.js  
**Path**: `server/`  
**Deploy**: Railway (configurado)

**Endpoints críticos**:

- `/devices/register`
- `/devices/heartbeat`
- `/auth/device-token`

**NO usar**:

- ❌ NestJS (no está en el proyecto)
- ❌ tRPC (no configurado)

---

## Base de datos

**Supabase Postgres** (hosted)  
**ORM**: Ninguno. SQL directo con `pg` client.  
**Migrations**: `supabase/migrations/`

**Schema validator**: Zod (en rutas Express)

**NO usar**:

- ❌ Drizzle ORM
- ❌ Prisma
- ❌ TypeORM

---

## Cache / Cola

**Redis** (Railway addon configurado)  
**Uso**: Session cache, device heartbeat buffer

**Cliente**: `ioredis`

---

## Real-time

**Rust sidecar** (experimental)  
**Path**: `rust-sidecar/`  
**Stack**: Axum + WebSocket + Tokio

**Agentes**: `rust-sidecar/crates/swarm/`

**Status**: experimental. NO commitear cambios estructurales sin contract.

---

## Device Agent

**Python** (producción)  
**Path**: `device-agent/`  
**Deploy**: se instala en el device del menor

**Dependencias**: `psutil`, `requests`, `APScheduler`

---

## Logs / Observability

**Un logger**, no tres:

- Backend Express → `winston` o `pino`
- Rust → `tracing`
- Python → `logging` stdlib

**Analytics**: Un cliente, pendiente decisión (Plausible / PostHog / custom).

---

## Testing

**Pendiente setup estable**. Hasta entonces:

- `bench.py` mide lo que existe (git, schema, sensores, claims)
- `skip` ≠ `pass`

Cuando haya runner confiable:

- Node: `vitest` o `jest`
- Rust: `cargo test`
- Python: `pytest`

---

## CI/CD

**GitHub Actions** (pendiente configurar harness hooks en CI)  
**Deploy**:

- Landing → Vercel (push a `main`)
- Backend → Railway (push a `main`)

---

## Env

**Variables críticas** (no commitear):

- `DATABASE_URL` (Supabase)
- `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `DEVICE_JWT_SECRET`
- `REDIS_URL`

**Template**: `.env.example`  
**Active**: `.env` (gitignored)

---

_Si hay conflicto entre este archivo y AGENTS.md, AGENTS.md gana._
