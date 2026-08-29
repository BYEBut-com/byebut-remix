/**
 * Simple Testing Script for P1.2 Carbon Double-Spending Prevention
 * Uses direct SQL queries via Supabase client
 */

import { createClient } from '@supabase/supabase-js';

// Usar las credenciales del proyecto que me diste en el comando psql
const SUPABASE_URL = 'https://bcnlkieshcjseyyqnrwx.supabase.co';
const SUPABASE_SERVICE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJjbmxraWVzaGNqc2V5eXFucnd4Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NDY4OTA4NSwiZXhwIjoyMTAwMjY1MDg1fQ.SDHo14GRiDBiSqsg_6VuIkccE9nZY2TT4ig3Xc_QF0A';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

async function runTests() {
  console.log('=====================================================');
  console.log('TESTING P1.2 CARBON DOUBLE-SPENDING PREVENTION');
  console.log('=====================================================');
  
  try {
    // TEST 1: Verificar si la migración se aplicó buscando nuevas columnas
    console.log('\n🔍 TEST 1: Verificar si migración P1.2 fue aplicada');
    
    // Intentar seleccionar una de las nuevas columnas
    const { data: testData, error: testError } = await supabase
      .from('carbon_purchases')
      .select('idempotency_key, reference_id')
      .limit(1);
    
    if (testError) {
      console.log('❌ Migración P1.2 NO aplicada o error:', testError.message);
      console.log('   Esto indica que las columnas nuevas no existen');
    } else {
      console.log('✅ Migración P1.2 parece estar aplicada (columnas nuevas accesibles)');
    }

    // TEST 2: Verificar si carbon_ledger existe
    console.log('\n🔍 TEST 2: Verificar carbon_ledger existe');
    const { data: ledgerData, error: ledgerError } = await supabase
      .from('carbon_ledger')
      .select('*')
      .limit(1);
    
    if (ledgerError) {
      console.log('❌ carbon_ledger NO existe:', ledgerError.message);
    } else {
      console.log('✅ carbon_ledger existe y es accesible');
    }

    // TEST 3: Verificar si calculate_carbon_balance funciona
    console.log('\n🔍 TEST 3: Verificar función calculate_carbon_balance');
    const { data: balanceData, error: balanceError } = await supabase
      .rpc('calculate_carbon_balance', { p_organization_id: null });
    
    if (balanceError) {
      console.log('❌ calculate_carbon_balance() NO existe o error:', balanceError.message);
    } else {
      console.log('✅ calculate_carbon_balance() existe y funciona');
    }

    // TEST 4: Verificar tablas base de carbono
    console.log('\n🔍 TEST 4: Verificar tablas base de carbono');
    
    const { data: purchasesData, error: purchasesError } = await supabase
      .from('carbon_purchases')
      .select('*')
      .limit(1);
    
    if (purchasesError) {
      console.log('❌ carbon_purchases NO accesible:', purchasesError.message);
    } else {
      console.log('✅ carbon_purchases existe y es accesible');
    }

    const { data: creditsData, error: creditsError } = await supabase
      .from('carbon_credits')
      .select('*')
      .limit(1);
    
    if (creditsError) {
      console.log('❌ carbon_credits NO accesible:', creditsError.message);
    } else {
      console.log('✅ carbon_credits existe y es accesible');
    }

    console.log('\n=====================================================');
    console.log('TESTING COMPLETED');
    console.log('=====================================================');
    console.log('\n📝 RESULTADO:');
    console.log('Para ejecutar la migración completa, usa Supabase CLI:');
    console.log('supabase db push');
    console.log('O ejecuta el SQL directamente en el editor de Supabase');
    
  } catch (error) {
    console.error('❌ Error general en testing:', error.message);
  }
}

runTests();