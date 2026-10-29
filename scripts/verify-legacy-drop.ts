// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * ByeBut - Legacy Tables Drop & Compatibility Views Verification Script
 *
 * Verifies that:
 * 1. Legacy base tables (devices, child_devices, smart_tv_devices) are dropped
 * 2. Compatibility views exist and query devices_unified correctly
 * 3. PostgreSQL function verify_legacy_tables_dropped() returns is_clean = true
 * 4. devices_unified table is healthy and operational
 *
 * Usage:
 *   node --import tsx scripts/verify-legacy-drop.ts
 */

import { supabaseAdmin } from '../server/services/supabaseClient.js';

interface CheckResult {
  name: string;
  passed: boolean;
  details?: any;
  error?: string;
}

const results: CheckResult[] = [];

function recordResult(name: string, passed: boolean, details?: any, error?: string) {
  results.push({ name, passed, details, error });
  const icon = passed ? '✅' : '❌';
  console.log(`${icon} ${name}`);
  if (details && passed) {
    console.log(`   └─ Details: ${JSON.stringify(details)}`);
  }
  if (error) {
    console.log(`   └─ Error: ${error}`);
  }
}

async function runVerification() {
  console.log('');
  console.log('╔════════════════════════════════════════════════════════════════════════╗');
  console.log('║       ByeBut Legacy Drop & Compatibility Views Verification            ║');
  console.log('║       Validating devices_unified consolidation & schema safety         ║');
  console.log('╚════════════════════════════════════════════════════════════════════════╝');
  console.log('');

  try {
    // 1. Verify devices_unified table accessibility
    console.log('📋 1. Checking devices_unified table:');
    const { data: unifiedData, error: unifiedError } = await supabaseAdmin
      .from('devices_unified')
      .select('id, device_id, device_type, storage_mode, status')
      .limit(5);

    if (unifiedError) {
      recordResult('devices_unified accessible', false, null, unifiedError.message);
    } else {
      recordResult('devices_unified accessible', true, { sampleCount: unifiedData?.length ?? 0 });
    }

    // 2. Verify legacy views read compatibility
    console.log('\n📋 2. Checking Legacy Compatibility Views:');

    // 2a. View 'devices'
    const { data: devicesViewData, error: devicesViewError } = await supabaseAdmin
      .from('devices')
      .select('id, device_id, name, platform, status')
      .limit(5);

    if (devicesViewError) {
      recordResult("Compatibility View: 'devices'", false, null, devicesViewError.message);
    } else {
      recordResult("Compatibility View: 'devices'", true, {
        rowsFound: devicesViewData?.length ?? 0,
      });
    }

    // 2b. View 'child_devices'
    const { data: childViewData, error: childViewError } = await supabaseAdmin
      .from('child_devices')
      .select('id, device_id, device_name, device_type, status')
      .limit(5);

    if (childViewError) {
      recordResult("Compatibility View: 'child_devices'", false, null, childViewError.message);
    } else {
      recordResult("Compatibility View: 'child_devices'", true, {
        rowsFound: childViewData?.length ?? 0,
      });
    }

    // 2c. View 'smart_tv_devices'
    const { data: tvViewData, error: tvViewError } = await supabaseAdmin
      .from('smart_tv_devices')
      .select('id, device_id, device_name, device_type, status')
      .limit(5);

    if (tvViewError) {
      recordResult("Compatibility View: 'smart_tv_devices'", false, null, tvViewError.message);
    } else {
      recordResult("Compatibility View: 'smart_tv_devices'", true, {
        rowsFound: tvViewData?.length ?? 0,
      });
    }

    // 3. Verify RPC function verify_legacy_tables_dropped if deployed
    console.log('\n📋 3. Checking verify_legacy_tables_dropped() RPC:');
    const { data: rpcData, error: rpcError } = await supabaseAdmin.rpc(
      'verify_legacy_tables_dropped'
    );

    if (rpcError) {
      // If RPC is not deployed yet in this environment, report note
      recordResult('RPC verify_legacy_tables_dropped()', false, null, rpcError.message);
    } else {
      const isClean = Array.isArray(rpcData) ? rpcData[0]?.is_clean : (rpcData as any)?.is_clean;
      recordResult('RPC verify_legacy_tables_dropped()', isClean === true, rpcData);
    }
  } catch (err: any) {
    console.error('Unexpected error during verification:', err);
    recordResult('Verification runner', false, null, err.message);
  }

  console.log('');
  console.log('╔════════════════════════════════════════════════════════════════════════╗');
  console.log('║                          SUMMARY                                       ║');
  console.log('╚════════════════════════════════════════════════════════════════════════╝');
  const total = results.length;
  const passed = results.filter((r) => r.passed).length;
  const failed = total - passed;
  console.log(`   Total Checks: ${total} | Passed: ${passed} | Failed: ${failed}`);
  console.log('');

  if (failed > 0) {
    console.log('⚠️ Some checks failed. Review details above.');
  } else {
    console.log('🎉 All schema and compatibility checks PASSED!');
  }
}

runVerification().catch(console.error);
