# Geo-Sidecar Rust + PostGIS: Datos Abiertos de Uruguay para Geocoding, Radio y Clima Histórico

- **Estado**: propuesta-a-verificar
- **Modo**: invent
- **Autor**: SpecAgent (DaVinci) — task geo-sidecar-uy-001 · 2026-12-25

## Objetivo

Crear un sidecar Rust nuevo (`byebut-geo-sidecar`) que centralice datos geoespaciales abiertos de Uruguay — catastro de la Dirección Nacional de Catastro (DNC), datasets de datos.gub.uy, OpenStreetMap (OSM) e INUMET (clima histórico) — sobre una base PostGIS, exponiendo endpoints de geocoding, consultas por radio (radius query) y series climáticas históricas. El servicio debe ser consumido por los verticales **tasación** (`dashboard/tasacion`) y **agro-scouting** (`dashboard/agro`) a través de `byebut-api` (Express), evitando que cada dashboard reimplemente lógica geoespacial.

## Contexto y evidencia

**Evidencia confirmada en `.harness/facts.json`:**
- Existen rutas de dashboard `tasacion` y `agro` en el catálogo de `routes.dashboard` — confirman que hay consumidores de negocio activos o planeados para valuación de inmuebles y agro.
- Existe un servicio `byebut-agro-sensor-sim` (sin puerto fijo) — sugiere que ya hay infraestructura simulando señales de campo para agro, candidata a integrarse con el geo-sidecar.
- El repo es monorepo Next.js + Express + sidecars Rust + Python, con convención de nombres `byebut-<dominio>-sidecar` y puertos en rango 80xx–8790 para servicios HTTP internos (ej. `byebut-llm-sidecar:8092`, `byebut-sidecar-core:8091`, `byebut-game-dev-sidecar:8090`, `byebut-scribe:8790`).
- Contexto de negocio Uruguay/UYU/Mercado Pago confirmado por env vars como `BYEBUT_MP_ACCESS_TOKEN`, `BYEBUT_DOMAIN`, `AGESIC_PDI_API_KEY`/`AGESIC_PDI_BASE_URL`/`AGESIC_PDI_ORG_ID` (integración con identidad digital del Estado uruguayo, AGESIC), lo cual valida que el repo ya interactúa con organismos públicos uruguayos.
- No hay evidencia en el catálogo truncado de: un sidecar geoespacial existente, base PostGIS, integraciones con DNC/catastro, datos.gub.uy, OSM o INUMET, ni env vars relacionadas (`GEO_*`, `DNC_*`, `INUMET_*`, `OSM_*`). **Esto es una propuesta nueva, no una extensión de algo ya wireado.**
- El JSON de env vars está truncado (corta en `BYEBUT_OLLAMA_MODEL`), por lo que no puedo descartar que existan env vars geo más adelante en el archivo — **supuesto**: no existen, a confirmar con grep real sobre `.env.example` y `docker-compose`.

**Supuestos declarados (sin evidencia directa, a verificar antes de mergear):**
1. Existe (o se puede crear) una instancia Postgres con extensión PostGIS disponible en el entorno de despliegue (Railway/Docker, según convención del repo).
2. `byebut-api` (Express, puerto 3102) es el único consumidor autorizado a llamar al sidecar; los dashboards de Next.js no llaman directo al sidecar (igual que otros sidecars del repo, inferido por patrón de nombres pero no confirmado con código).
3. Las fuentes de datos abiertos (DNC catastro, datos.gub.uy, Overpass API de OSM, API de INUMET) tienen acceso público o requieren API key gestionable vía env var — no se confirmó el contrato real de ninguna de estas APIs porque no hay evidencia de uso previo en el repo.
4. Puerto libre sugerido: `8097` (siguiente disponible tras `8096` de `byebut-superarita`) — a confirmar contra `docker-compose.yml` / `Procfile` real antes de asignar.

## Diseño

### Servicio nuevo
- **Nombre**: `byebut-geo-sidecar`
- **Puerto**: `8097` (propuesto, a confirmar — ver supuesto 4)
- **Stack**: Rust + `axum` (o `actix-web`, a decidir en implementación según qué usen otros sidecars Rust del repo — **supuesto**: no verifiqué el framework real de `byebut-sidecar-core`) + `sqlx` con feature `postgres` + extensión `postgis`.
- **Base de datos**: Postgres dedicado o schema `geo` dentro de la instancia compartida existente (a decidir según convención real de infraestructura del repo — **supuesto**, no evidenciado).

### Tablas (schema `geo`)
```sql
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE geo.parcelas_catastro (
  id BIGSERIAL PRIMARY KEY,
  padron TEXT NOT NULL,
  departamento TEXT NOT NULL,
  seccion TEXT,
  geom GEOMETRY(Polygon, 4326) NOT NULL,
  superficie_m2 NUMERIC,
  fuente TEXT DEFAULT 'DNC',
  actualizado_en TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX idx_parcelas_geom ON geo.parcelas_catastro USING GIST (geom);

CREATE TABLE geo.direcciones (
  id BIGSERIAL PRIMARY KEY,
  direccion_normalizada TEXT NOT NULL,
  departamento TEXT,
  localidad TEXT,
  geom GEOMETRY(Point, 4326) NOT NULL,
  fuente TEXT DEFAULT 'datos.gub.uy',
  actualizado_en TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX idx_direcciones_geom ON geo.direcciones USING GIST (geom);

CREATE TABLE geo.pois_osm (
  id BIGSERIAL PRIMARY KEY,
  osm_id BIGINT,
  categoria TEXT,
  nombre TEXT,
  geom GEOMETRY(Point, 4326) NOT NULL,
  tags JSONB,
  actualizado_en TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX idx_pois_geom ON geo.pois_osm USING GIST (geom);

CREATE TABLE geo.clima_historico (
  id BIGSERIAL PRIMARY KEY,
  estacion_inumet TEXT NOT NULL,
  geom GEOMETRY(Point, 4326) NOT NULL,
  fecha DATE NOT NULL,
  temp_min_c NUMERIC,
  temp_max_c NUMERIC,
  precipitacion_mm NUMERIC,
  humedad_pct NUMERIC,
  fuente TEXT DEFAULT 'INUMET',
  UNIQUE(estacion_inumet, fecha)
);
CREATE INDEX idx_clima_geom ON geo.clima_historico USING GIST (geom);
CREATE INDEX idx_clima_fecha ON geo.clima_historico (fecha);
```

### Endpoints (HTTP interno, sin auth de usuario final — protegido por header de servicio)
| Método | Ruta | Descripción | Consumidor |
|---|---|---|---|
| GET | `/health` | Healthcheck (patrón estándar del repo, ver `ADMIN_HEALTH_TOKEN`) | infra / monitoring |
| POST | `/geocode` | Dirección texto → lat/lon (busca en `geo.direcciones`, fallback a datos.gub.uy) | tasación |
| POST | `/reverse-geocode` | lat/lon → dirección + padrón catastral | tasación |
| GET | `/catastro/parcela/:padron` | Datos de parcela por padrón catastral DNC | tasación |
| POST | `

---

*Generado por SpecAgent (DaVinci) — task `279b46f9-e161-47bf-8181-77ff03b8be5b` · 2026-12-24 23:35*
