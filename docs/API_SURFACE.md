# API Surface — registro de superficie HTTP (generado)

> Generado automáticamente por `scripts/wiring-audit/generate-api-surface.mjs` a partir de `wiring-audit-2026-12-08.json` (2026-12-08).
> No editar a mano — regenerar tras cambios en server/routes o landing-next/src/app/api.
> Superficie = heurística del audit (middleware del mount + auth del router): admin / user / public. No reemplaza la auth real.

## Resumen

| Métrica                                       | Valor                                                |
| --------------------------------------------- | ---------------------------------------------------- |
| Rutas Express                                 | 3051                                                 |
| Rutas Next (app/api)                          | 79                                                   |
| Sin caller en código (health/infra/fallbacks) | 14                                                   |
| Por superficie                                | public: 1312 · admin: 1004 · user: 714 · unknown: 21 |

## Superficie Express por dominio

| Dominio                | Rutas | Superficie    | Métodos                               | Sin caller |
| ---------------------- | ----- | ------------- | ------------------------------------- | ---------- |
| `predictions`          | 212   | public/admin  | GET×90 POST×122                       | ·          |
| `dashboard`            | 114   | public/user   | GET×42 USE×20 POST×36 PUT×10 DELETE×6 | ·          |
| `autonomous-rust`      | 82    | admin         | GET×40 POST×42                        | ·          |
| `agent`                | 74    | admin/public  | GET×28 POST×46                        | ·          |
| `subagents`            | 74    | admin         | POST×42 GET×32                        | ·          |
| `carbon`               | 72    | user          | POST×30 GET×38 DELETE×4               | ·          |
| `payments`             | 64    | admin         | GET×28 POST×36                        | ·          |
| `simulator`            | 64    | public        | GET×24 POST×26 PUT×12 DELETE×2        | ·          |
| `public`               | 62    | public        | GET×38 POST×24                        | ·          |
| `auth`                 | 60    | public        | GET×10 POST×48 DELETE×2               | ·          |
| `generator`            | 60    | admin         | POST×18 GET×26 DELETE×10 PUT×6        | ·          |
| `biological`           | 60    | admin         | GET×32 POST×26 DELETE×2               | ·          |
| `admin`                | 54    | admin         | GET×34 POST×16 PUT×2 DELETE×2         | ·          |
| `media`                | 52    | user          | POST×26 GET×20 PATCH×2 DELETE×4       | ·          |
| `organizations`        | 50    | admin         | GET×20 POST×12 PUT×6 DELETE×8 PATCH×4 | ·          |
| `landing`              | 44    | admin/public  | POST×20 GET×22 USE×2                  | ·          |
| `esg-onchain`          | 42    | user          | POST×16 GET×24 ALL×2                  | 4          |
| `identity`             | 40    | public        | POST×26 GET×14                        | ·          |
| `reports`              | 38    | admin         | GET×22 POST×12 PUT×2 DELETE×2         | ·          |
| `smart-tv`             | 28    | public        | POST×16 GET×12                        | ·          |
| `tv-fleet`             | 28    | public        | POST×16 GET×12                        | ·          |
| `swarm`                | 28    | public        | GET×10 POST×16 PUT×2                  | ·          |
| `autonomous`           | 28    | admin         | POST×22 GET×6                         | ·          |
| `video`                | 28    | public        | GET×16 POST×6 DELETE×4 PUT×2          | ·          |
| `schools`              | 28    | public        | POST×10 GET×16 DELETE×2               | ·          |
| `energy`               | 26    | user          | POST×16 GET×6 PUT×2 DELETE×2          | ·          |
| `blockchain`           | 26    | user          | GET×18 POST×8                         | ·          |
| `devices`              | 24    | public        | POST×14 GET×8 PATCH×2                 | ·          |
| `bybotbot`             | 24    | user          | POST×12 GET×12                        | ·          |
| `esg`                  | 22    | user          | POST×8 GET×14                         | ·          |
| `assets`               | 22    | user          | GET×12 POST×8 PUT×2                   | ·          |
| `downloads`            | 22    | public        | GET×22                                | ·          |
| `ground-truth`         | 22    | public        | GET×16 POST×6                         | ·          |
| `tasacion`             | 20    | user          | GET×12 POST×8                         | ·          |
| `geo-routing`          | 20    | admin         | GET×10 POST×10                        | ·          |
| `content`              | 20    | admin         | GET×12 POST×4 PUT×2 DELETE×2          | ·          |
| `marketing`            | 20    | public        | POST×10 GET×10                        | ·          |
| `community`            | 20    | admin         | GET×8 POST×10 DELETE×2                | ·          |
| `subscriptions`        | 18    | user          | GET×4 POST×14                         | ·          |
| `autorouter`           | 18    | public        | POST×10 GET×8                         | ·          |
| `ecosystem`            | 18    | admin         | POST×10 GET×8                         | ·          |
| `marketplace`          | 18    | user          | GET×4 POST×12 PUT×2                   | ·          |
| `studio`               | 18    | admin         | GET×6 POST×12                         | ·          |
| `quantum`              | 18    | public        | POST×14 GET×4                         | ·          |
| `system`               | 18    | admin         | GET×16 POST×2                         | ·          |
| `child-devices`        | 18    | public        | POST×12 GET×5 DELETE×1                | ·          |
| `me`                   | 16    | public        | GET×6 POST×8 PUT×2                    | ·          |
| `minor-protection`     | 16    | admin         | POST×10 GET×6                         | ·          |
| `curfew`               | 16    | public        | GET×6 POST×4 PUT×2 DELETE×4           | ·          |
| `monitoring`           | 16    | admin         | GET×14 POST×2                         | ·          |
| `ads`                  | 16    | admin         | POST×8 GET×8                          | ·          |
| `vc`                   | 16    | public        | POST×8 GET×8                          | ·          |
| `nft`                  | 16    | public        | GET×6 POST×10                         | ·          |
| `video-studio`         | 16    | public        | POST×4 GET×8 PUT×2 DELETE×2           | ·          |
| `compass`              | 16    | admin         | GET×10 POST×6                         | ·          |
| `layer2`               | 16    | user          | POST×10 GET×6                         | ·          |
| `enterprise-sso`       | 14    | public        | GET×8 POST×4 DELETE×2                 | ·          |
| `age-verification`     | 14    | public        | POST×8 GET×6                          | ·          |
| `consulting`           | 14    | user          | POST×12 GET×2                         | ·          |
| `compliance`           | 14    | admin         | GET×8 POST×6                          | ·          |
| `ai`                   | 14    | admin         | POST×6 GET×8                          | ·          |
| `training`             | 14    | user          | POST×12 GET×2                         | ·          |
| `carbon-marketplace`   | 14    | user          | POST×4 GET×10                         | ·          |
| `automation`           | 14    | public        | GET×12 POST×2                         | ·          |
| `knowledge`            | 14    | public        | POST×10 GET×4                         | ·          |
| `ai-ml`                | 14    | public        | GET×10 PUT×2 POST×2                   | ·          |
| `validation`           | 14    | user          | POST×10 GET×4                         | ·          |
| `audit`                | 14    | public        | POST×6 GET×8                          | ·          |
| `metrics`              | 13    | admin/unknown | GET×9 POST×2 DELETE×2                 | 1          |
| `kyc`                  | 12    | admin         | POST×10 GET×2                         | ·          |
| `consent`              | 12    | public        | POST×10 GET×2                         | ·          |
| `external`             | 12    | user          | GET×12                                | ·          |
| `device-rules`         | 12    | public        | GET×2 POST×6 PUT×2 DELETE×2           | ·          |
| `schedules`            | 12    | public        | GET×2 POST×6 PUT×2 DELETE×2           | ·          |
| `data-analytics`       | 12    | user          | POST×8 GET×4                          | ·          |
| `analytics`            | 12    | admin         | GET×8 POST×4                          | ·          |
| `tasacion-keys`        | 12    | user          | POST×6 GET×4 DELETE×2                 | ·          |
| `sustainability`       | 12    | admin         | POST×10 GET×2                         | ·          |
| `data`                 | 12    | public        | POST×6 GET×6                          | ·          |
| `square`               | 12    | admin         | GET×8 POST×4                          | ·          |
| `learning`             | 12    | public        | POST×8 GET×4                          | ·          |
| `sso`                  | 10    | public        | GET×6 POST×4                          | ·          |
| `upsell`               | 10    | public        | GET×8 POST×2                          | ·          |
| `performance-billing`  | 10    | user          | POST×8 GET×2                          | ·          |
| `esg-certifications`   | 10    | user          | POST×6 GET×4                          | ·          |
| `dashboard-analytics`  | 10    | admin         | GET×10                                | ·          |
| `notifications`        | 10    | public        | POST×8 GET×2                          | ·          |
| `gamification`         | 10    | public        | POST×2 GET×8                          | ·          |
| `challenges`           | 10    | user          | GET×4 POST×6                          | ·          |
| `factcheck-keys`       | 10    | user          | POST×2 GET×6 DELETE×2                 | ·          |
| `speculative`          | 10    | admin         | POST×2 GET×8                          | ·          |
| `white-label`          | 10    | public        | GET×4 POST×2 PUT×2 DELETE×2           | ·          |
| `child-profiles`       | 10    | public        | GET×4 POST×2 PUT×2 DELETE×2           | ·          |
| `real-estate`          | 10    | user          | GET×4 POST×2 PUT×2 DELETE×2           | ·          |
| `fintech`              | 10    | user          | GET×4 POST×2 PUT×2 DELETE×2           | ·          |
| `logistics`            | 10    | user          | GET×4 POST×2 PUT×2 DELETE×2           | ·          |
| `sales`                | 10    | user          | GET×4 POST×2 PUT×2 DELETE×2           | ·          |
| `service`              | 10    | user          | GET×4 POST×2 PUT×2 DELETE×2           | ·          |
| `agro`                 | 10    | user          | GET×4 POST×2 PUT×2 DELETE×2           | ·          |
| `manufacturing`        | 10    | user          | GET×4 POST×2 PUT×2 DELETE×2           | ·          |
| `legal`                | 10    | user          | GET×4 POST×2 PUT×2 DELETE×2           | ·          |
| `hospitality`          | 10    | user          | GET×4 POST×2 PUT×2 DELETE×2           | ·          |
| `nonprofit`            | 10    | user          | GET×4 POST×2 PUT×2 DELETE×2           | ·          |
| `sports`               | 10    | user          | GET×4 POST×2 PUT×2 DELETE×2           | ·          |
| `revenue`              | 10    | user          | GET×4 POST×2 PUT×2 DELETE×2           | ·          |
| `metaverse`            | 10    | public        | GET×4 POST×6                          | ·          |
| `webhooks`             | 10    | public        | POST×8 GET×2                          | ·          |
| `avatar`               | 10    | admin         | GET×6 POST×4                          | ·          |
| `health`               | 10    | unknown       | GET×10                                | 4          |
| `oauth`                | 8     | admin         | POST×4 GET×4                          | ·          |
| `agent-marketplace`    | 8     | admin         | GET×4 POST×4                          | ·          |
| `special-modes`        | 8     | public        | GET×2 POST×2 PUT×4                    | ·          |
| `device-agent`         | 8     | public        | GET×6 POST×2                          | ·          |
| `relay`                | 8     | public        | POST×4 GET×4                          | ·          |
| `dlocal`               | 8     | public        | GET×4 POST×4                          | ·          |
| `enterprise-metrics`   | 8     | public        | GET×8                                 | ·          |
| `ab-testing`           | 8     | public        | GET×6 POST×2                          | ·          |
| `mediaforge`           | 8     | public        | GET×6 POST×2                          | ·          |
| `zkp`                  | 8     | public        | POST×4 GET×4                          | ·          |
| `carbon-credits`       | 8     | public        | GET×6 POST×2                          | ·          |
| `mobile-bridge`        | 8     | public        | POST×4 GET×4                          | ·          |
| `screen-time`          | 8     | public        | POST×2 GET×6                          | ·          |
| `dpa`                  | 8     | admin         | GET×6 PUT×2                           | ·          |
| `family-calendar`      | 8     | public        | GET×2 POST×2 PUT×2 DELETE×2           | ·          |
| `storage`              | 8     | public        | GET×4 PUT×2 POST×2                    | ·          |
| `blockchain-l1`        | 8     | user          | GET×6 ALL×2                           | ·          |
| `voice`                | 8     | admin         | GET×4 POST×4                          | ·          |
| `bicc`                 | 8     | admin         | GET×4 POST×4                          | ·          |
| `tokens`               | 8     | admin         | GET×4 POST×4                          | ·          |
| `code-clone-army`      | 8     | public        | POST×8                                | ·          |
| `user`                 | 6     | public        | PUT×2 GET×4                           | ·          |
| `permission-requests`  | 6     | public        | GET×2 POST×2 PUT×2                    | ·          |
| `pricing`              | 6     | user          | GET×4 POST×2                          | ·          |
| `device-updates`       | 6     | public        | GET×4 POST×2                          | ·          |
| `performance`          | 6     | admin         | POST×2 GET×4                          | ·          |
| `ui-optimization`      | 6     | admin         | GET×2 POST×4                          | ·          |
| `quality-metrics`      | 6     | public        | GET×6                                 | ·          |
| `leads`                | 6     | admin         | POST×2 GET×2 PATCH×2                  | ·          |
| `context`              | 6     | user          | USE×2 GET×2 POST×2                    | ·          |
| `enterprise`           | 6     | admin         | POST×2 GET×4                          | ·          |
| `sponsored-challenges` | 6     | public        | GET×2 POST×4                          | ·          |
| `factcheck`            | 6     | user          | POST×4 GET×2                          | ·          |
| `bots`                 | 6     | public        | POST×4 GET×2                          | ·          |
| `settings`             | 6     | public        | GET×2 PUT×4                           | ·          |
| `verification`         | 6     | public        | POST×4 GET×2                          | ·          |
| `family-agreements`    | 6     | public        | GET×2 POST×2 PUT×2                    | ·          |
| `wiring-audit`         | 6     | admin         | GET×6                                 | ·          |
| `speech`               | 6     | public        | POST×4 GET×2                          | ·          |
| `avatars`              | 6     | user          | POST×2 GET×4                          | ·          |
| `predictions-saas`     | 6     | public        | GET×4 POST×2                          | ·          |
| `eco-points`           | 6     | user          | GET×4 POST×2                          | ·          |
| `referrals`            | 4     | public        | GET×2 POST×2                          | ·          |
| `drp`                  | 4     | user          | GET×2 POST×2                          | ·          |
| `analysis`             | 4     | admin         | GET×4                                 | ·          |
| `co2`                  | 4     | public        | POST×4                                | ·          |
| `leaderboard`          | 4     | public        | GET×4                                 | ·          |
| `surgeon`              | 4     | user          | POST×2 GET×2                          | ·          |
| `retail`               | 4     | public        | GET×4                                 | ·          |
| `government`           | 4     | public        | GET×4                                 | ·          |
| `healthcare`           | 4     | public        | GET×4                                 | ·          |
| `game-dev`             | 4     | public        | GET×2 ALL×2                           | ·          |
| `analyze`              | 4     | admin         | POST×4                                | ·          |
| `gif`                  | 4     | public        | POST×4                                | ·          |
| `data-consent`         | 4     | user          | POST×2 DELETE×2                       | ·          |
| `provenance`           | 2     | admin         | GET×2                                 | ·          |
| `market-data`          | 2     | public        | ALL×2                                 | ·          |
| `verticals`            | 2     | public        | GET×2                                 | ·          |
| `office`               | 2     | public        | GET×2                                 | ·          |
| `insurance`            | 2     | user          | POST×2                                | ·          |
| `content-generation`   | 2     | user          | POST×2                                | ·          |
| `broadcast`            | 1     | public        | POST×1                                | 1          |
| `casino`               | 1     | public        | GET×1                                 | ·          |
| `salud`                | 1     | unknown       | GET×1                                 | 1          |
| `ready`                | 1     | unknown       | GET×1                                 | 1          |
| `ping`                 | 1     | unknown       | GET×1                                 | ·          |
| `r2`                   | 1     | unknown       | GET×1                                 | ·          |
| `bridge`               | 1     | unknown       | GET×1                                 | ·          |
| `raíz`                 | 1     | unknown       | GET×1                                 | ·          |
| `version`              | 1     | unknown       | GET×1                                 | 1          |
| `openapi.json`         | 1     | unknown       | GET×1                                 | 1          |

