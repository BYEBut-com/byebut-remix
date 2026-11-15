// DEPRECATED (2026-11-15): script de la era pre-Supabase-CLI. Referencia SQL
// que vivían en supabase/_archive/ (borrado). Usar `supabase migration up`.
/**
 * ByeBut - Apply Legacy Drop & Compatibility Views Migration
 * 
 * Applies supabase/migrations/20260827000002_drop_legacy_tables.sql to Supabase Postgres.
 * Verifies that:
 * 1. Base tables devices, child_devices, smart_tv_devices are dropped
 * 2. Views public.devices, public.child_devices, public.smart_tv_devices are created
 * 3. verify_legacy_tables_dropped() returns is_clean = true
 */

const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const dbUrl = (process.env.DATABASE_URL || '').replace(/"/g, '');

if (!dbUrl) {
  console.error('❌ DATABASE_URL is required in .env');
  process.exit(1);
}

const pool = new Pool({
  connectionString: dbUrl,
  ssl: { rejectUnauthorized: false }
});

async function main() {
  const client = await pool.connect();
  
  try {
    console.log('====================================================');
    console.log('APLICANDO MIGRACIÓN P0-4: DROP LEGACY TABLES & VIEWS');
    console.log('====================================================\n');

    const migrationPath = path.join(__dirname, '..', 'supabase', '_archive', 'temp_disabled', '.temp_migration_backup', '20260827000002_drop_legacy_tables.sql');
    const sql = fs.readFileSync(migrationPath, 'utf8');

    console.log(`📄 Leyendo archivo: ${migrationPath}`);
    console.log('🚀 Ejecutando script SQL en Postgres Supabase...');

    await client.query(sql);
    console.log('✅ Migración ejecutada con éxito.\n');

    console.log('🔍 Ejecutando verificación canónica verify_legacy_tables_dropped()...');
    const verifyRes = await client.query('SELECT * FROM public.verify_legacy_tables_dropped();');
    console.log('📊 Resultado de verificación:', verifyRes.rows[0]);

    if (verifyRes.rows[0].is_clean) {
      console.log('\n🎉 Base de datos limpia y conforme al 100%.');
    } else {
      console.warn('\n⚠️ Advertencia: aún quedan tablas legacy:', verifyRes.rows[0].remaining_tables);
    }

    // Verify views exist and are queryable
    console.log('\n🔍 Probando SELECT sobre vistas de compatibilidad:');
    const devView = await client.query('SELECT COUNT(*) FROM public.devices;');
    console.log(`  - public.devices: ${devView.rows[0].count} registros encontrados`);

    const childView = await client.query('SELECT COUNT(*) FROM public.child_devices;');
    console.log(`  - public.child_devices: ${childView.rows[0].count} registros encontrados`);

    const tvView = await client.query('SELECT COUNT(*) FROM public.smart_tv_devices;');
    console.log(`  - public.smart_tv_devices: ${tvView.rows[0].count} registros encontrados`);

    console.log('\n✅ Todas las vistas de compatibilidad funcionan correctamente.');

  } catch (err) {
    console.error('❌ Error aplicando migración:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(console.error);
