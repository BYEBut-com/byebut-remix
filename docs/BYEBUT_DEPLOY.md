# BYEBUT DEPLOY — arquitectura self-hosted documentada

> **Qué describe**: una arquitectura posible de deployment self-hosted: Express en una PC con pm2, publicado mediante Cloudflare Tunnel; Git → build → health-gate → ledger → rollback. Requiere mantener la PC y sus servicios disponibles. Este documento no demuestra que esa infraestructura esté activa ni que el costo total sea cero.
>
> **Estado operativo**: no verificado. La disponibilidad del backend, del túnel, del proyecto Vercel y del flujo web→API requiere comprobación en vivo. No tomes los comandos de este runbook como evidencia de que los servicios estén configurados o ejecutándose.

## Arquitectura

```
Usuario → byebut.com (Vercel, Next.js)
              │  rewrites /api/* → NEXT_PUBLIC_API_URL
              ▼
        api.byebut.com ──Cloudflare Tunnel (outbound only)──► 127.0.0.1:3102 Express
        ws.byebut.com  ──(mismo túnel)─────────────────────► 127.0.0.1:8085 ws-server

        pm2: byebut-deploy (:4041, loopback)
          ├─ POST /deploy | /rollback     (Bearer BYEBUT_DEPLOY_TOKEN)
          ├─ GET  /status | /ledger       (Bearer)
          ├─ POST /github-webhook         (HMAC-SHA256)
          └─ poller: cada BYEBUT_DEPLOY_POLL_SECS (300) → git fetch → deploy si hay drift
```

Nada escucha en la red local ni se abre puerto del router: el túnel es una conexión saliente de `cloudflared` hacia Cloudflare.

## Componentes

| Pieza | Archivo | Rol |
|---|---|---|
| Orquestador | `scripts/deploy/orchestrator.mjs` | fetch → pull --ff-only → clasificar paths → build/reload → health-gate → ledger |
| Control plane | `scripts/deploy/deploy-server.mjs` | HTTP :4041, poller git, webhook HMAC, single-flight |
| pm2 apps | `ecosystem.config.cjs` → `byebut-deploy`, `byebut-cloudflared` | autorestart + startup en login |
| Estado | `.local-runtime/{deployed-sha,deploy.lock,deploy-ledger.jsonl,deploy-status.json}` | gitignored |
| Logs | `logs/deploy-<ts>.log`, `logs/pm2-deploy.*.log` | por intento |
| Vars | `BYEBUT_DEPLOY_PORT/TOKEN/POLL_SECS`, `BYEBUT_GITHUB_WEBHOOK_SECRET` | declaradas en `envs/envs.json` |

## Qué deploya y cómo

`git diff --name-only <deployed-sha>..HEAD` clasifica:

| Paths | Acción |
|---|---|
| `rust-<dir>/` | `rebuild-sidecar.mjs <dirs>` — blue-green + health-gate + rollback de exe (ya existía) |
| `rust-shared-modules/` | rebuild de los 11 sidecars |
| `server/`, `packages/`, `package.json` | `pm2 reload byebut-api` (tsx, sin build) |
| `landing-next/` | `npm run build` + `pm2 reload byebut-landing` |
| `docs/`, `.agents/`, `*.md`, resto | docs-only, sin rebuild |

Reglas duras:
- `pull --ff-only` solamente; si falla (dirty tree/divergencia) → aborta, **nunca** fuerza.
- `deployed-sha` solo se actualiza si el health-gate pasa; si falla, el próximo ciclo reintenta.
- `deploy.lock` serializa: un deploy a la vez (45min stale timeout).
- Dirty tree: los JSONL de `.agents/training/` se autogeneran — si un pull remoto los toca, aborta (conocimiento no se descarta).
- **Dirty-tree guard (2026-12-24)**: el build compila el *working tree*, no el commit. Si `git status --porcelain` muestra cambios sin commitear en paths buildeables (`rust-*/`, `server/`, `packages/`, `landing-next/`, `package*.json`, incl. untracked), el deploy **aborta con `dirty-tree`** antes de buildear — el WIP de otra sesión/agente nunca rompe producción. El aborto es barato (no compila nada) y se reintenta solo cuando el WIP se commitea o stashea. `--dry-run` solo loguea el warning. Incidente que lo motivó: WIP de `sidecar_auth` (HMAC) sin commitear → `cargo build` falló → deploy abortado; blue-green mantuvo los binarios viejos sanos.

## Endpoints (loopback :4041)

