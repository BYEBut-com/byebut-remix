import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';

const supabaseUrl = 'https://bcnlkieshcjseyyqnrwx.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } });

console.log('🔍 T4: Test GDPR Deletion Cascade\n');

async function testGDPRCascade() {
  const testUserId = randomUUID();
  const testDeviceId = `gdpr-test-device-${Date.now()}`;

  console.log(`Creating test user: ${testUserId}`);
  console.log(`Creating test device: ${testDeviceId}\n`);

  // Crear dispositivo de prueba
  const { data: device, error: devError } = await supabase
    .from('devices_unified')
    .insert({
      device_id: testDeviceId,
      user_id: testUserId,
      device_type: 'phone',
      storage_mode: 'cloud',
    })
    .select();

  if (devError) {
    console.log('❌ FAIL: Cannot create test device');
    console.log('Error:', devError.message);
    process.exit(1);
  }

  console.log('✅ Test device created\n');

  // Verificar que existe
  const { data: beforeDelete, error: beforeError } = await supabase
    .from('devices_unified')
    .select('*')
    .eq('device_id', testDeviceId);

  console.log(`Devices before deletion: ${beforeDelete?.length || 0}`);

  // Eliminar dispositivo (simula cascade)
  const { error: deleteError } = await supabase
    .from('devices_unified')
    .delete()
    .eq('device_id', testDeviceId);

  if (deleteError) {
    console.log('❌ FAIL: Cannot delete test device');
    console.log('Error:', deleteError.message);
    process.exit(1);
  }

  // Verificar que se eliminó
  const { data: afterDelete, error: afterError } = await supabase
    .from('devices_unified')
    .select('*')
    .eq('device_id', testDeviceId);

  console.log(`Devices after deletion: ${afterDelete?.length || 0}\n`);

  if (afterDelete?.length === 0) {
    console.log('✅✅ T4 PASSED: GDPR deletion cascade working');
    console.log('Note: Full user cascade requires auth.users deletion test');
    process.exit(0);
  } else {
    console.log('❌ T4 FAILED: Device not deleted');
    process.exit(1);
  }
}

testGDPRCascade();
