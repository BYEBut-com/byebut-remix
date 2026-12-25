# Geo‑Sidecar en Rust con PostGIS y datos abiertos de Uruguay (catastro, INUMET, OSM) para tasación y agro‑scouting

- **Estado**: draft  
- **Modo**: spec  
- **Autor**: SpecAgent (DaVinci) — task geo‑sidecar‑uruguay · 2026‑12‑25  

## Objetivo
Implementar un sidecar en Rust que exponga servicios geoespaciales sobre una base PostGIS, alimentada con datos abiertos de Uruguay (catastro, INUMET, OpenStreetMap). El sidecar será consumido por los módulos *tasación* y *agro‑scouting* del dashboard, permitiendo consultas de:

1. Propiedades catastrales y su valoración estimada.  
2. Variables climáticas históricas y pronósticos de INUMET por zona.  
3. Información de uso de suelo y vías de OSM para análisis agro‑productivo.  

## Contexto y evidencia
- El monorepo **byebut‑remix** incluye varios sidecars escritos en Rust (p.e. `byebut-sidecar-core`, `byebut-llm-sidecar`).  
- Existe una ruta de dashboard llamada **tasacion** que ya está presente en la lista de rutas.  
- La arquitectura está basada en Next.js + Express + sidecars Rust + Python.  
- Los servicios del repo ya usan variables de entorno extensas; no hay una variable específica para PostGIS, pero se dispone de `BYEBUT_API_URL`, `BYEBUT_DB_URL`, etc. (supuesto).  
- No se encuentran actualmente tablas ni esquemas de PostGIS en el repo (supuesto).  

## Diseño

### Arquitectura
```
[Express API] <-- HTTP/JSON --> [geo‑sidecar (Rust)] <-- SQL --> [PostgreSQL + PostGIS]
```
- El sidecar se ejecutará como proceso independiente, registrado en `docker-compose.yml` bajo el nombre `byebut-geo-sidecar`.  
- Comunicación vía HTTP/JSON (REST) sobre puerto **8095** (nuevo).  
- El sidecar leerá datos de una base PostGIS alojada en el mismo contenedor de base de datos que usan los demás servicios (supuesto que ya exista).  

### Endpoints expuestos
| Método | Ruta | Parámetros | Respuesta | Descripción |
|--------|------|------------|-----------|-------------|
| `GET` | `/geo/catastro/:parcel_id` | `parcel_id` (string) | `{ parcel_id, geometry, valor_estimado, propietario }` | Información catastral de una parcela. |
| `GET` | `/geo/parcelas` | `bbox` (minLon,minLat,maxLon,maxLat) | `[{ parcel_id, geometry, valor_estimado }]` | Lista de parcelas dentro del bounding box. |
| `GET` | `/geo/inumet/historico` | `bbox`, `fecha_desde`, `fecha_hasta` | `{ estaciones: [{ id, location, series: [{ fecha, temp, precip }] }] }` | Series históricas de temperatura y precipitación. |
| `GET` | `/geo/inumet/pronostico` | `bbox`, `fecha` | `{ estaciones: [{ id, location, pronostico: { temp, precip } }] }` | Pronóstico de la fecha solicitada. |
| `GET` | `/geo/osm/uso-suelo` | `bbox` | `{ features: [{ id, tipo, geometry }] }` | Capa de uso de suelo (agrícola, forestal, urbano, etc.) extraída de OSM. |
| `GET` | `/geo/osm/vias` | `bbox` | `{ ways: [{ id, tipo, geometry }] }` | Vías y caminos relevantes para agro‑scouting. |

### Tablas / esquemas en PostGIS (supuesto)
- `public.catastro_parcelas` (geom GEOMETRY, parcel_id TEXT PK, valor_estimado NUMERIC, propietario TEXT)  
- `public.inumet_estaciones` (geom POINT, estacion_id TEXT PK)  
- `public.inumet_series` (estacion_id TEXT FK, fecha DATE, temp NUMERIC, precip NUMERIC)  
- `public.osm_usosuelo` (geom GEOMETRY, tipo TEXT)  
- `public.osm_vias` (geom LINESTRING, tipo TEXT)  

### Variables de entorno requeridas
| Variable | Uso | Valor por defecto |
|----------|-----|-------------------|
| `GEO_SIDECAR_PORT` | Puerto donde escucha el sidecar | `8095` |
| `POSTGRES_URL` | URL de conexión a la base Postgres + PostGIS (ej. `postgresql://user:pass@db:5432/byebut`) | (heredada de `BYEBUT_DB_URL`) |
| `URUGUAY_CATASTRO_URL` | URL del dataset catastral abierto (descarga CSV/GeoJSON) | (supuesto) |
| `INUMET_API_KEY` | API key para consumir datos de INUMET (si se usa API externa) | (supuesto) |
| `OSM_PBF_URL` | URL del extracto .pbf de OSM para Uruguay | (supuesto) |

### Sidecars involucrados
- **byebut-geo-sidecar** (nuevo, Rust) → puerto 8095.  
- **byebut-sidecar-core** (posible reutilización de lógica de logging y health‑check).  

