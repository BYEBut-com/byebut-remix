# Port Architecture - ByeBut Remix

## Overview

Canonical port allocation for ByeBut Remix. **Unified scheme (2026-12-08):
web = :3100, API Express = :3102.** The old dev defaults :3000/:3002 are
deprecated — code, envs, pm2, CI and scripts all use :310x now.

## Development Environment

### Local Ports (canonical)

| Port      | Service                     | Package                  | Command                                  | Status     |
| --------- | --------------------------- | ------------------------ | ---------------------------------------- | ---------- |
| **3100**  | Frontend (Next.js)          | `landing-next/`          | `npm run dev` (script has `--port 3100`) | ✅ Primary |
| **3102**  | Backend (Express)           | `server/`                | `npm run dev:server` (`PORT \|\| 3102`)  | ✅ Primary |
| **8080**  | Rust Sidecar (monolito L1)  | `rust-sidecar/`          | via pm2 `byebut-sidecar-l1` / dev.mjs    | Optional   |
| 8083–8092 | Sidecars swarm (ver STATE)  | `rust-*/`                | pm2 / `dev.mjs up --profile sidecars`    | Optional   |
| 4040      | dev-core-gateway            | `rust-dev-core-gateway/` | pm2 / dev.mjs                            | Optional   |
| 54322     | PostgreSQL (Supabase local) | Supabase CLI             | `supabase start`                         | Optional   |
| 6379      | Redis                       | —                        | docker / local                           | Optional   |

> Full sidecar table: `docs/STATE.md` §"Sidecars y puertos".

### Running Locally

#### Option 1: Web stack only

```bash
npm run dev          # Next.js → http://localhost:3100
npm run dev:server   # Express → http://localhost:3102 (en otra terminal)
```

#### Option 2: Full supervised stack

```bash
node scripts/setup/dev.mjs up --profile all   # sidecars + web
# o pm2
pm2 start ecosystem.config.cjs && pm2 save
pm2 resurrect    # tras reboot
```

`npm run dev:all` / `local:start` delega en `start-local.*`, que asigna
puertos vía `scripts/setup/local-ports.mjs` (prefiere 3100/3102/8080,
busca el siguiente loopback libre solo si están ocupados).

#### Option 3: With local DB

```bash
supabase start   # Postgres :54322, API :54321
npm run dev:all
```

## Production Environment

| Service  | Host        | URL                                      | Status    |
| -------- | ----------- | ---------------------------------------- | --------- |
| Frontend | Vercel      | https://byebut.com                       | ✅ Active |
| Backend  | Railway     | https://api.byebut.com / railway.app URL | ✅ Active |
| Database | Supabase    | managed                                  | ✅ Active |
| Sidecars | Railway/pm2 | internal service mesh                    | ✅ Active |

Production uses HTTPS (443) everywhere; local ports don't apply.

## Environment Variables

### Frontend (`landing-next/.env.local`)

```bash
NEXT_PUBLIC_API_URL=http://localhost:3102
BACKEND_URL=http://localhost:3102            # used by next.config.mjs rewrites
NEXT_PUBLIC_BACKEND_WS_URL=ws://localhost:3102
```

### Backend (`.env`)

```bash
PORT=3102
FRONTEND_URL=http://localhost:3100
ALLOWED_ORIGINS=http://localhost:3100,http://localhost:3102
```

### Rust sidecars

```bash
EXPRESS_URL=http://127.0.0.1:3102     # DRP / agents que llaman a Express
NEXT_PUBLIC_* URLs → :3100/:3102 según corresponda
```

`ecosystem.config.cjs` inyecta estos valores explícitos en pm2 porque
dotenv no pisa vars ya presentes en el entorno del daemon.

## Port Conflicts & Resolution

```bash
npm run clean:ports    # diagnóstico loopback (no mata procesos)
netstat -ano | findstr :3100
netstat -ano | findstr :3102
taskkill /F /PID <PID>
```

## Known Issues

- `docker-compose.logging.yml` mapea Loki a `3100:3100` → colisiona con el
  frontend Next si el stack de logging corre junto al dev stack.
- `scripts/verify-*.ps1`, `scripts/testing/*`, `k6/*`, `sdk`, Playwright
  configs y workflows de CI ya apuntan a :3100/:3102.

## References

- Next.js port: https://nextjs.org/docs/app/api-reference/next-config-js#port
- Express listen: https://expressjs.com/en/api/app.html#app.listen
- Canonical state: `docs/STATE.md` §"Sidecars y puertos"

## Updated

December 2026 — unified :310x scheme (previously :3000/:3002 dev defaults).