## Superficie Next.js (app/api/route.ts)

| Dominio         | Route handlers |
| --------------- | -------------- |
| `smart-tv`      | 11             |
| `auth`          | 9              |
| `ide`           | 8              |
| `payments`      | 8              |
| `nft`           | 6              |
| `solana`        | 6              |
| `energy`        | 3              |
| `settings`      | 3              |
| `blog`          | 2              |
| `checkout`      | 2              |
| `child-devices` | 2              |
| `download`      | 2              |
| `md`            | 2              |
| `orbita`        | 2              |
| `admin`         | 1              |
| `devices`       | 1              |
| `dlocal`        | 1              |
| `leads`         | 1              |
| `mercado-pago`  | 1              |
| `metrics`       | 1              |
| `referrals`     | 1              |
| `screen-time`   | 1              |
| `biological`    | 1              |
| `esg`           | 1              |
| `generator`     | 1              |
| `media`         | 1              |
| `studio`        | 1              |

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
- `GET /api/version` (server/index.ts) — infra/health
- `GET /api/openapi.json` (server/index.ts) — infra/health
- `GET /health/timeline` (server/index.ts) — infra/health
- `GET /health/liveness` (server/index.ts) — infra/health
- `GET /health/readiness` (server/index.ts) — infra/health
- `GET /metrics` (server/index.ts) — infra/health
