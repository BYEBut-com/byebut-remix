# Stack técnico real — ByeBut Remix

**Última verificación contra manifests**: 2026-10-06

---

## Frontend

**Landing**: Next.js 16 (App Router; versión declarada en `landing-next/package.json`)
**Path**: `landing-next/`  
**Deploy**: Vercel (configurado)

**UI**: Tailwind CSS + shadcn/ui (si aplica)  
**Forms**: React Hook Form + Zod validation

**NO usar**:

- ❌ Remix (nombre legacy del repo, pero es Next.js)
- No uses scripts Vite heredados del package raíz como entrypoint de `landing-next/`.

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

**Redis** (opcional; verifica el uso actual en el servicio afectado)
**No asumas** que el backend requiere Redis para arrancar.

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

Hay runners declarados en `package.json` y `landing-next/package.json`: `npm test`, `npm run type-check`, `npm run lint`, `npm run test:integration` y `npm run test:e2e`. El paquete Rust tiene sus propios tests Cargo; respeta la serialización definida en `AGENTS.md`. Elige el comando específico del área y confirma que el test se ejecutó; `skip` no significa `pass`.

---

## CI/CD

**GitHub Actions**: workflows bajo `.github/workflows/`; verifica `on`, `if` y nombres `.disabled` antes de afirmar que un pipeline se ejecuta. No hay hooks requeridos para CI.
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
