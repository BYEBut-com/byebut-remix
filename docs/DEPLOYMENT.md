# Deployment — Opciones y estado

> Verificar contra disco antes de usar. **Actualización 2026-12-24**: Railway quedó descartado por falta de cuota (servicio `byebut-remix` en `Failed`, CLI `Unauthorized`). La opción vigente es **self-hosted en la PC local + Cloudflare Tunnel** — ver `docs/BYEBUT_DEPLOY.md`.
>
> **Actualización 2026-12-27 (limpieza del loop de deploy)**: se borraron los workflows muertos `railway-deploy.yml`, `railway-vercel-integrated-deploy.yml` y `supabase-migrations.yml` (path trigger inexistente + script deprecado). Deploys vigentes: frontend a Vercel **solo vía GitHub Actions** (`test-and-build.yml` → `vercel deploy --prod` en push a `main`; `deploy.yml` → preview en `main`, prod en branch `production`), migraciones Supabase vía `database-migrations.yml` (`supabase/migrations/**` → `supabase db push`). La integración git nativa de Vercel quedó apagada (`vercel.json` → `git.deploymentEnabled: false`) para evitar doble deploy.

---

## OPCIÓN VIGENTE: Self-hosted PC + Cloudflare Tunnel ($0)

- Esta PC (pm2 24/7) ES producción: Express :3102, 11 sidecars, Next :3100.
- `api.byebut.com` → Cloudflare Tunnel → :3102 (outbound only, sin abrir puertos).
- Frontend sigue en Vercel (`byebut.com`), rewrites `/api/*` → `NEXT_PUBLIC_API_URL`.
- Deploys: `byebut-deploy` (:4041) — poller git + webhook + `POST /deploy|/rollback`.
- Doc completo: `docs/BYEBUT_DEPLOY.md`

## Opciones históricas

### Opción Principal (histórica): Vercel + Render Hybrid (FREE)

- Next.js → Vercel (sin cold boot)
- Express Backend → Render (cold boot 30-60s)
- Rust Sidecar → Render (cold boot)
- PostgreSQL → Supabase (ya configurado)
- Redis → Upstash (10k commands/día gratis)

Docs: `docs/VERCEL_RENDER_HYBRID_DEPLOYMENT.md`
Config: `server/render.yaml` (`rust-sidecar/render.yaml` volvió con el restore pero el sidecar no está desplegado — los sidecars vivos se deployan por sus propios configs)
CI/CD: `.github/workflows/railway-vercel-integrated-deploy.yml`

### Opción Alternativa: Hetzner + Coolify (~$21/mes)

Docs: `docs/HETZNER_COOLIFY_MIGRATION.md`
Scripts: `scripts/setup-hetzner-coolify.sh` / `.ps1`

### Opción Fallback: Railway (~$189/mes) — DESCARTADA 2026-12-24

Sin cuota disponible; servicio en `Failed`. Si se retoma: docs en `docs/railway/` y `.env.railway*`.

---
