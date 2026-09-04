import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://bcnlkieshcjseyyqnrwx.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false }
});

console.log('🔍 VERIFICANDO T21: Migraciones Críticas...\n');

async function verify() {
  let passed = 0;
  let failed = 0;

  // Test 1: Verificar devices_unified existe
  console.log('Test 1: Verificar tabla devices_unified...');
  const { data: table1, error: err1 } = await supabase
    .from('devices_unified')
    .select('id')
    .limit(1);
  
  if (!err1) {
    console.log('✅ PASS: devices_unified table exists\n');
    passed++;
  } else {
    console.log('❌ FAIL: devices_unified table not found\n');
    failed++;
  }

  // Test 2: Verificar verification_codes existe
  console.log('Test 2: Verificar tabla verification_codes...');
  const { data: table2, error: err2 } = await supabase
    .from('verification_codes')
    .select('id')
    .limit(1);
  
  if (!err2) {
    console.log('✅ PASS: verification_codes table exists\n');
    passed++;
  } else {
    console.log('⚠️ WARNING: verification_codes table not found (puede no estar en uso)\n');
  }

  // Test 3: Verificar audit_log existe
  console.log('Test 3: Verificar tabla audit_log...');
  const { data: table3, error: err3 } = await supabase
    .from('audit_log')
    .select('id')
    .limit(1);
  
  if (!err3) {
    console.log('✅ PASS: audit_log table exists\n');
    passed++;
  } else {
    console.log('❌ FAIL: audit_log table not found\n');
    failed++;
  }

  // Resumen
  console.log('═══════════════════════════════════════════');
  console.log(`RESULTADO T21: ${passed} tests passed, ${failed} failed`);
  console.log('═══════════════════════════════════════════\n');

  if (failed === 0) {
    console.log('✅✅✅ T21 PASSED: Critical migrations executed successfully');
    console.log('✅ You may now proceed with remaining audit tasks (T1-T30)\n');
    process.exit(0);
  } else {
    console.log('❌ T21 FAILED: Some critical migrations incomplete');
    console.log('❌ BLOCK: Cannot proceed with other audit tasks until resolved\n');
    process.exit(1);
  }
}

verify();
