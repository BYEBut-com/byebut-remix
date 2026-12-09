# Real Estate Domain — Hub Mapping

## 4d. Mapa Endpoint -> Servicio -> UI (`/dashboard/real-estate`)

| UI Tab / Componente    | Endpoint Express                                                               | Servicio / Origen                              | Estado    |
| ---------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------- | --------- |
| Selector Organización  | `GET /api/v1/organizations`                                                    | `server/routes/organizations.ts`               | Conectado |
| Resumen KPIs           | `GET /api/v1/real-estate/dashboard`                                            | `server/routes/verticalSpecifics.ts`           | Conectado |
| Resumen Huella Carbono | `GET /api/v1/carbon/org/:id/report`                                            | `server/routes/carbonOrg.ts`                   | Conectado |
| Indicadores Macro UY   | `GET /api/v1/external/indicators/UY`                                           | `server/routes/externalData.ts`                | Conectado |
| Proyección Housing     | `ForecastPanel` (`domain="Housing"`)                                           | `server/routes/tasacion.ts`                    | Conectado |
| Propiedades CRUD       | `GET/POST/PUT/DELETE /api/v1/real-estate/items`                                | `server/routes/verticalSpecifics.ts`           | Conectado |
| Geocodificación        | `GET /api/v1/external/geocode?q=`                                              | `server/routes/externalData.ts`                | Conectado |
| Mercado UY y Tasador   | `TasadorPanel` + `POST /api/v1/market-data/observe`                            | `server/routes/market-data.ts`                 | Conectado |
| API Keys & Checkout    | `GET/POST/DELETE /api/v1/tasacion-keys`, `POST /api/v1/tasacion-keys/checkout` | `server/routes/tasacionKeys.ts` (Mercado Pago) | Conectado |
