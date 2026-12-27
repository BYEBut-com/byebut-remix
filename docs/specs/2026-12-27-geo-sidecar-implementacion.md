# Spec canónica: `rust-geo-sidecar` — 12º sidecar (PostGIS + datos abiertos UY)

> **Creado**: 2026-12-27 · **Estado**: lista-para-implementar (aprobada por usuario)
> **Consolida**: `2026-12-24-spec-para-geo-sidecar-postgis-con-datos-abiertos-de-uruguay.md` (SpecAgent/LLM, truncada) + `2026-12-25-geo-sidecar-*.md` (borradores auto) + receta en `.agents/training/canonical/self_generated/strategic_learnings.jsonl` (task `bat_1798171578755576900`).
> **Verificado contra disco el 2026-12-27**: puertos, registry dev.mjs, docker-compose, convenciones de crates.

## Objetivo

Nuevo sidecar Rust `rust-geo-sidecar` que exponga una API HTTP interna de consultas geoespaciales sobre datos abiertos de Uruguay (catastro, INUMET, OSM) persistidos en PostGIS. Consumidores naturales: verticales `tasacion`, `agro`/`agro-scouting`, `government`, `logistics` (rutas `server/routes/{tasacion,tasacion-appraisal,agro,agroScouting,geoRouting}.ts` ya existen en Express).

## Decisión de puerto (verificada)

- Ocupados en disco hoy: 8080 (monolito), 8081, 8083 media, 8084 autonomous, 8085 ws, 8087 prediction, 8090 game-dev, 8091 core, 8092 llm, 8093 analytics-engine, 8094 tech-lead, 8095 stt_server.py, 8096 superarita, 8097 telemetry-daemon.
- **Puerto asignado: `8098`** (`BYEBUT_GEO_SIDECAR_PORT`). 8095/8097 quedan descartados (ocupados por stt y telemetry-daemon).

## Arquitectura

```
[Next.js /dashboard/*] → [Express :3102 /api/v1/geo/*] → [rust-geo-sidecar :8098] → [Postgres + PostGIS]
```

- Crate nuevo `rust-geo-sidecar/` siguiendo el patrón de los sidecars existentes: **actix-web 4 + tokio + serde**, deps por `workspace = true` donde exista (ver `rust-tech-lead-sidecar/Cargo.toml` como referencia de convenciones).
- Auth: `X-Sidecar-Key` (mismo mecanismo que prediction-sidecar) + `agentVcHeaders` en el proxy Express, igual que `server/routes/subagents.ts`.
- DB: `sqlx` (o `tokio-postgres` + `postgis` crate) contra Postgres. **Decisión pendiente de confirmar en implementación**: el `docker-compose.yml` local usa `postgres:15-alpine` **sin PostGIS**. Opciones:
  - (a) cambiar a imagen `postgis/postgis:15-3.4` (recomendada para dev local);
  - (b) Supabase ya soporta `CREATE EXTENSION postgis` — en prod alcanza con la migración;
  - (c) fallback honesto: guardar GeoJSON en JSONB y filtrar en Rust si PostGIS no está (fail-open declarado, nunca inventar datos).
- **Regla de honestidad**: los endpoints devuelven lo que la DB tenga, con `retrieved_at` real; DB caída → `503`/`degraded` explícito, nunca datos mock.

## Esquema SQL (migración `supabase/migrations/`)

```sql
create extension if not exists postgis;
create schema if not exists geo;
-- geo.parcelas_catastro (padron PK, geom GEOMETRY(Point,4326), departamento, valor_estimado, propietario?, retrieved_at)
-- geo.direcciones (direccion, geom, padron FK)
-- geo.pois_osm (tipo, geom, tags JSONB)
-- geo.estaciones_inumet (estacion_id PK, geom Point, nombre, depto)
-- geo.clima_historico (estacion_id FK, fecha, temp_c, precip_mm, fuente)
-- índices GIST en todas las geom
```

