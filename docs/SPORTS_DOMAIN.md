# Sports Domain — Hub Mapping

## 4d. Mapa Endpoint -> Servicio -> UI (`/dashboard/sports`)

| UI Tab / Componente    | Endpoint Express                                              | Servicio / Origen                                        | Estado    |
| ---------------------- | ------------------------------------------------------------- | -------------------------------------------------------- | --------- |
| Selector Organización  | `GET /api/v1/organizations`                                   | `server/routes/organizations.ts`                         | Conectado |
| Resumen KPIs           | `GET /api/v1/sports/dashboard`                                | `server/routes/sports.ts`                                | Conectado |
| Proyección Sports      | `ForecastPanel` (`domain="Sports"`)                           | `server/routes/tasacion.ts`                              | Conectado |
| Eventos CRUD           | `GET/POST/PUT/DELETE /api/v1/sports/items`                    | `server/routes/sports.ts`                                | Conectado |
| Desafíos & Leaderboard | `GET /api/v1/sponsored-challenges`, `GET /api/v1/leaderboard` | `server/routes/sponsoredChallenges.ts`, `leaderboard.ts` | Conectado |
| Flota Smart TV         | `GET /api/v1/smart-tv/org/:orgId/fleet`                       | `server/routes/smartTv.ts`                               | Conectado |
| Cotizador DOOH         | `POST /api/v1/smart-tv/billing/quote`                         | `server/routes/smartTv.ts`                               | Conectado |
