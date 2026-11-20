# Deployment — Opciones y estado

> Movido desde `AGENTS.md` §17 el 2026-11-20. **Verificar contra disco antes de usar**: el contenido es del 2026-10-09 y puede estar desactualizado (trabajo reciente apunta a Railway como plataforma).

---

## 17. OPCIONES DE DEPLOYMENT (estado 2026-10-09)

### Opción Principal: Vercel + Render Hybrid (FREE)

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

### Opción Fallback: Railway (~$189/mes)

Para staging o prototipado rápido. Docs: `RAILWAY_SETUP.md`.

---
