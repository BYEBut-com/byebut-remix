# Deploy Paths — Canonical Map (2026-11-06)

Single source of truth for how ByeBut ships. Anything not listed here is
**attic/experimental** — do not use for new work.

## Canonical paths

| Surface                    | Path                                                                           | Mechanism                                                        | Evidence                                                                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Local full-stack dev       | `docker-compose.yml` (+ `scripts/setup/start-local.mjs` via `npm run dev:all`) | Docker Compose                                                   | compose services: db, redis, rust-sidecar, rust-media-sidecar, rust-sidecar-core-shadow (profile `rust-split-shadow`), go-backend, backend |
| Express API backend (prod) | `server/` → Railway                                                            | `railway.toml` + `nixpacks.toml` (builds `server/`, PORT 3002)   | `npm run dev:server` = `node --import tsx server/index.ts`                                                                                 |
| Next.js frontend (prod)    | `landing-next/` → Vercel                                                       | `vercel.json` (`buildCommand: cd landing-next && npm run build`) | `landing-next/package.json`                                                                                                                |
| Rust sidecars (containers) | per-crate `Dockerfile` + `Dockerfile.rust-sidecars` (multi)                    | Docker / compose                                                 | `.github/workflows/deploy-production.yml`                                                                                                  |
| BICC HTTP service (k8s)    | `helm/bicc-http-service/` + `docker/bicc-http-service.Dockerfile`              | Helm/K8s — **only for BICC**, not the whole app                  | `.github/workflows/bicc-ci.yml`                                                                                                            |

## Non-canonical / attic

- `k8s/` (raw manifests), `helm/` outside `bicc-http-service` — superseded by compose/Railway/Vercel for app deploys.
- `Dockerfile.rust-sidecar`, `Dockerfile.rust` — legacy single-sidecar images.
- `rust-sidecar/deploy/` — snapshots de release con binarios `.exe` compilados. **Decisión 2026-11-17**: fuera del tracking de git (gitignored); se conservan en disco como archivo local. Los binarios se regeneran con `cargo build --release` — no commitear nuevos snapshots.
- `go-backend/` — live in compose (telemetry ingestion, PORT 8081) but NOT part of Railway/Vercel prod path.
- `nixpacks.toml`, `railway.toml` at root — apply to the Express backend only.

## Rules

1. New services get a compose service + (if prod) a Railway/Vercel entry — not a new deploy system.
2. `rust-sidecar` (monolith) must not be added to compose/prod paths; use workspace sidecars.
3. Helm/K8s is reserved for infrastructure services (BICC), not app deployment.
