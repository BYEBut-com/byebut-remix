# Dominio Energía (`/dashboard/energy`) — Referencia Canónica

> Última revisión: 2026-12-08. Fuente de verdad: código en disco.

## Mapa Endpoint → Servicio → UI

| Superficie UI (`EnergyHubDashboard.tsx`)  | Endpoint Express                                                                 | Servicio / Sidecar                                                       | Estado / Honestidad                                        |
| ----------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Selector de organización                  | `GET /api/v1/organizations`                                                      | `server/routes/organizations.ts`                                         | Org-scoped real                                            |
| Resumen KPIs + Activos CRUD + CSV         | `GET /api/v1/energy/dashboard`, `GET/POST/PUT/DELETE /api/v1/energy/items`       | `server/routes/energy.ts` (`energy_items`)                               | Persistencia real en Supabase                              |
| Proyección EnergySystems                  | `POST /api/v1/tasacion/session/predict`, `GET /api/v1/tasacion/session/accuracy` | `server/routes/tasacion.ts` → `:8087`                                    | Real; cold-start honesto                                   |
| Certificados EAC + Dual Reporting Scope 2 | `GET/POST /api/v1/carbon/org/:id/eacs`, `GET /api/v1/carbon/org/:id/report`      | `server/routes/carbonOrg.ts` (`energy_attribute_certificates`)           | Real                                                       |
| Flota eléctrica Smart TV                  | `GET /api/v1/smart-tv/org/:orgId/fleet`                                          | `server/routes/smartTv.ts` (`smart_tv_sessions`)                         | Estimado por sesión                                        |
| Laboratorio Experimental                  | `GET /api/v1/energy/discoveries`, `POST /api/v1/energy/analyze-molecular`        | `server/routes/energy_discovery.ts` → `:8080` (`energy_discovery_v2.rs`) | Etiquetado explícitamente como modelo teórico/experimental |
| Cotizador Monetización                    | `POST /api/v1/smart-tv/billing/quote`                                            | `server/routes/smartTv.ts` (`TV_SCREEN_PRICING`)                         | Cotización (`isQuote: true`)                               |

## Gaps conocidos

- `energy_items` es una tabla genérica (`name`, `status`, `revenue`, `data` JSONB) sin columnas nativas de kWh/medidor; los datos técnicos viven en `data`.
- El componente heredado `landing-next/src/components/energy/EnergyDashboard.tsx` contenía datos simulados y quedó fuera del path vivo.
