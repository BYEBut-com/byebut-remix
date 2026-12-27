# Cloudflare — infraestructura edge de ByeBut

Creado: 2026-12-27 · Última verificación: 2026-12-27

Cuenta Cloudflare: `3855e5c720be5faa832a4e663172a56e` · Zona `byebut.com`: `12f8677fcdcb23b39d9d40dd9f5b5d43` · Zero Trust team: `broken-grass-f7c0.cloudflareaccess.com`

## DNS

| Registro | Tipo | Target | Proxy |
|---|---|---|---|
| `byebut.com` | CNAME (flattened) | `8842cde089bc224a.vercel-dns-017.com` | ON |
| `www.byebut.com` | CNAME | `8842cde089bc224a.vercel-dns-017.com` | ON |
| `api.byebut.com`, `ws.byebut.com` | CNAME | `*.cfargotunnel.com` | ON (Tunnel) |
| `orbita.byebut.com` | CNAME | `4ace1b2373d2c6b2.vercel-dns-017.com` | OFF (Vercel) |
| Email | MX/TXT | Cloudflare Email Routing + SendGrid | — |

SSL/TLS: **Full (strict)** · Always Use HTTPS: on · Min TLS: 1.2 · DNSSEC: active · Bot Fight Mode + JS detection + AI bots: block.

## Cloudflare Access (Zero Trust)

Apps self-hosted que exigen login (One-time PIN por email) antes de llegar a Vercel:

- `byebut.com/ide*` + `www.byebut.com/ide*` → app "ByeBut IDE" (`14abb61e-0898-4915-8a3d-60606a6a3876`)
- `byebut.com/admin*` + `www.byebut.com/admin*` → app "ByeBut Admin" (`68bf0d00-3846-45ac-a0b7-7c1607783836`)

Policy "ByeBut admins" (allow): `admin@byebut.com`, `ops@byebut.com`. Sesión 24h.
Verificación: `curl -sI https://byebut.com/ide` → 302 + `Www-Authenticate: Cloudflare-Access`.

## Recursos creados (2026-12-27)

- **Worker `byebut-edge`**: responde metadata de edge en `https://byebut.com/cf-edge*` (colo, país, ASN, TLS, botScore). Fuente versionada: `scripts/cloudflare/byebut-edge-worker.js`. Deploy: multipart PUT a `/accounts/{acc}/workers/scripts/byebut-edge` + route en la zona.
- **D1 `byebut-telemetry`**: `f03bb831-a774-4a2b-93f2-e087b3ef0e94` — SQLite serverless para telemetría del swarm (5 GB / 5M reads-día gratis).
- **KV `BYEBUT_KV`**: `97b154deffd9449babfd6c45d7c94527` — cache/config/ratelimit edge (1 GB gratis).
- **Turnstile widget `byebut-forms`**: sitekey `0x4AAAAAAHDuKxjgwPcy_5tn`. Cableado en `/contact`, `/auth` (login) y `/signup` (register) — widget `components/security/TurnstileWidget.tsx`, token vía `cfTurnstileToken`, verificación centralizada en `src/lib/turnstile.ts` (`verifyTurnstileToken`, fail-open si no hay secret). Endpoints protegidos: `api/leads`, `api/auth/login`, `api/auth/register`.
- **R2**: bucket `byebut-com` (credenciales S3 en `.env`: `R2_*`). Egress gratis.

## Observabilidad

| Pieza | Qué hace | Estado |
|---|---|---|
| `npm run cf:metrics` | GraphQL analytics 1d → `.agents/data/cloudflare/metrics.jsonl` | ✅ funciona |
| `npm run cf:observe` | Daemon cada 15min: cf-metrics + selfcheck de `/cf-edge` → `metrics.jsonl` + `edge-selfcheck.jsonl` | ✅ listo para pm2/Task Scheduler |
| Worker `byebut-edge` | `https://byebut.com/cf-edge*` → metadata de edge por request (colo, país, ASN, TLS) | ✅ live |
| Worker `byebut-observability` | Cron `*/15 * * * *` → GraphQL → INSERT en D1 `edge_metrics`; manual: `/cf-observe/collect?key=$OBSERVE_KEY` | ⚠️ deployado pero el API token tiene **IP filtering** → el edge no puede llamar a la API de CF. Se auto-cura cuando el token se regenere sin IP filter o se cree uno nuevo con scope Analytics. Mientras tanto `cf:observe` (repo-side) hace la misma colecta. |
| D1 `edge_metrics` | Tabla: ts, window, requests, bytes, threats, cached, uniques, top_colos, top_countries | ✅ creada |

`OBSERVE_KEY` del worker: `5bbf7d5d85fbab0a7a66ace317ecdcbae53d3651385f319c` (guarda también en un gestor de secretos; el valor del worker es write-only).

## Pendiente / no logrado por permisos del token

- **Web Analytics (RUM)**: la API respondió "siteInfoForZoneExist" (ya existe un sitio) pero el GET de `rum/site_info` da 10405 — el token no tiene permiso de lectura de Web Analytics. Obtener el beacon token desde el dashboard si se quiere inyectar el snippet.
- **Token CF con IP filtering**: el `CLOUDFLARE_API_TOKEN` actual solo puede usarse desde ciertas IPs — bloquea al Worker. Si se quiere el pipeline 100% edge, regenerar el token sin Client IP Filtering (o con el rango del edge no es posible — mejor sin filtro y scope mínimo).
- **D1/KV sin consumidor todavía**: `edge_metrics` recibe datos solo cuando el worker cron funcione; `BYEBUT_KV` libre para cache/feature-flags.

## Env vars

`.env`: `CF_ACCOUNT_ID`, `CF_ZONE_ID`, `CF_ZONE_NAME`, `CF_ACCESS_TEAM_DOMAIN`, `CF_D1_*`, `CF_KV_*`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `R2_*`.
`.env.local`: `CLOUDFLARE_API_TOKEN` (scope: Zone.DNS/Access edit + Account D1/KV/Workers/Analytics).
`landing-next/.env.local`: `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`.

## Pendiente / no logrado por permisos del token

- **Web Analytics (RUM)**: la API respondió "siteInfoForZoneExist" (ya existe un sitio) pero el GET de `rum/site_info` da 10405 — el token no tiene permiso de lectura de Web Analytics. Obtener el beacon token desde el dashboard si se quiere inyectar el snippet.
- **Turnstile en otros formularios**: solo `/contact` está protegido. Extender a `/signup`, auth y Studio cuando se priorice.
- **D1/KV sin consumidor todavía**: recursos creados, falta decidir qué escribe/lee (candidato: telemetría del swarm, feature flags edge).
