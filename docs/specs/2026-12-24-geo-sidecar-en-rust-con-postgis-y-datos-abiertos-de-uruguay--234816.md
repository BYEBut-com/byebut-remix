# Geo-sidecar en Rust con PostGIS y datos abiertos de Uruguay (catastro, INUMET, OSM) para tasación y agro-scouting

- **Estado**: propuesta-a-verificar
- **Modo**: invent
- **Autor**: SpecAgent (DaVinci) — task geo-sidecar-uy-001 · 2026-12-25

## Objetivo

Diseñar un sidecar en Rust (`byebut-geo-sidecar`) que exponga datos geoespaciales de Uruguay (catastro, estaciones meteorológicas INUMET, capas OSM) sobre PostGIS, para alimentar las verticales **tasación** (`dashboard/tasacion`) y **agro-scouting** (`dashboard/agro`) del monorepo ByeBut. El sidecar debe resolver consultas tipo "dame comparables de la zona del padrón X" o "dame el NDVI/clima de la parcela Y" sin que el front-end ni `byebut-api` tengan que lidiar con proyecciones, geometrías ni fuentes crudas.

## Contexto y evidencia

- `.harness/facts.json` confirma la existencia de las rutas de dashboard `tasacion` y `agro` (lista `routes.dashboard`), lo que valida que hay consumidores reales para este sidecar. **No hay evidencia** en el catálogo de un sidecar geo ya existente: la lista `services` no incluye nada con "geo", "postgis", "catastro" ni "inumet" en el nombre. Se asume (**supuesto**) que esto es un servicio nuevo a crear desde cero.
- El repo ya tiene convención de sidecars Rust en puertos 808x–809x (`byebut-media-sidecar:8083`, `byebut-sidecar-core:8091`, `byebut-llm-sidecar:8092`, `byebut-analytics-engine:8093`, `byebut-tech-lead:8094`, `byebut-superarita:8096`). Se propone **8097** para `byebut-geo-sidecar` como siguiente puerto libre según el patrón observado (**supuesto**: no hay un registro central de puertos reservados visible en el catálogo, así que esto debe confirmarse contra el `docker-compose`/`Procfile` real antes de mergear).
- Existe `byebut-agro-sensor-sim` en `services` (puerto `null`), lo que indica que ya hay una simulación de sensores agro en el repo. Esto es evidencia fuerte de que el dominio agro-scouting ya tiene algo de infraestructura con la que el geo-sidecar debería integrarse (**a verificar**: no tenemos el código fuente de `byebut-agro-sensor-sim` en este catálogo truncado, solo el nombre del servicio).
- Existe `byebut-etl-swarm` en `services`, candidato natural para orquestar la ingesta periódica de catastro/INUMET/OSM en vez de que el sidecar la haga inline (**supuesto de diseño**, a confirmar con el dueño de `byebut-etl-swarm`).
- `env_vars` (lista truncada, ~250 entradas de las "BYEBUT_*") **no contiene** ninguna variable de PostGIS, catastro, INUMET ni OSM. Tampoco hay `DATABASE_URL` en el fragmento visible (puede estar fuera del truncado). Esto significa que **todas las env vars de esta spec son nuevas** y deben agregarse a `.env.example` — no hay nada que reusar confirmado.
- `BYEBUT_MP_ACCESS_TOKEN` sí existe en el catálogo, confirmando que Mercado Pago es el medio de cobro del repo (moneda UYU). Si el geo-sidecar habilita reportes de tasación pagos, el cobro debe pasar por el flujo de billing existente (`dashboard/billing`), **no** implementarse de nuevo en el sidecar (fuera de alcance de esta spec, ver más abajo).
- No hay en el catálogo ninguna tabla, migración ni esquema de base de datos visible — todo el modelo de datos de esta spec es propuesto y debe validarse contra el ORM/migraciones reales del repo (Prisma/Diesel/sqlx, no confirmado aquí).

## Diseño

### Servicio nuevo

- **Nombre**: `byebut-geo-sidecar`
- **Puerto propuesto**: `8097` (a confirmar, ver Riesgos)
- **Stack**: Rust + `axum` (o el framework que ya usen los otros sidecars Rust

(continuo la sección truncada)

, dado que no hay evidencia de que el repo use otro framework Rust para HTTP — se asume **axum** por ser el más común en este tipo de sidecars, a confirmar contra `Cargo.toml` de `byebut-sidecar-core` o `byebut-llm-sidecar` si están disponibles).
- **Base de datos**: PostgreSQL + extensión PostGIS, instancia dedicada o schema separado dentro de la base compartida del repo (**a definir** con el equipo de infra — no hay evidencia de si ByeBut usa una sola instancia Postgres o varias).
- **Cliente DB**: `sqlx` con feature `postgis` vía tipos `geo-types`/`geozero`, o `diesel` con `diesel-postgis` si el resto del repo ya usa Diesel (**supuesto**: se recomienda sqlx por ser async-first, pero debe validarse contra la convención real de los otros sidecars Rust del repo).

### Fuentes de datos

1. **Catastro** (Dirección Nacional de Catastro, datos abiertos UY): padrones, geometrías de parcelas, superficie, destino. Ingesta periódica (ETL) vía `byebut-etl-swarm` (propuesto), carga a tabla `geo.catastro_parcelas` con columna `geom GEOMETRY(MultiPolygon, 32721)` (proyección UTM 21S, estándar para Uruguay) y reproyección a `4326` para servir al front.
2. **INUMET**: estaciones meteorológicas, series de temperatura/precipitación. Ingesta periódica (polling o archivo batch, **a confirmar formato real del dataset abierto de INUMET** — no hay evidencia en este catálogo del formato exacto). Tabla `geo.inumet_estaciones` (`geom GEOMETRY(Point, 4326)`) + tabla de series temporales `geo.inumet_mediciones`.
3. **OSM**: capas de vialidad, uso de suelo, puntos de interés, importadas vía `osm2pgsql` o `osmium` a esquema `geo.osm_*`. Actualización periódica (ej. extracto semanal de Geofabrik para Uruguay).

### Endpoints propuestos (contrato HTTP interno)

- `GET /parcelas/:padron` → geometría + atributos catastrales del padrón.
- `GET /parcelas/:padron/comparables?radio_m=500` → padrones vecinos dentro de un radio, para alimentar tasación.
- `GET /clima/:padron` → estación INUMET más cercana + últimas mediciones, para agro-scouting.
- `GET /capas/osm?bbox=...&tipo=vialidad|uso_suelo|poi` → features OSM recortadas por bounding box.
- `GET /health` → chequeo estándar de salud del sidecar, siguiendo la convención de los otros sidecars Rust del repo (**a confirmar** formato exacto de health-check, no visible en este catálogo truncado).

Todos los endpoints devuelven GeoJSON (`Feature`/`FeatureCollection`), formato estándar que `dashboard/tasacion` y `dashboard/agro` pueden consumir directamente con librerías de mapas (Leaflet/Mapbox GL), sin transformación adicional del lado del cliente.

### Variables de entorno nuevas (propuestas)

- `BYEBUT_GEO_SIDECAR_PORT` (default `8097`)
- `BYEBUT_GEO_DATABASE_URL` (conexión Postgres+PostGIS)
- `BYEBUT_GEO_CATASTRO_SOURCE_URL`
- `BYEBUT_GEO_INUMET_SOURCE_URL`
- `BYEBUT_GEO_OSM_E

---

*Generado por SpecAgent (DaVinci) — task `spec-geo-completa-001` · 2026-12-24 23:48*