```bash
TOKEN=$BYEBUT_DEPLOY_TOKEN   # está en .env

curl http://127.0.0.1:4041/healthz                       # sin auth
curl -H "Authorization: Bearer $TOKEN" http://127.0.0.1:4041/status
curl -H "Authorization: Bearer $TOKEN" "http://127.0.0.1:4041/ledger?n=20"
curl -X POST -H "Authorization: Bearer $TOKEN" http://127.0.0.1:4041/deploy
curl -X POST -H "Authorization: Bearer $TOKEN" http://127.0.0.1:4041/rollback
```

Webhook GitHub: Settings → Webhooks → `http://<este-pc>:4041` NO es alcanzable desde internet (loopback). Para usarlo haría falta exponer :4041 por el túnel o un relay — **v2**. Mientras tanto el poller cubre el caso. Si se expone, secreto = `BYEBUT_GITHUB_WEBHOOK_SECRET`, eventos: `push`.

## Rollback

`POST /rollback` hace `git revert --no-edit HEAD` (revierte el último commit — típicamente el último deploy) y corre el pipeline normal. Preserva historial; si hay conflicto aborta sin tocar nada. Para rollback de un servicio Rust puntual, `rebuild-sidecar.mjs` ya tiene rollback interno de exe en blue-green.

## Cloudflare Tunnel (Fase 2)

```bash
cloudflared tunnel login                          # UNA vez, browser → elige zona byebut.com
cloudflared tunnel create byebut-prod             # genera credentials JSON
# ~/.cloudflared/config.yml:
#   tunnel: byebut-prod
#   credentials-file: <path>.json
#   ingress: api.byebut.com → http://127.0.0.1:3102
#             ws.byebut.com  → http://127.0.0.1:8085
#             catch-all → http_status:404
cloudflared tunnel route dns byebut-prod api.byebut.com
cloudflared tunnel route dns byebut-prod ws.byebut.com
pm2 start ecosystem.config.cjs --only byebut-cloudflared
```

Verificación: `curl https://api.byebut.com/health` → 200.

## Vercel switch (Fase 3)

```bash
vercel env add NEXT_PUBLIC_API_URL production   # valor: https://api.byebut.com
vercel env add BACKEND_URL production           # idem (rewrites de next.config)
vercel deploy --prod                            # DESDE LA RAÍZ, nunca landing-next/
```

`ALLOWED_ORIGINS`/`CORS_ALLOWED_ORIGINS` del Express ya incluyen `https://byebut.com,https://www.byebut.com` (ecosystem.config.cjs → byebut-api).
El build de producción exige `BACKEND_URL` o `NEXT_PUBLIC_API_URL`; sin una URL HTTP(S) absoluta, falla explícitamente en vez de publicar rewrites apuntando a un destino obsoleto. En desarrollo, el default sigue siendo `http://localhost:3102`.

## Runbook

| Situación | Acción |
|---|---|
| Deploy abortó `dirty-tree` | Hay WIP sin commitear en dirs buildeables (típico: otra sesión de agente trabajando). El deploy reintenta solo; para destrabar: commitear/stashear el WIP, o `git status --porcelain` para ver los paths. |
| Deploy falló | `GET /status` → `logTail`; `logs/deploy-<ts>.log` completo. `deployed-sha` no se movió → reintenta solo. |
| PC se reinició | pm2-startup levanta todo; `byebut-deploy` retoma poller; `byebut-cloudflared` retoma túnel. Verificar `curl localhost:4041/healthz`. |
| Túnel caído | `pm2 logs byebut-cloudflared`; `cloudflared tunnel info byebut-prod`. |
| Rollback manual | `POST /rollback` o `git revert HEAD` + `/deploy`. |
| Apagar deploys | `pm2 stop byebut-deploy` o `BYEBUT_DEPLOY_POLL_SECS=0` + restart. |

## Riesgos conocidos

- **PC = SPOF**: luz/internet/Windows Update tumban producción. Mitigación parcial: pm2 autorestart + startup en login. Validar `powercfg` (never sleep) queda como pendiente operativo.
- **RAM ~90-99%**: `cargo build`/`next build` con el stack vivo puede OOM-ear. Deploys secuenciales; blue-green evita downtime aunque el build tarde.
- **Fetch lento bajo pm2**: credential manager tarda ~45s sin sesión interactiva; timeout puesto en 120s.
- **Seguridad**: :4041 solo loopback + Bearer; webhook HMAC; túnel no abre puertos entrantes. `/ide` y `/admin/internal/*` siguen detrás de `checkAdminAccess` — el backend ahora es público, revisar gates antes de exponer más superficie.
