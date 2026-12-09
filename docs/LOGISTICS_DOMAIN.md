# Logistics Domain — Hub Mapping

## 4d. Mapa Endpoint -> Servicio -> UI (`/dashboard/logistics`)

| UI Tab / Componente       | Endpoint Express                                                    | Servicio / Origen                          | Estado    |
| ------------------------- | ------------------------------------------------------------------- | ------------------------------------------ | --------- |
| Selector Organización     | `GET /api/v1/organizations`                                         | `server/routes/organizations.ts`           | Conectado |
| Resumen KPIs              | `GET /api/v1/logistics/dashboard`                                   | `server/routes/verticalSpecifics.ts`       | Conectado |
| Comercio Exterior         | `GET /api/v1/external/trade`                                        | `server/routes/externalData.ts`            | Conectado |
| Proyección Transportation | `ForecastPanel` (`domain="Transportation"`)                         | `server/routes/tasacion.ts`                | Conectado |
| Operaciones CRUD          | `GET/POST/PUT/DELETE /api/v1/logistics/items`                       | `server/routes/verticalSpecifics.ts`       | Conectado |
| Geocodificación           | `GET /api/v1/external/geocode?q=`                                   | `server/routes/externalData.ts`            | Conectado |
| Flota & Carbono           | `GET /api/v1/devices/list`, `GET /api/v1/carbon/org/:id/activities` | `server/routes/devices.ts`, `carbonOrg.ts` | Conectado |
| Monetización              | Link a `/pricing`                                                   | En preparación                             | Honesto   |
