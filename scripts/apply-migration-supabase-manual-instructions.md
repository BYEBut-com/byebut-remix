# 🚀 Instrucciones para Aplicar Migración Auth Profiles

## Opción 1: Supabase SQL Editor (MÁS RÁPIDO - 2 minutos)

1. **Ve al SQL Editor de Supabase:**
   https://app.supabase.com/project/bcnlkieshcjseyyqnrwx/sql

2. **Copia el SQL:**
   - Abre el archivo: `supabase/migrations/20261102000001_fix_auth_profiles_table.sql`
   - Copia todo el contenido (Ctrl+A, Ctrl+C)

3. **Pega y ejecuta:**
   - Pega el SQL en el SQL Editor
   - Haz clic en "Run" (o Ctrl+Enter)
   - Espera a que termine

4. **Verifica:**
   Ejecuta esta query en el SQL Editor:
   ```sql
   SELECT * FROM information_schema.tables WHERE table_name = 'profiles' AND table_schema = 'public';
   ```
   Deberías ver la tabla `profiles` listada.

## Opción 2: PowerShell Script (Requiere Database Password)

```powershell
cd "C:\Users\byebu\Desktop\ByeBut Remix"
.\scripts\apply-migration-supabase.ps1
```

El script te pedirá el password de la base de datos:

- Lo puedes encontrar en: https://app.supabase.com/project/bcnlkieshcjseyyqnrwx/settings/database
- O busca en Railway Variables si está configurado como `DATABASE_URL`

## Opción 3: Via Railway CLI (Si tienes Railway configurado)

```bash
railway login
railway link
railway exec "psql $DATABASE_URL" < supabase/migrations/20261102000001_fix_auth_profiles_table.sql
```

## ⚠️ NOTA IMPORTANTE

La migración es CRÍTICA para resolver el bloqueador de auth. Sin esta migración:

- ❌ Los usuarios NO pueden registrarse (error 500)
- ❌ El trigger `handle_new_user()` falla
- ❌ La tabla `public.profiles` no existe

Después de aplicar la migración, el auth debería funcionar correctamente.

## ✅ Verificación Post-Migración

Ejecuta estas queries en Supabase SQL Editor:

```sql
-- 1. Verificar tabla existe
SELECT * FROM information_schema.tables WHERE table_name = 'profiles' AND table_schema = 'public';

-- 2. Verificar trigger existe
SELECT * FROM information_schema.triggers WHERE trigger_name = 'on_auth_user_created';

-- 3. Verificar función existe
SELECT * FROM pg_proc WHERE proname = 'handle_new_user';

-- 4. Verificar RLS habilitado
SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename = 'profiles';
```

## 🧪 Test de Signup

Después de aplicar la migración, prueba el signup:

```bash
curl -X POST http://localhost:3002/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "TestPassword123!",
    "displayName": "Test User"
  }'
```

Luego verifica en Supabase SQL Editor:

```sql
SELECT * FROM public.profiles WHERE email = 'test@example.com';
```

Deberías ver el registro creado por el trigger.
