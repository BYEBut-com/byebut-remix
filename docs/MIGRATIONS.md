# Migraciones de base de datos (Supabase)

## Regla de oro

Las migraciones viven en `supabase/migrations/<timestamp>_nombre.sql`.
**Un timestamp = una versión = un archivo.** Nunca dos archivos con el
mismo prefijo de timestamp (el CLI de Supabase no puede trackearlos —
ya pasó y hubo que renombrar 3).

## Flujo normal (post-cambio de schema)

```bash
# 1. Crear la migración (nombre descriptivo, timestamp único)
#    supabase migration new <nombre>   o crear el archivo a mano

# 2. Verificar que es idempotente cuando sea posible:
#    CREATE TABLE IF NOT EXISTS, ADD COLUMN IF NOT EXISTS,
#    DROP POLICY IF EXISTS + CREATE POLICY, ON CONFLICT DO NOTHING

# 3. Aplicar a remoto
npm run db:migrate

# 4. Solo auditar sin aplicar
npm run db:migrate:dry
```

`scripts/db-migrate.mjs` hace: audit (`migration list`) → lista pendientes
→ `supabase db push`. Si el remoto tiene historia que el local no conoce
(`MissingRemoteError`), **falla a propósito** — nunca aplica
`--include-all` a ciegas.

## Cuando el remoto ya tiene el cambio pero el historial no

(Pasó con ~18 migraciones aplicadas a mano.) Verificar contra
`information_schema` que tablas/columnas/policies existan, y luego:

```bash
npm run db:migrate -- --repair <version>
```

## Aplicar UNA migración suelta sin push completo

```bash
# vía pg + DATABASE_URL de server/.env (pooler remoto)
node -e "/* script pg one-shot — ver historial de sesión */"
# y luego repair para registrarla:
npm run db:migrate -- --repair <version>
```

## Estado

`supabase migration list` / `db push --dry-run` deben decir
"Remote database is up to date". Si no, correr `npm run db:migrate:dry`
para ver el drift antes de tocar nada.
