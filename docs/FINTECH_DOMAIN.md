# Dominio Fintech (`/dashboard/fintech`) — Referencia Canónica

> Última revisión: 2026-12-08. Fuente de verdad: código en disco.

## Mapa Endpoint → Servicio → UI

| Superficie UI (`FintechHubDashboard.tsx`) | Endpoint Express                                                                   | Servicio / Sidecar                                          | Estado / Honestidad                 |
| ----------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------- |
| Selector de organización                  | `GET /api/v1/organizations`                                                        | `server/routes/organizations.ts`                            | Org-scoped real                     |
| Resumen KPIs + Operaciones CRUD + CSV     | `GET /api/v1/fintech/dashboard`, `GET/POST/PUT/DELETE /api/v1/fintech/items`       | `server/routes/fintech.ts` (`fintech_items`)                | Persistencia real en Supabase       |
| Balance $BYE, Salud Cripto y dLocal       | `GET /api/v1/tokens/balance`, `/predictions/crypto/health-score`, `/dlocal/config` | `tokens.ts`, `predictions-rust.ts`, `dlocal.ts`             | Fail-soft si no hay wallet o config |
| Proyección Finance                        | `POST /api/v1/tasacion/session/predict`, `GET /api/v1/tasacion/session/accuracy`   | `server/routes/tasacion.ts` → `:8087`                       | Real                                |
| Mercado UY y Tasador                      | `GET /api/v1/market-data/series`, `POST /tasacion`, `POST /observe`                | `server/routes/market-data.ts` → `:8087` (`market_data.rs`) | Índices BCU/INE/UI/UR + SHA-256     |
| API Keys & Checkout Pro MP                | `GET/POST/DELETE /api/v1/tasacion-keys`, `POST /checkout`, `GET /subscription`     | `server/routes/tasacionKeys.ts` (`DATA_PRICING.apiAccess`)  | Mercado Pago Checkout Pro real      |

## Gaps conocidos

- `fintech_items` es una tabla genérica (`name`, `status`, `revenue`, `data` JSONB).
- El componente heredado `FintechDashboard.tsx` contenía una curva simulada y quedó fuera del path vivo.
