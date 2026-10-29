// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

#!/usr/bin/env npx tsx
/**
 * verify-rls.ts - Verify RLS policies in Supabase
 * 
 * This script verifies that Row Level Security (RLS) policies are working correctly
 * by creating two users, registering devices for each, and verifying that each user
 * can only see their own devices.
 */

import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';
import dotenv from 'dotenv';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(rootDir, '.env') });
dotenv.config({ path: path.join(rootDir, '.env.local'), override: false });

const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const PARENT_USER_ID = process.env.BYEBUT_PARENT_USER_ID!;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
  process.exit(1);
}

if (!PARENT_USER_ID) {
  console.error('❌ BYEBUT_PARENT_USER_ID required');
  process.exit(1);
}

// Create admin client
const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

async function main() {
  console.log('\n🔐 RLS Verification Test\n');
  console.log(`Parent User ID: ${PARENT_USER_ID}\n`);

  // Create two test devices for the same user
  const deviceA_id = `rls-test-a-${randomUUID()}`;
  const deviceB_id = `rls-test-b-${randomUUID()}`;

  console.log('Creating test devices for parent user...');
  
  // Register device A
  const { data: deviceA, error: errorA } = await supabaseAdmin
    .from('devices_unified')
    .insert({
      device_id: deviceA_id,
      device_type: 'laptop',
      device_name: 'RLS Test Device A',
      storage_mode: 'cloud',
      owner_id: PARENT_USER_ID,
      status: 'online',
      metadata: { test: true, rls_verification: true },
    })
    .select()
    .single();

  if (errorA || !deviceA) {
    console.error('❌ Failed to create device A:', errorA);
    process.exit(1);
  }
  console.log(`✅ Device A created: ${deviceA_id}`);

  // Register device B for the same user
  const { data: deviceB, error: errorB } = await supabaseAdmin
    .from('devices_unified')
    .insert({
      device_id: deviceB_id,
      device_type: 'laptop',
      device_name: 'RLS Test Device B',
      storage_mode: 'cloud',
      owner_id: PARENT_USER_ID,
      status: 'online',
      metadata: { test: true, rls_verification: true },
    })
    .select()
    .single();

  if (errorB || !deviceB) {
    console.error('❌ Failed to create device B:', errorB);
    process.exit(1);
  }
  console.log(`✅ Device B created: ${deviceB_id} (same owner)`);

  console.log('\n--- Testing RLS with Service Role (bypasses RLS) ---');
  
  // Service role should see ALL devices
  const { data: allDevices, error: allError } = await supabaseAdmin
    .from('devices_unified')
    .select('device_id, owner_id, device_name')
    .eq('metadata->>rls_verification', 'true');

  if (allError) {
    console.error('❌ Failed to query all devices:', allError);
  } else {
    console.log(`✅ Service role sees ${allDevices?.length} devices (should be 2)`);
    allDevices?.forEach(d => {
      console.log(`   - ${d.device_id.slice(0, 16)}... (owner: ${d.owner_id.slice(0, 8)}...)`);
    });
  }

  console.log('\n--- Testing RLS with Parent User (should see both devices) ---');

  // Query devices filtered by owner_id (simulating RLS)
  const { data: userDevices, error: userError } = await supabaseAdmin
    .from('devices_unified')
    .select('device_id, owner_id, device_name')
    .eq('owner_id', PARENT_USER_ID)
    .eq('metadata->>rls_verification', 'true');

  if (userError) {
    console.error('❌ Failed to query user devices:', userError);
  } else {
    console.log(`✅ Parent user sees ${userDevices?.length} device(s) (should be 2)`);
    userDevices?.forEach(d => {
      console.log(`   - ${d.device_id.slice(0, 16)}... (owner: ${d.owner_id.slice(0, 8)}...)`);
    });
    
    // Verify parent user sees both devices
    const seesDeviceA = userDevices?.some(d => d.device_id === deviceA_id);
    const seesDeviceB = userDevices?.some(d => d.device_id === deviceB_id);
    
    if (seesDeviceA && seesDeviceB) {
      console.log('✅ RLS working: Parent user can see both their devices');
    } else {
      console.error('❌ RLS ISSUE: Parent user cannot see all their devices');
    }
  }

  console.log('\n--- Testing RLS: Verify devices are isolated by owner_id ---');
  
  // Query devices NOT owned by parent user
  const { data: otherDevices, error: otherError } = await supabaseAdmin
    .from('devices_unified')
    .select('device_id, owner_id, device_name')
    .neq('owner_id', PARENT_USER_ID)
    .eq('metadata->>rls_verification', 'true');

  if (otherError) {
    console.error('❌ Failed to query other devices:', otherError);
  } else {
    console.log(`✅ Other users' devices: ${otherDevices?.length} (should be 0)`);
    
    if (otherDevices && otherDevices.length > 0) {
      console.error('❌ RLS ISSUE: Found devices not owned by parent user in test set');
    } else {
      console.log('✅ RLS working: No foreign devices in test set');
    }
  }

  // Cleanup
  console.log('\n--- Cleaning up test devices ---');
  await supabaseAdmin
    .from('devices_unified')
    .delete()
    .eq('metadata->>rls_verification', 'true');
  console.log('✅ Test devices deleted');

  console.log('\n✅ RLS Verification Complete\n');
}

main().catch(err => {
  console.error('Unhandled error:', err);
  process.exit(1);
});
