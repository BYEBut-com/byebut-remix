# Instrucciones para Fix Auth Profiles Table

## Problema

El trigger `handle_new_user()` falla con error 500 porque la tabla `public.profiles` no existe en Supabase producción.

## Solución

Se creó la migración `20261102000001_fix_auth_profiles_table.sql` que:

1. Crea la tabla `public.profiles`
2. Crea el trigger `handle_new_user()` robusto con EXCEPTION handling
3. Configura RLS policies
4. Configura índices y permisos

## Opción 1: Aplicar manualmente vía Supabase Dashboard (RECOMENDADO)

1. Ve a https://app.supabase.com/project/bcnlkieshcjseyyqnrwx/sql
2. Copia el contenido del archivo: `supabase/migrations/20261102000001_fix_auth_profiles_table.sql`
3. Pega el SQL en el SQL Editor
4. Haz clic en "Run" para ejecutar
5. Verifica que no haya errores

## Opción 2: Aplicar vía Railway CLI (si DATABASE_URL está configurado)

```bash
# 1. Conecta a Railway
railway login
railway link

# 2. Ejecuta el SQL directamente
railway exec "psql $DATABASE_URL" < supabase/migrations/20261102000001_fix_auth_profiles_table.sql
```

## Opción 3: Aplicar via script con DATABASE_URL correcto

1. Configura DATABASE_URL en Railway:
   - Railway Dashboard → Variables
   - Formato: `postgresql://postgres.[PROJECT_REF]:[DB_PASSWORD]@aws-0-sa-east-1.pooler.supabase.com:5432/postgres`

2. Ejecuta el script:

```bash
node --import tsx server/scripts/applyProfilesMigration.ts
```

## Verificación

Después de aplicar la migración, verifica:

1. Tabla existe:

```sql
SELECT * FROM information_schema.tables WHERE table_name = 'profiles' AND table_schema = 'public';
```

2. Trigger existe:

```sql
SELECT * FROM information_schema.triggers WHERE trigger_name = 'on_auth_user_created';
```

3. Función existe:

```sql
SELECT * FROM pg_proc WHERE proname = 'handle_new_user';
```

4. Prueba de signup:
   - Intenta registrar un nuevo usuario en `/api/auth/signup`
   - Verifica que se cree el registro en `public.profiles`

## Solución de problemas

Si el script falla con ECONNREFUSED, significa que no hay DATABASE_URL configurado para producción. En ese caso, usa la Opción 1 (Supabase Dashboard) que es la más directa y segura.
