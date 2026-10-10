# Decision Log: Generator features como PostgreSQL TEXT[]

**Fecha**: 2026-10-07
**Estado**: Parcial; falta validar contra PostgreSQL aislado.
**Contract**: `GENERATOR_FEATURES_TEXT_ARRAY_2026-10-07.md`

## Contexto

La migración vigente define `generated_apps.features` como `TEXT[]`. El handler valida que `features` sea un array JavaScript, pero lo convierte a JSON antes de pasarlo como parámetro de PostgreSQL. La serialización instalada de `pg` produce un literal de array PostgreSQL cuando recibe el array directamente.

## Decisión

Pasar `features` directamente a `pool.query`. Mantener `customization` serializado como JSON porque su columna es JSONB. No cambiar migraciones ni tipos de schema.

## Alternativas descartadas

- Cambiar `features` a JSONB: rompe el schema vigente y amplía el alcance sin necesidad.
- Mantener `JSON.stringify`: conserva el valor JSON textual (`["..."]`) incompatible con la representación de `TEXT[]` esperada por `pg`.

## Evidencia y límites

- La regresión de ruta falló antes del fix y pasó después para listas vacías y no vacías.
- `pg.prepareValue(['screen_time_limits'])` produce `{"screen_time_limits"}`.
- No se probó una inserción real: Docker y binarios PostgreSQL locales no están disponibles.
- El type-check general pasa tras corregir `ChecksumRequest` en un contract separado.
