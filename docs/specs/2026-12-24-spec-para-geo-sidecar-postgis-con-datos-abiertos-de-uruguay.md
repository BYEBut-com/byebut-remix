# Spec: Geo-sidecar PostGIS con datos abiertos de Uruguay

- **Estado**: propuesta-a-verificar
- **Modo**: spec
- **Autor**: SpecAgent (DaVinci) — task geo-sidecar-uy-postgis · 2026-12-25

## Objetivo

Definir e implementar un nuevo sidecar (`byebut-geo-sidecar`, Rust) que exponga una API HTTP interna para consultas geoespaciales sobre datos abiertos de Uruguay (departamentos, localidades, padrones catastrales, códigos postales, zonas censales) persistidos en PostGIS, para ser consumido por dominios del monorepo que ya manejan geografía/dirección (p.ej. `tasacion`, `real-estate`, `logistics`, `agro`, `government`).

## Contexto y evidencia

- El catálogo `.harness/facts.json` (truncado) **no lista** ningún sidecar geo/PostGIS entre los `services[]` existentes (hay `byebut-sidecar-l1`, `byebut-prediction-sidecar`, `byebut-media-sidecar`, `byebut-llm-sidecar`, `byebut-sidecar-core`, `byebut-game-dev-sidecar`, `byebut-analytics-engine`, `byebut-tech-lead`, `byebut-superarita`, `byebut-scribe`, `byebut-agro-sensor-sim`, entre otros). **Esto es una funcionalidad nueva**, no una modificación de algo existente — se declara así porque no hay evidencia de código previo.
- El repo tiene rutas de dashboard `tasacion`, `real-estate`, `agro`, `logistics`, `government` que son candidatas naturales a consumir geodatos uruguayos, pero **no hay evidencia en el catálogo de que hoy consuman ningún servicio geoespacial** — es un supuesto de integración futura, no un hecho verificado.
- El patrón de puertos de sidecars Rust en el repo usa el rango 8090–8096 (`byebut-sidecar-core:8091`, `byebut-llm-sidecar:8092`, `byebut-analytics-engine:8093`, `byebut-tech-lead:8094`, `byebut-superarita:8096`, `byebut-game-dev-sidecar:8090`). **Supuesto**: el nuevo sidecar tomará el próximo puerto libre del rango, `8097`, hasta confirmar con `byebut-dev-gateway` (4040) que no esté reservado.
- El prefijo de env vars del repo es consistentemente `BYEBUT_*` (ver lista extensa en `env_vars`, ej. `BYEBUT_LLM_SIDECAR_DB`, `BYEBUT_METROLOGY_DB`, `BYEBUT_FACTCHECK_DB`). Se sigue esa convención para las nuevas env vars.

---

*Generado por SpecAgent (DaVinci) — task `7f5f5a72-a90d-4db7-b7bb-d298a4669068` · 2026-12-24 23:29*
