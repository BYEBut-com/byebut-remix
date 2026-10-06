import { Pool } from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from project root
dotenv.config({ path: path.join(__dirname, '..', '.env') });

// Parse DATABASE_URL or construct from individual components
const parseDatabaseUrl = () => {
  const databaseUrl = process.env.DATABASE_URL;

  if (databaseUrl) {
    return databaseUrl.replace('postgres://', 'postgresql://');
  }

  // Construct from individual environment variables
  const host = process.env.DB_HOST || 'localhost';
  const port = process.env.DB_PORT || '5432';
  const database = process.env.DB_NAME || 'byebut_db';
  const user = process.env.DB_USER || 'postgres';
  const password = process.env.DB_PASSWORD || 'postgres';

  return `postgresql://${user}:${password}@${host}:${port}/${database}`;
};

const pool = new Pool({
  connectionString: parseDatabaseUrl(),
  ssl:
    process.env.DB_SSL === 'false'
      ? false
      : {
          rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
        },
});

// DIAGNÓSTICO: Ver qué tablas existen y crear users si es necesario
async function diagnose() {
  console.log('\n=== DIAGNÓSTICO DE BASE DE DATOS ===\n');

  const tables = await pool.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name"
  );
  console.log('Tablas existentes en public:');
  if (tables.rows.length === 0) {
    console.log('  (ninguna)');
  } else {
    tables.rows.forEach((r) => console.log('  -', r.table_name));
  }

  const hasUsers = await pool.query(
    "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users')"
  );
  console.log('\nTabla `users` existe:', hasUsers.rows[0].exists);

  if (!hasUsers.rows[0].exists) {
    console.log('\nCreando tabla users...');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS public.users (
        id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
        email TEXT,
        display_name TEXT,
        user_type TEXT DEFAULT 'family',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        timezone TEXT DEFAULT 'UTC',
        language TEXT DEFAULT 'es',
        last_login_at TIMESTAMPTZ
      );
    `);
    console.log('Tabla users creada exitosamente');
  }

  const hasProfiles = await pool.query(
    "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'profiles')"
  );
  console.log('Tabla `profiles` existe:', hasProfiles.rows[0].exists);

  // Check trigger function
  const funcs = await pool.query(
    "SELECT proname FROM pg_proc WHERE proname LIKE '%handle%' AND pronamespace = 'public'::regnamespace"
  );
  console.log('Funciones handle_* en public:');
  if (funcs.rows.length === 0) {
    console.log('  (ninguna)');
  } else {
    funcs.rows.forEach((r) => console.log('  -', r.proname));
  }

  // Check devices
  const hasDevices = await pool.query(
    "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'devices')"
  );
  console.log('\nTabla `devices` existe:', hasDevices.rows[0].exists);

  console.log('\n=== DIAGNÓSTICO COMPLETADO ===\n');
}

async function runMigration(fileName) {
  const filePath = path.join(__dirname, fileName);
  const sql = fs.readFileSync(filePath, 'utf8');
  console.log(`Ejecutando ${fileName}...`);
  try {
    await pool.query(sql);
    console.log(`OK: ${fileName}`);
    return true;
  } catch (error) {
    console.error(`ERROR en ${fileName}:`, error.message);
    return false;
  }
}

async function applyCorrectTrigger() {
  console.log('\nAplicando trigger handle_new_user corregido...');

  // Primero dropear triggers y funciones existentes
  await pool.query('DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users');
  await pool.query('DROP FUNCTION IF EXISTS public.handle_unified_new_user');
  await pool.query('DROP FUNCTION IF EXISTS public.handle_new_user');

  // Crear función corregida que inserta en users
  await pool.query(`
    CREATE OR REPLACE FUNCTION public.handle_new_user()
    RETURNS TRIGGER
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = public
    AS $$
    DECLARE
      _display_name TEXT;
      _user_type    TEXT;
    BEGIN
      _display_name := COALESCE(
        NEW.raw_user_meta_data->>'full_name',
        NEW.raw_user_meta_data->>'display_name',
        NEW.raw_user_meta_data->>'displayName',
        split_part(NEW.email, '@', 1)
      );
      _user_type := COALESCE(
        NEW.raw_user_meta_data->>'user_type',
        NEW.raw_user_meta_data->>'userType',
        'family'
      );
      INSERT INTO public.users (id, email, display_name, user_type, created_at)
      VALUES (NEW.id, NEW.email, _display_name, _user_type, NOW())
      ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        display_name = COALESCE(EXCLUDED.display_name, users.display_name),
        user_type = COALESCE(EXCLUDED.user_type, users.user_type);
      RETURN NEW;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'handle_new_user failed for %: % - %', NEW.id, SQLSTATE, SQLERRM;
      RETURN NEW;
    END;
    $$;
  `);

  // Crear trigger
  await pool.query(`
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW
      EXECUTE FUNCTION public.handle_new_user();
  `);

  // Permisos
  await pool.query('GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role');
  await pool.query('GRANT INSERT ON public.users TO service_role');

  console.log('Trigger handle_new_user aplicado correctamente');
}

async function main() {
  console.log('🚀 Migraciones ByeBut - Fix Trigger SQL\n');

  // Paso 1: Diagnosticar estado actual
  await diagnose();

  // Paso 2: Ejecutar migración 026 - Force Robust Trigger (CRÍTICO para fixear error 500)
  console.log('\n=== EJECUTANDO MIGRACIÓN CRÍTICA 026 ===\n');
  const success026 = await runMigration('026_force_robust_trigger.sql');
  if (!success026) {
    console.error('❌ Migración 026 falló - el trigger sigue roto');
  } else {
    console.log('✅ Migración 026 aplicada - trigger robusto activo');
  }

  await pool.end();
  console.log('\n=== PROCESO COMPLETADO ===');
}

main().catch((err) => {
  console.error('FATAL:', err.message);
  pool.end().then(() => process.exit(1));
});
