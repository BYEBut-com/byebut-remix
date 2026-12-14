# API Surface — registro de superficie HTTP (generado)

> Generado automáticamente por `scripts/wiring-audit/generate-api-surface.mjs` a partir de `wiring-audit-2026-12-13.json` (2026-12-13).
> No editar a mano — regenerar tras cambios en server/routes o landing-next/src/app/api.
> Superficie = heurística del audit (middleware del mount + auth del router): admin / user / public. No reemplaza la auth real.
> Este resumen agrupa rutas por dominio; no es un inventario ruta-a-ruta ni un contrato OpenAPI.

## Resumen

| Métrica | Valor |
|---|---|
| Rutas Express | 3802 |
| Rutas Next (app/api) | 80 |
| Sin caller en código (health/infra/fallbacks) | 12 |
| Por superficie | public: 1358 · admin: 1589 · user: 834 · unknown: 21 |

## Superficie Express por dominio

| Dominio | Rutas | Superficie | Métodos | Sin caller |
|---|---|---|---|---|
| `predictions` | 218 | public/admin | GET×94 POST×124 | · |
| `dashboard` | 134 | public/user/admin | GET×54 USE×20 POST×44 PUT×10 DELETE×6 | · |
| `simulator` | 112 | public/admin | GET×56 POST×42 PUT×12 DELETE×2 | · |
| `carbon` | 88 | public/user/admin | GET×48 POST×36 DELETE×4 | · |
| `agent` | 82 | admin/public | GET×32 POST×50 | · |
| `subagents` | 82 | admin | POST×46 GET×36 | · |
| `autonomous-rust` | 82 | admin | GET×40 POST×42 | · |
| `agro` | 80 | user/public | GET×48 POST×22 PUT×4 DELETE×4 PATCH×2 | · |
| `biological` | 66 | admin | GET×36 POST×28 DELETE×2 | · |
| `payments` | 64 | admin | GET×28 POST×36 | · |
| `admin` | 62 | admin | GET×40 POST×18 PUT×2 DELETE×2 | · |
| `public` | 62 | public | GET×38 POST×24 | · |
| `auth` | 60 | public | GET×10 POST×48 DELETE×2 | · |
| `generator` | 60 | admin | POST×18 GET×26 DELETE×10 PUT×6 | · |
| `media` | 52 | user | POST×26 GET×20 PATCH×2 DELETE×4 | · |
| `organizations` | 50 | admin | GET×20 POST×12 PUT×6 DELETE×8 PATCH×4 | · |
| `esg-onchain` | 48 | user/admin | POST×18 GET×28 ALL×2 | 4 |
| `reports` | 44 | admin | GET×26 POST×14 PUT×2 DELETE×2 | · |
| `landing` | 44 | admin/public | POST×20 GET×22 USE×2 | · |
| `identity` | 40 | public | POST×26 GET×14 | · |
| `swarm` | 34 | public/admin | GET×14 POST×18 PUT×2 | · |
| `devices` | 30 | public/admin | POST×16 GET×12 PATCH×2 | · |
| `schools` | 30 | public | POST×12 GET×16 DELETE×2 | · |
| `smart-tv` | 28 | public | POST×16 GET×12 | · |
| `tv-fleet` | 28 | public | POST×16 GET×12 | · |
| `autonomous` | 28 | admin | POST×22 GET×6 | · |
| `assets` | 28 | user/admin | GET×16 POST×10 PUT×2 | · |
| `video` | 28 | public | GET×16 POST×6 DELETE×4 PUT×2 | · |
| `ground-truth` | 28 | public/admin | GET×20 POST×8 | · |
| `energy` | 26 | user | POST×16 GET×6 PUT×2 DELETE×2 | · |
| `geo-routing` | 26 | admin | GET×14 POST×12 | · |
| `community` | 26 | admin | GET×12 POST×12 DELETE×2 | · |
| `blockchain` | 26 | user | GET×18 POST×8 | · |
| `subscriptions` | 24 | user/admin | GET×8 POST×16 | · |
| `tasacion` | 24 | user | GET×14 POST×10 | · |
| `tasacion-keys` | 24 | user/admin | POST×12 GET×10 DELETE×2 | · |
| `autorouter` | 24 | public/admin | POST×12 GET×12 | · |
| `ecosystem` | 24 | admin | POST×12 GET×12 | · |
| `marketplace` | 24 | user/admin | GET×8 POST×14 PUT×2 | · |
| `bybotbot` | 24 | user | POST×12 GET×12 | · |
| `quantum` | 24 | public/admin | POST×16 GET×8 | · |
| `layer2` | 24 | user/admin | POST×12 GET×12 | · |
| `me` | 22 | public/admin | GET×10 POST×10 PUT×2 | · |
| `curfew` | 22 | public/admin | GET×10 POST×6 PUT×2 DELETE×4 | · |
| `monitoring` | 22 | admin | GET×18 POST×4 | · |
| `esg` | 22 | user | POST×8 GET×14 | · |
| `ads` | 22 | admin | POST×10 GET×12 | · |
| `nft` | 22 | public/admin | GET×10 POST×12 | · |
| `downloads` | 22 | public | GET×22 | · |
| `custody` | 22 | user | POST×8 GET×14 | · |
| `track` | 22 | user | POST×8 GET×14 | · |
| `child-devices` | 21 | public/admin | POST×13 GET×7 DELETE×1 | · |
| `enterprise-sso` | 20 | public/admin | GET×12 POST×6 DELETE×2 | · |
| `consulting` | 20 | user/admin | POST×14 GET×6 | · |
| `compliance` | 20 | admin | GET×12 POST×8 | · |
| `automation` | 20 | public/admin | GET×16 POST×4 | · |
| `knowledge` | 20 | public/admin | POST×12 GET×8 | · |
| `ai-ml` | 20 | public/admin | GET×14 PUT×2 POST×4 | · |
| `content` | 20 | admin | GET×12 POST×4 PUT×2 DELETE×2 | · |
| `marketing` | 20 | public | POST×10 GET×10 | · |
| `audit` | 20 | public/admin | POST×8 GET×12 | · |
| `tokens` | 20 | admin | GET×12 POST×8 | · |
| `consent` | 18 | public/admin | POST×12 GET×6 | · |
| `device-rules` | 18 | public/admin | GET×6 POST×8 PUT×2 DELETE×2 | · |
| `schedules` | 18 | public/admin | GET×6 POST×8 PUT×2 DELETE×2 | · |
| `data-analytics` | 18 | user/admin | POST×10 GET×8 | · |
| `studio` | 18 | admin | GET×6 POST×12 | · |
| `data` | 18 | public/admin | POST×8 GET×10 | · |
| `system` | 18 | admin | GET×16 POST×2 | · |
| `learning` | 18 | public/admin | POST×10 GET×8 | · |
| `minor-protection` | 16 | admin | POST×10 GET×6 | · |
| `performance-billing` | 16 | user/admin | POST×10 GET×6 | · |
| `esg-certifications` | 16 | user/admin | POST×8 GET×8 | · |
| `dashboard-analytics` | 16 | admin | GET×14 POST×2 | · |
| `notifications` | 16 | public/admin | POST×10 GET×6 | · |
| `vc` | 16 | public | POST×8 GET×8 | · |
| `challenges` | 16 | user/admin | GET×8 POST×8 | · |
| `factcheck-keys` | 16 | user/admin | POST×4 GET×10 DELETE×2 | · |
| `video-studio` | 16 | public | POST×4 GET×8 PUT×2 DELETE×2 | · |
| `white-label` | 16 | public/admin | GET×8 POST×4 PUT×2 DELETE×2 | · |
| `child-profiles` | 16 | public/admin | GET×8 POST×4 PUT×2 DELETE×2 | · |
| `family-chat` | 16 | public/admin | GET×8 POST×8 | · |
| `verticals` | 16 | public/admin | GET×12 POST×4 | · |
| `metaverse` | 16 | public/admin | GET×8 POST×8 | · |
| `webhooks` | 16 | public/admin | POST×10 GET×6 | · |
| `compass` | 16 | admin | GET×10 POST×6 | · |
| `glyphs` | 16 | admin | POST×8 GET×8 | · |
| `oauth` | 14 | admin | POST×6 GET×8 | · |
| `age-verification` | 14 | public | POST×8 GET×6 | · |
| `special-modes` | 14 | public/admin | GET×6 POST×4 PUT×4 | · |
| `relay` | 14 | public/admin | POST×6 GET×8 | · |
| `ai` | 14 | admin | POST×6 GET×8 | · |
| `training` | 14 | user | POST×12 GET×2 | · |
| `carbon-marketplace` | 14 | user | POST×4 GET×10 | · |
| `mobile-bridge` | 14 | public/admin | POST×6 GET×8 | · |
| `validation` | 14 | user | POST×10 GET×4 | · |
| `dpa` | 14 | admin | GET×10 PUT×2 POST×2 | · |
| `family-calendar` | 14 | public/admin | GET×6 POST×4 PUT×2 DELETE×2 | · |
| `storage` | 14 | public/admin | GET×8 PUT×2 POST×4 | · |
| `metrics` | 13 | admin/unknown | GET×9 POST×2 DELETE×2 | 1 |
| `kyc` | 12 | admin | POST×10 GET×2 | · |
| `permission-requests` | 12 | public/admin | GET×6 POST×4 PUT×2 | · |
| `external` | 12 | user | GET×12 | · |
| `analytics` | 12 | admin | GET×8 POST×4 | · |
| `ui-optimization` | 12 | admin | GET×6 POST×6 | · |
| `quality-metrics` | 12 | public/admin | GET×10 POST×2 | · |
| `context` | 12 | user/admin | USE×2 GET×6 POST×4 | · |
| `sustainability` | 12 | admin | POST×10 GET×2 | · |
| `sponsored-challenges` | 12 | public/admin | GET×6 POST×6 | · |
| `factcheck` | 12 | user/admin | POST×6 GET×6 | · |
| `family-agreements` | 12 | public/admin | GET×6 POST×4 PUT×2 | · |
| `square` | 12 | admin | GET×8 POST×4 | · |
| `avatars` | 12 | user/admin | POST×4 GET×8 | · |
| `sso` | 10 | public | GET×6 POST×4 | · |
| `drp` | 10 | user/admin | GET×6 POST×4 | · |
| `upsell` | 10 | public | GET×8 POST×2 | · |
| `mediaforge` | 10 | public | GET×8 POST×2 | · |
| `gamification` | 10 | public | POST×2 GET×8 | · |
| `speculative` | 10 | admin | POST×2 GET×8 | · |
| `office` | 10 | public/admin | GET×8 POST×2 | · |
| `retail` | 10 | public/admin | GET×8 POST×2 | · |
| `government` | 10 | public/admin | GET×8 POST×2 | · |
| `healthcare` | 10 | public/admin | GET×8 POST×2 | · |
| `real-estate` | 10 | user | GET×4 POST×2 PUT×2 DELETE×2 | · |
| `fintech` | 10 | user | GET×4 POST×2 PUT×2 DELETE×2 | · |
| `logistics` | 10 | user | GET×4 POST×2 PUT×2 DELETE×2 | · |
| `sales` | 10 | user | GET×4 POST×2 PUT×2 DELETE×2 | · |
| `service` | 10 | user | GET×4 POST×2 PUT×2 DELETE×2 | · |
| `manufacturing` | 10 | user | GET×4 POST×2 PUT×2 DELETE×2 | · |
| `legal` | 10 | user | GET×4 POST×2 PUT×2 DELETE×2 | · |
| `hospitality` | 10 | user | GET×4 POST×2 PUT×2 DELETE×2 | · |
| `nonprofit` | 10 | user | GET×4 POST×2 PUT×2 DELETE×2 | · |
| `sports` | 10 | user | GET×4 POST×2 PUT×2 DELETE×2 | · |
| `revenue` | 10 | user | GET×4 POST×2 PUT×2 DELETE×2 | · |
| `analyze` | 10 | admin | POST×6 GET×4 | · |
| `avatar` | 10 | admin | GET×6 POST×4 | · |
| `data-consent` | 10 | user/admin | POST×4 DELETE×2 GET×4 | · |
| `health` | 10 | unknown | GET×10 | 4 |
| `agent-marketplace` | 8 | admin | GET×4 POST×4 | · |
| `device-agent` | 8 | public | GET×6 POST×2 | · |
| `dlocal` | 8 | public | GET×4 POST×4 | · |
| `enterprise-metrics` | 8 | public | GET×8 | · |
| `ab-testing` | 8 | public | GET×6 POST×2 | · |
| `market-data` | 8 | public/admin | ALL×2 GET×4 POST×2 | · |
| `zkp` | 8 | user | POST×4 GET×4 | · |
| `carbon-credits` | 8 | public | GET×6 POST×2 | · |
| `screen-time` | 8 | public | POST×2 GET×6 | · |
| `metrology` | 8 | user/admin | ALL×2 GET×4 POST×2 | · |
| `blockchain-l1` | 8 | user | GET×6 ALL×2 | · |
| `voice` | 8 | admin | GET×4 POST×4 | · |
| `bicc` | 8 | admin | GET×4 POST×4 | · |
| `insurance` | 8 | user/admin | POST×4 GET×4 | · |
| `code-clone-army` | 8 | public | POST×8 | · |
| `market-reports` | 8 | admin | POST×2 GET×6 | · |
| `user` | 6 | public | PUT×2 GET×4 | · |
| `pricing` | 6 | user | GET×4 POST×2 | · |
| `device-updates` | 6 | public | GET×4 POST×2 | · |
| `performance` | 6 | admin | POST×2 GET×4 | · |
| `leads` | 6 | admin | POST×2 GET×2 PATCH×2 | · |
| `social-guard` | 6 | user | POST×4 GET×2 | · |
| `enterprise` | 6 | admin | POST×2 GET×4 | · |
| `bots` | 6 | public | POST×4 GET×2 | · |
| `settings` | 6 | public | GET×2 PUT×4 | · |
| `verification` | 6 | public | POST×4 GET×2 | · |
| `wiring-audit` | 6 | admin | GET×6 | · |
| `speech` | 6 | public | POST×4 GET×2 | · |
| `predictions-saas` | 6 | public | GET×4 POST×2 | · |
| `eco-points` | 6 | user | GET×4 POST×2 | · |
| `viability` | 6 | admin | GET×4 POST×2 | · |
| `referrals` | 4 | public | GET×2 POST×2 | · |
| `analysis` | 4 | admin | GET×4 | · |
| `co2` | 4 | public | POST×4 | · |
| `i18n` | 4 | public | POST×2 GET×2 | · |
| `leaderboard` | 4 | public | GET×4 | · |
| `surgeon` | 4 | user | POST×2 GET×2 | · |
| `casino-limits` | 4 | user | GET×2 PUT×2 | · |
| `game-dev` | 4 | public | GET×2 ALL×2 | · |
| `gif` | 4 | public | POST×4 | · |
| `provenance` | 2 | admin | GET×2 | · |
| `content-generation` | 2 | user | POST×2 | · |
| `broadcast` | 1 | public | POST×1 | 1 |
| `casino` | 1 | public | GET×1 | · |
| `salud` | 1 | unknown | GET×1 | 1 |
| `ready` | 1 | unknown | GET×1 | 1 |
| `ping` | 1 | unknown | GET×1 | · |
| `r2` | 1 | unknown | GET×1 | · |
| `bridge` | 1 | unknown | GET×1 | · |
| `raíz` | 1 | unknown | GET×1 | · |
| `version` | 1 | unknown | GET×1 | · |
| `openapi.json` | 1 | unknown | GET×1 | · |

