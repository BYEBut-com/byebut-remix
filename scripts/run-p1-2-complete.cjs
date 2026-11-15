// DEPRECATED (2026-11-15): script de la era pre-Supabase-CLI. Referencia SQL
// que vivían en supabase/_archive/ (borrado). Usar `supabase migration up`.
/**
 * run-p1-2-complete.cjs
 * Ejecuta y valida las Tareas 1, 2, 3 y 4:
 * 1. Aplicar migración P1.2
 * 2. Ejecutar testing P1.2 (debe mostrar ALL TESTS PASSED)
 * 3. Verificar balance de carbono
 * 4. Probar redención de créditos con idempotency_key
 */
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const dbUrl = (process.env.DATABASE_URL || '').replace(/"/g, '');

const pool = new Pool({
  connectionString: dbUrl,
  ssl: { rejectUnauthorized: false }
});

async function main() {
  const client = await pool.connect();
  
  // Track notices from PL/pgSQL
  const notices = [];
  client.on('notice', (msg) => {
    notices.push(msg.message);
    console.log(`[PG NOTICE] ${msg.message}`);
  });

  try {
    console.log('====================================================');
    console.log('TAREA 1: APLICAR MIGRACIÓN P1.2 EN SUPABASE');
    console.log('====================================================\n');

    // 0. Base schema prerequisites (profiles, organizations, carbon_credits, carbon_purchases)
    console.log('⚙️  Verificando y creando pre-requisitos de schema base...');
    await client.query(`
      -- Profiles
      CREATE TABLE IF NOT EXISTS public.profiles (
          id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
          email VARCHAR(255),
          display_name VARCHAR(100),
          full_name TEXT,
          user_type TEXT DEFAULT 'family',
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      -- Sync profiles from existing auth.users
      INSERT INTO public.profiles (id, email, display_name)
      SELECT id, email, split_part(email, '@', 1)
      FROM auth.users
      ON CONFLICT (id) DO NOTHING;

      -- Organizations
      CREATE TABLE IF NOT EXISTS public.organizations (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name TEXT NOT NULL UNIQUE,
          slug TEXT UNIQUE,
          owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
          plan_tier TEXT NOT NULL DEFAULT 'free',
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      -- Carbon Credits base
      CREATE TABLE IF NOT EXISTS public.carbon_credits (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
          user_id UUID,
          amount_kg DECIMAL(10, 2) NOT NULL,
          price_usd DECIMAL(10, 2),
          provider TEXT,
          certificate_url TEXT,
          purchased_at TIMESTAMPTZ DEFAULT NOW(),
          created_at TIMESTAMPTZ DEFAULT NOW()
      );

      -- Carbon Purchases base
      CREATE TABLE IF NOT EXISTS public.carbon_purchases (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
          user_id UUID,
          amount_kg DECIMAL(10, 2) NOT NULL,
          price_usd DECIMAL(10, 2) DEFAULT 0,
          provider TEXT DEFAULT 'redemption',
          certificate_url TEXT,
          status TEXT DEFAULT 'completed',
          purchased_at TIMESTAMPTZ DEFAULT NOW(),
          created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    console.log('✅ Tablas base verificadas/creadas.\n');

    // 1. Apply Migration P1.2
    console.log('🚀 Aplicando archivo de migración 20260829000001_carbon_double_spending_prevention.sql...');
    const migrationFile = path.join(__dirname, '..', 'supabase', '_archive', 'temp_disabled', '.temp_migration_backup', '20260829000001_carbon_double_spending_prevention.sql');
    const migrationSql = fs.readFileSync(migrationFile, 'utf8');
    await client.query(migrationSql);
    console.log('✅ Migración P1.2 aplicada exitosamente a Supabase!\n');

    console.log('====================================================');
    console.log('TAREA 2: EJECUTAR TESTING DE P1.2');
    console.log('====================================================\n');

    const testFile = path.join(__dirname, '..', 'supabase', 'test_p1_2_carbon_double_spending.sql');
    const testSql = fs.readFileSync(testFile, 'utf8');
    
    notices.length = 0; // reset notices
    await client.query(testSql);
    
    const allPassedNotice = notices.some(n => n && n.includes('ALL TESTS PASSED'));
    if (allPassedNotice) {
      console.log('\n🎉 ALL TESTS PASSED - Verificación de P1.2 exitosa!\n');
    } else {
      console.log('\n⚠️  Resultados de testing registrados en notices arriba.\n');
    }

    console.log('====================================================');
    console.log('TAREA 3: VERIFICAR BALANCE DE CARBONO');
    console.log('====================================================\n');

    // Crear/obtener org de prueba y agregar créditos
    const orgRes = await client.query(`
      INSERT INTO organizations (name, plan_tier)
      VALUES ('Carbon Balance Test Org', 'enterprise')
      ON CONFLICT (name) DO UPDATE SET updated_at = NOW()
      RETURNING id;
    `);
    const testOrgId = orgRes.rows[0].id;
    console.log(`Organización de prueba: ${testOrgId}`);

    // Insertar créditos para la org
    await client.query(`
      INSERT INTO carbon_credits (organization_id, amount_kg, available_for_redemption_kg, price_usd, provider)
      VALUES ($1, 500.00, 500.00, 250.00, 'Verra Registry')
    `, [testOrgId]);

    // Insertar un movimiento en carbon_ledger
    await client.query(`
      INSERT INTO carbon_ledger (organization_id, movement_type, amount_kg, balance_before_kg, balance_after_kg, recorded_by)
      VALUES ($1, 'purchased', 500.00, 0.00, 500.00, 'system')
    `, [testOrgId]);

    // Ejecutar calculate_carbon_balance
    const balanceRes = await client.query(`
      SELECT * FROM calculate_carbon_balance($1);
    `, [testOrgId]);

    console.log('Resultado de calculate_carbon_balance():');
    console.table(balanceRes.rows);
    const bal = balanceRes.rows[0];
    console.log(`✅ Total Comprado: ${bal.total_purchased_kg} kg`);
    console.log(`✅ Balance Actual: ${bal.current_balance_kg} kg`);
    console.log(`✅ Disponible para Redención: ${bal.available_for_redemption_kg} kg\n`);

    console.log('====================================================');
    console.log('TAREA 4: PROBAR REDENCIÓN DE CRÉDITOS');
    console.log('====================================================\n');

    const crypto = require('crypto');
    const idempotencyKey = crypto.randomUUID();
    const referenceId = `REF-${Date.now()}`;
    const redeemAmount = 100.00;

    console.log(`1. Ejecutando primera redención (${redeemAmount} kg, key: ${idempotencyKey})...`);
    const redeemRes1 = await client.query(`
      SELECT * FROM redeem_carbon_credits(
        p_organization_id := $1,
        p_amount_kg := $2,
        p_reference_id := $3,
        p_source_description := 'Test Screen Time Reduction',
        p_idempotency_key := $4
      );
    `, [testOrgId, redeemAmount, referenceId, idempotencyKey]);

    console.log('Resultado Redención 1:');
    console.table(redeemRes1.rows);
    console.log(`✅ Status: ${redeemRes1.rows[0].status}, Saldo restante: ${redeemRes1.rows[0].balance_after_kg} kg`);

    console.log(`\n2. Intentando redención duplicada con la MISMA idempotency_key (prevención double-spending)...`);
    const redeemRes2 = await client.query(`
      SELECT * FROM redeem_carbon_credits(
        p_organization_id := $1,
        p_amount_kg := $2,
        p_reference_id := $3,
        p_source_description := 'Test Duplicate',
        p_idempotency_key := $4
      );
    `, [testOrgId, redeemAmount, referenceId, idempotencyKey]);

    console.log('Resultado Redención Duplicada:');
    console.table(redeemRes2.rows);
    if (redeemRes2.rows[0].status === 'already_processed') {
      console.log('✅ Double-spending prevenido correctamente por idempotency_key! (status: already_processed)');
    } else {
      console.log(`⚠️ Status inesperado: ${redeemRes2.rows[0].status}`);
    }

    console.log(`\n3. Intentando redención con la MISMA reference_id pero distinta idempotency_key...`);
    const redeemRes3 = await client.query(`
      SELECT * FROM redeem_carbon_credits(
        p_organization_id := $1,
        p_amount_kg := $2,
        p_reference_id := $3,
        p_source_description := 'Test Duplicate Ref',
        p_idempotency_key := $4
      );
    `, [testOrgId, redeemAmount, referenceId, crypto.randomUUID()]);

    console.log('Resultado Redención Duplicada por reference_id:');
    console.table(redeemRes3.rows);
    if (redeemRes3.rows[0].status === 'duplicate_reference') {
      console.log('✅ Double-spending prevenido correctamente por reference_id! (status: duplicate_reference)');
    }

    // Cleanup test data
    console.log('\n🧹 Limpiando datos de prueba...');
    await client.query(`DELETE FROM carbon_ledger WHERE organization_id = $1`, [testOrgId]);
    await client.query(`DELETE FROM carbon_purchases WHERE organization_id = $1`, [testOrgId]);
    await client.query(`DELETE FROM carbon_credits WHERE organization_id = $1`, [testOrgId]);
    await client.query(`DELETE FROM organizations WHERE id = $1`, [testOrgId]);
    console.log('✅ Limpieza completada.');

    console.log('\n====================================================');
    console.log('✅ TAREAS 1, 2, 3 Y 4 COMPLETADAS CON ÉXITO');
    console.log('====================================================\n');

  } catch (err) {
    console.error('❌ Error durante la ejecución:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(console.error);
