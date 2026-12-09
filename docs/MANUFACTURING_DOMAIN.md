# Manufacturing Domain — Hub Mapping

## 4d. Mapa Endpoint -> Servicio -> UI (`/dashboard/manufacturing`)

| UI Tab / Componente   | Endpoint Express                                   | Servicio / Origen                    | Estado    |
| --------------------- | -------------------------------------------------- | ------------------------------------ | --------- |
| Selector Organización | `GET /api/v1/organizations`                        | `server/routes/organizations.ts`     | Conectado |
| Resumen KPIs          | `GET /api/v1/manufacturing/dashboard`              | `server/routes/verticalSpecifics.ts` | Conectado |
| Proyección Industrial | `ForecastPanel` (`domain="IndustrialEngineering"`) | `server/routes/tasacion.ts`          | Conectado |
| Producción CRUD       | `GET/POST/PUT/DELETE /api/v1/manufacturing/items`  | `server/routes/verticalSpecifics.ts` | Conectado |
| Productos PCF         | `CarbonProductsPanel`                              | `server/routes/carbonOrg.ts`         | Conectado |
| ESRS E1               | `GET /api/v1/carbon/org/:id/esrs/e1`               | `server/routes/carbonOrg.ts`         | Conectado |
| API Keys Org          | `GET/POST/DELETE /api/v1/carbon/org/:id/api-keys`  | `server/routes/carbonOrg.ts`         | Conectado |