## Superficie Next.js (app/api/route.ts)

| Dominio | Route handlers |
|---|---|
| `smart-tv` | 11 |
| `auth` | 9 |
| `ide` | 8 |
| `payments` | 8 |
| `nft` | 6 |
| `solana` | 6 |
| `energy` | 3 |
| `settings` | 3 |
| `blog` | 2 |
| `checkout` | 2 |
| `child-devices` | 2 |
| `download` | 2 |
| `md` | 2 |
| `orbita` | 2 |
| `admin` | 1 |
| `devices` | 1 |
| `dlocal` | 1 |
| `leads` | 1 |
| `mercado-pago` | 1 |
| `metrics` | 1 |
| `referrals` | 1 |
| `screen-time` | 1 |
| `swarm-trainer` | 1 |
| `biological` | 1 |
| `esg` | 1 |
| `generator` | 1 |
| `media` | 1 |
| `studio` | 1 |

## Rutas sin caller en código (legítimas de infraestructura)

Health checks, métricas Prometheus, docs OpenAPI, broadcast interno y fallbacks wildcard — verificado que ninguna es producto muerto:

- `GET /api/v1/esg-onchain/anchor/*` (server/routes/blockchain_l1.ts) — fallback wildcard
- `ALL /api/v1/esg-onchain/*` (server/routes/blockchain_l1.ts) — fallback wildcard
- `GET /api/esg-onchain/anchor/*` (server/routes/blockchain_l1.ts) — fallback wildcard
- `ALL /api/esg-onchain/*` (server/routes/blockchain_l1.ts) — fallback wildcard
- `POST /broadcast` (server/routes/broadcast.ts) — infra/health
- `GET /health` (server/index.ts) — infra/health
- `GET /salud` (server/index.ts) — infra/health
- `GET /ready` (server/index.ts) — infra/health
- `GET /health/timeline` (server/index.ts) — infra/health
- `GET /health/liveness` (server/index.ts) — infra/health
- `GET /health/readiness` (server/index.ts) — infra/health
- `GET /metrics` (server/index.ts) — infra/health
