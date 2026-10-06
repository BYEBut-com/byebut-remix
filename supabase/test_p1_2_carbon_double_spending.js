/**
 * Testing Script for P1.2 Carbon Double-Spending Prevention
 * Uses Supabase client to execute testing queries
 */

const { createClient } = require('@supabase/supabase-js');

// Usar las credenciales del proyecto que me diste en el comando psql
const SUPABASE_URL = 'https://bcnlkieshcjseyyqnrwx.supabase.co';
const SUPABASE_SERVICE_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJjbmxraWVzaGNqc2V5eXFucnd4Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NDY4OTA4NSwiZXhwIjoyMTAwMjY1MDg1fQ.SDHo14GRiDBiSqsg_6VuIkccE9nZY2TT4ig3Xc_QF0A';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

async function runTests() {
  console.log('=====================================================');
  console.log('TESTING P1.2 CARBON DOUBLE-SPENDING PREVENTION');
  console.log('=====================================================');

  try {
    // TEST 1: Verificar columnas nuevas en carbon_purchases
    console.log('\n🔍 TEST 1: Verificar columnas nuevas en carbon_purchases');
    const { data: columnsData, error: columnsError } = await supabase.rpc('get_table_columns', {
      table_name: 'carbon_purchases',
    });

    if (columnsError) {
      console.log('❌ Error al obtener columnas:', columnsError.message);
    } else {
      const columns = columnsData || [];
      const hasIdempotencyKey = columns.some((c) => c.column_name === 'idempotency_key');
      const hasReferenceId = columns.some((c) => c.column_name === 'reference_id');

      console.log(
        hasIdempotencyKey
          ? '✅ carbon_purchases.idempotency_key existe'
          : '❌ carbon_purchases.idempotency_key NO existe'
      );
      console.log(
        hasReferenceId
          ? '✅ carbon_purchases.reference_id existe'
          : '❌ carbon_purchases.reference_id NO existe'
      );
    }

    // TEST 2: Verificar columnas nuevas en carbon_credits
    console.log('\n🔍 TEST 2: Verificar columnas nuevas en carbon_credits');
    const { data: creditsColumnsData, error: creditsColumnsError } = await supabase.rpc(
      'get_table_columns',
      { table_name: 'carbon_credits' }
    );

    if (creditsColumnsError) {
      console.log('❌ Error al obtener columnas:', creditsColumnsError.message);
    } else {
      const columns = creditsColumnsData || [];
      const hasAvailable = columns.some((c) => c.column_name === 'available_for_redemption_kg');
      const hasReserved = columns.some((c) => c.column_name === 'reserved_kg');

      console.log(
        hasAvailable
          ? '✅ carbon_credits.available_for_redemption_kg existe'
          : '❌ carbon_credits.available_for_redemption_kg NO existe'
      );
      console.log(
        hasReserved
          ? '✅ carbon_credits.reserved_kg existe'
          : '❌ carbon_credits.reserved_kg NO existe'
      );
    }

    // TEST 3: Verificar carbon_ledger existe
    console.log('\n🔍 TEST 3: Verificar carbon_ledger existe');
    const { data: ledgerData, error: ledgerError } = await supabase
      .from('carbon_ledger')
      .select('*')
      .limit(1);

    if (ledgerError) {
      console.log('❌ carbon_ledger NO existe o no es accesible:', ledgerError.message);
    } else {
      console.log('✅ carbon_ledger existe y es accesible');
    }

    // TEST 4: Verificar funciones existen
    console.log('\n🔍 TEST 4: Verificar funciones existen');

    const functions = [
      'calculate_carbon_balance',
      'redeem_carbon_credits',
      'validate_carbon_purchase',
    ];

    for (const funcName of functions) {
      try {
        const { error } = await supabase.rpc('test_function_exists', { function_name: funcName });
        if (error) {
          console.log(`❌ ${funcName}() NO existe`);
        } else {
          console.log(`✅ ${funcName}() existe`);
        }
      } catch (e) {
        console.log(`❌ ${funcName}() NO existe (exception)`);
      }
    }

    // TEST 5: Verificar constraints
    console.log('\n🔍 TEST 5: Verificar constraints');
    const { data: constraintsData, error: constraintsError } = await supabase.rpc(
      'get_table_constraints',
      { table_name: 'carbon_purchases' }
    );

    if (constraintsError) {
      console.log('❌ Error al obtener constraints:', constraintsError.message);
    } else {
      const constraints = constraintsData || [];
      const hasUniqueConstraint = constraints.some(
        (c) => c.constraint_name === 'unique_carbon_purchase_reference'
      );
      console.log(
        hasUniqueConstraint
          ? '✅ unique_carbon_purchase_reference constraint existe'
          : '❌ unique_carbon_purchase_reference constraint NO existe'
      );
    }

    console.log('\n=====================================================');
    console.log('TESTING COMPLETED');
    console.log('=====================================================');
  } catch (error) {
    console.error('❌ Error general en testing:', error.message);
  }
}

runTests();