### Flujo de ingestión (offline, fuera de scope de runtime)
1. **Catastro**: script Python (`scripts/ingest/catastro.py`) descarga y transforma a tabla `catastro_parcelas`.  
2. **INUMET**: script Rust o Python (`scripts/ingest/inumet.rs`) descarga CSVs y los inserta en `inumet_series`.  
3. **OSM**: uso de `osm2pgsql` dentro de un contenedor de ingestión para cargar `osm_usosuelo` y `osm_vias`.  

## Archivos a tocar
| Ruta | Tipo | Acción |
|------|------|--------|
| `sidecars/byebut-geo-sidecar/Cargo.toml` | Rust crate | Crear nuevo crate, añadir dependencias `actix-web`, `tokio-postgres`, `postgis`, `serde`, `serde_json`. |
| `sidecars/byebut-geo-sidecar/src/main.rs` | Código | Implementar servidor HTTP y rutas descritas. |
| `docker-compose.yml` | YAML | Añadir servicio `byebut-geo-sidecar` con build context `sidecars/byebut-geo-sidecar`, expose `8095`, link a `postgres`. |
| `services/byebut-api/routes/geo.rs` (o similar) | JavaScript/TypeScript | Proxy opcional desde Express a `http://byebut-geo-sidecar:8095`. |
| `scripts/ingest/catastro.py`, `scripts/ingest/inumet.rs`, `scripts/ingest/osm_import.sh` | Scripts | Añadir scripts de carga de datos (fuera de scope de runtime, pero necesario para pruebas). |
| `README.md` (sección Geo‑Sidecar) | Markdown | Documentar uso, variables y endpoints. |
| `prisma/schema.prisma` (si se usa Prisma) | Schema | Añadir modelos para tablas PostGIS (supuesto). |
| `/.env.example` | Texto | Incluir nuevas variables (`GEO_SIDECAR_PORT`, `URUGUAY_CATASTRO_URL`, etc.). |

## Criterio de verificación
1. **Compilación**  
   ```bash
   cd sidecars/byebut-geo-sidecar
   cargo build --release
   ```
2. **Despliegue local** (docker-compose)  
   ```bash
   docker-compose up -d byebut-geo-sidecar
   ```
3. **Health‑check** (endpoint `/health`)  
   ```bash
   curl -s http://localhost:8095/health | grep alive
   ```
4. **Consulta de parcela** (asumiendo que la tabla está poblada)  
   ```bash
   curl -s "http://localhost:8095/geo/catastro/12345678" | jq .
   ```
   - Debe devolver JSON con los campos `parcel_id`, `geometry`, `valor_estimado`, `propietario`.  
5. **Prueba de bounding box**  
   ```bash
   curl -s "http://localhost:8095/geo/parcelas?bbox=-58.5,-34.9,-58.3,-34.8" | jq '. | length'
   ```
   - El número de resultados debe ser ≥ 0.  
6. **Integración con Express** (si se implementó proxy)  
   ```bash
   curl -s http://localhost:3102/api/geo/parcelas?bbox=-58.5,-34.9,-58.3,-34.8 | jq '.'
   ```
   - La respuesta debe coincidir con la del sidecar.  

## Riesgos
- **Datos de origen**: Los datasets abiertos pueden cambiar de esquema; se requiere versionado de scripts de ingestión.  
- **PostGIS**: Si la instancia de PostgreSQL no tiene la extensión `postgis` habilitada, el sidecar fallará al iniciar.  
- **Latencia**: Consultas de gran `bbox` pueden generar respuestas pesadas; se deberá limitar el número de features (paginación futura).  
- **Seguridad**: Exponer datos catastrales sin autenticación podría ser problemático; por ahora se asume que el sidecar está detrás del firewall interno (supuesto).  

## Lentes (wiring / freshness / claims)
- **Wiring**: El sidecar se conecta a la misma base `postgres` que usan los demás servicios; la URL se inyecta vía `POSTGRES_URL`.  
- **Freshness**: Los datos de INUMET y OSM se actualizan mediante jobs programados (cron) fuera del scope actual; la spec asume que la tabla está actualizada al momento de la consulta.  
- **Claims**: Se garantiza que los endpoints devuelven geometrías en SRID 4326 (WGS84) y que los valores de tasación son consistentes con el campo `valor_estimado` del catastro.  

## Fuera de alcance
- Implementación de autenticación / autorización en los endpoints.  
- UI en el dashboard (frontend) para consumir los nuevos endpoints.  
- Pipeline de CI/CD para los scripts de ingestión de datos.  
- Paginación avanzada y filtros adicionales (solo bbox por ahora).  

## Próximos pasos
1. Crear el crate Rust y añadir dependencias.  
2. Definir los modelos de base de datos en `prisma` (si se usa) o directamente en SQL.  
3. Implementar los handlers de los endpoints y el health‑check.  
4. Añadir el servicio al `docker-compose.yml` y probar localmente.  
5. Ejecutar scripts de ingestión con datos de prueba y validar consultas.  
6. Documentar en README y actualizar `.env.example`.

---

*Generado por SpecAgent (DaVinci) — task `spec-geo-verif-008` · 2026-12-25 00:52*
