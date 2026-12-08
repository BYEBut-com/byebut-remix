# Configuración de Puertos - Guía Robusta

## Esquema canónico (2026-12-08)

**Web + API unificados en :310x — los puertos :3000/:3002 quedaron deprecados.**

- **Frontend (Next.js `landing-next`)**: Puerto **3100** (fijo)
- **Backend (Express `server/`)**: Puerto **3102** (fijo)
- **Rust Sidecar (monolito)**: Puerto 8080
- Sidecars restantes: ver `docs/STATE.md` §"Sidecars y puertos"

`server/index.ts` defaultea `PORT || 3102`; `landing-next` dev script usa
`next dev --port 3100` (y `next start -p 3100`). pm2 (`ecosystem.config.cjs`),
`dev.mjs`, `start-local.*` y los workflows de CI usan los mismos puertos —
ya no existe doble esquema dev(:300x)/pm2(:310x).

## Comportamiento de Puertos

- **Next.js**: `--port 3100` explícito en `landing-next/package.json`; `next dev`/`next start` no cambian de puerto solos.
- **Express**: `PORT || 3102`; `EADDRINUSE` falla con mensaje claro.
- **local-ports.mjs**: `start-local` prefiere 3100/3102/8080 y busca el
  siguiente loopback libre solo si están ocupados.
- **NO cambio automático de puertos** en el camino canónico.

## Comandos Disponibles

```bash
# Diagnóstico de puertos loopback (no mata procesos)
npm run clean:ports

# Stack completo supervisado (sidecars + web)
node scripts/setup/dev.mjs up --profile all
# o pm2
pm2 start ecosystem.config.cjs && pm2 save

# Solo web (Next + Express)
npm run dev          # landing-next → :3100
npm run dev:server   # Express → :3102
```

## Variables de Entorno

- `.env` — `PORT=3102`, `FRONTEND_URL=http://localhost:3100`,
  `ALLOWED_ORIGINS=http://localhost:3100,http://localhost:3102`
- `landing-next/.env.local` — `NEXT_PUBLIC_API_URL=http://localhost:3102`,
  `BACKEND_URL=http://localhost:3102`
- `scripts/setup/local-env.mjs` — inyecta los mismos defaults en
  `npm run dev:all` / `local:start`

## Solución de Problemas

### Error: "Port 3100/3102 is already in use"

```bash
npm run clean:ports    # muestra qué está ocupando
# o pm2
pm2 list
```

### Ver puertos en uso (Windows)

```bash
netstat -ano | findstr :3100
netstat -ano | findstr :3102
```

### Matar proceso manualmente (Windows)

```bash
taskkill /F /PID <PID>
```

## Notas

- `docker-compose.logging.yml` mapea Loki a `3100:3100` — **colisión conocida**
  con el frontend Next si el stack de logging está levantado; mover Loki a
  otro puerto si se usa junto al dev stack.
- Los scripts de diagnóstico (`scripts/verify-*.ps1`, `scripts/testing/*`,
  `k6/*`, `sdk`) ya apuntan a :3100/:3102 por defecto.