## Endpoints del sidecar (:8098)

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/health` | health + `db: up/down` + `postgis: yes/no` |
| GET | `/api/v1/geo/geocode` | `?q=dirección` → candidatos con geom |
| GET | `/api/v1/geo/reverse` | `?lat&lon` → parcela/dirección más cercana (ST_DWithin) |
| GET | `/api/v1/geo/parcela/:padron` | ficha catastral completa |
| POST | `/api/v1/geo/radio` | `{lat,lon,meters}` → features en radio (ST_DWithin) |
| GET | `/api/v1/geo/bbox` | `?minLon,minLat,maxLon,maxLat&layer=parcelas|pois|vias` → GeoJSON FeatureCollection |
| GET | `/api/v1/geo/clima/historico` | `?estacion|lat,lon&desde&hasta` → serie temporal |
| GET | `/api/v1/geo/clima/estaciones` | estaciones INUMET con geom |

## Wiring (obligatorio, en orden)

1. `scripts/setup/dev.mjs` → agregar entrada en `SIDECARS` (name `rust-geo-sidecar`, dir `rust-geo-sidecar`, bin, port 8098, health, env `BYEBUT_GEO_SIDECAR_PORT=8098`).
2. `ecosystem.config.cjs` → proceso pm2 equivalente (ver cómo están declarados los otros rust-*-sidecar).
3. `.harness/placa-madre/manifest.json` → slot nuevo (hw_role sugerido: "Co-procesador geoespacial / GIS").
4. `server/routes/geo.ts` (o `geoProxy.ts`) → proxy `/api/v1/geo/*` → `:8098` con auth, montado en `server/index.ts`.
5. `docs/STATE.md`, `docs/MANUALES/ARQUITECTURA.md` (catálogo se regenera con `npm run docs:gen`), `.env.example` (`BYEBUT_GEO_SIDECAR_URL`, `BYEBUT_GEO_SIDECAR_PORT`).
6. `package.json` → script `dev:up` ya cubre sidecars vía dev.mjs; verificar que session-check lo detecte (lee SIDECARS exportado).

## Ingesta de datos (offline, fuera del runtime del sidecar)

- `scripts/geo/ingest-catastro.mjs` — dataset catastro abierto UY → `geo.parcelas_catastro`.
- `scripts/geo/ingest-osm.mjs` — extracto OSM Uruguay (Geofabrik) → `pois_osm`/`vias` (vía osm2pgsql en contenedor o `osmium` + import propio).
- `scripts/geo/ingest-inumet.mjs` — series INUMET abiertas → `estaciones_inumet` + `clima_historico`.
- Cada ingesta registra `retrieved_at` y fuente; datos de origen fechados y versionados.

## Criterios de verificación (Done)

- `cargo check`/`cargo test` verdes en `rust-geo-sidecar`.
- `dev.mjs up --profile sidecars` levanta el slot 12; `session:check` reporta 12 sidecars up.
- `curl :8098/health` → 200 con `db`/`postgis` status real.
- Proxy Express: `GET :3102/api/v1/geo/parcela/:padron` responde (aunque sea vacío honesto).
- `npm run docs:verify` sin drift; placa-madre sin drift.
- Tests: handler de bbox con PostGIS real en docker (o skip honesto si no hay extensión).

## Riesgos

- **PostGIS ausente en docker local** → mitigado por decisión (a)/(c); Supabase prod lo soporta.
- **Volumen catastro UY** (~millones de parcelas) → bbox obligatorio + `LIMIT` + paginación; nunca scan full.
- **Licencias de datos**: catastro/INUMET/OSM tienen términos propios — registrar fuente y fecha en cada fila.
- **Presión de host**: el host ya está al 85% CPU / 88% RAM — el sidecar debe ser liviano (sin LLM local, solo SQL).

## Fuera de alcance (v1)

- UI en dashboards (tasacion/agro consumen después).
- Autenticación fina por usuario (v1: X-Sidecar-Key interno).
- Tiles/mapas raster (eso es render, no datos).
- Routing/navmesh (ya existe `geoRouting.ts` para otra cosa — no confundir).

## Ejecución

Swarm-first (AGENTS.md §1.2): goal/mission al swarm con esta spec como `parameters.spec_path`. Yo (Devin) habilito wiring, monitoreo y verifico con los 3 lentes. Git vía GitAgent (`npm run swarm:git`).
