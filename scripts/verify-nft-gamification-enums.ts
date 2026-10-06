// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Verification Script: NFT & Gamification Tables ENUMs
 * 
 * This script verifies that all ENUMs created in migration 20260901000004
 * are properly defined and can be queried.
 * 
 * Task: 1.4 Create NFT and gamification tables
 * Verification: Check all enums with `SELECT enum_range(NULL::nft_type)`
 */

import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

interface EnumTestResult {
  enumName: string;
  values: string[];
  success: boolean;
  error?: string;
}

async function verifyEnum(enumName: string): Promise<EnumTestResult> {
  try {
    const { data, error } = await supabase.rpc('exec_sql', {
      sql: `SELECT enum_range(NULL::${enumName})`
    });

    if (error) {
      // Try alternative method using pg_catalog
      const { data: altData, error: altError } = await supabase.rpc('exec_sql', {
        sql: `
          SELECT enumlabel as value
          FROM pg_enum
          WHERE enumtypid = '${enumName}'::regtype
          ORDER BY enumsortorder
        `
      });

      if (altError) {
        return {
          enumName,
          values: [],
          success: false,
          error: altError.message
        };
      }

      return {
        enumName,
        values: altData.map((row: any) => row.value),
        success: true
      };
    }

    // Parse enum_range output (PostgreSQL array format)
    const rangeStr = data[0]?.enum_range || '';
    const values = rangeStr
      .replace(/[{}]/g, '')
      .split(',')
      .filter((v: string) => v.length > 0);

    return {
      enumName,
      values,
      success: true
    };
  } catch (error: any) {
    return {
      enumName,
      values: [],
      success: false,
      error: error.message
    };
  }
}

async function verifyTable(tableName: string): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from(tableName)
      .select('*')
      .limit(0);

    if (error) {
      console.error(`❌ Table ${tableName} verification failed:`, error.message);
      return false;
    }

    console.log(`✅ Table ${tableName} exists and is accessible`);
    return true;
  } catch (error: any) {
    console.error(`❌ Table ${tableName} verification error:`, error.message);
    return false;
  }
}

async function main() {
  console.log('🔍 Verifying NFT & Gamification Tables Migration...\n');

  // Define all ENUMs to verify
  const enumsToTest = [
    'nft_type',
    'nft_rarity',
    'nft_acquisition_type',
    'eco_transaction_type',
    'challenge_type',
    'challenge_goal_type',
    'challenge_status',
    'onboarding_method',
    'onboarding_status',
    'device_platform'
  ];

  const expectedValues: Record<string, string[]> = {
    nft_type: ['achievement_badge', 'premium_skin', 'power_up', 'carbon_credit'],
    nft_rarity: ['common', 'rare', 'epic', 'legendary'],
    nft_acquisition_type: ['earned', 'purchased', 'gifted', 'reward', 'airdrop'],
    eco_transaction_type: [
      'earned_carbon',
      'earned_challenge',
      'earned_achievement',
      'spent_nft',
      'spent_power_up',
      'spent_offset',
      'gifted',
      'admin_adjustment'
    ],
    challenge_type: ['daily', 'weekly', 'monthly', 'special_event'],
    challenge_goal_type: ['screen_time_reduction', 'co2_saved', 'device_usage', 'app_blocking'],
    challenge_status: ['active', 'completed', 'expired', 'cancelled'],
    onboarding_method: ['qr_code', 'pin_code', 'deep_link', 'manual'],
    onboarding_status: ['pending', 'active', 'completed', 'expired', 'cancelled'],
    device_platform: ['windows', 'macos', 'linux', 'ios', 'android', 'smart_tv']
  };

  console.log('📋 Testing ENUMs:\n');

  let allEnumsValid = true;

  for (const enumName of enumsToTest) {
    const result = await verifyEnum(enumName);

    if (result.success) {
      console.log(`✅ ${enumName}:`);
      console.log(`   Values: [${result.values.join(', ')}]`);

      // Verify expected values match
      const expected = expectedValues[enumName];
      const matches = expected.every(v => result.values.includes(v));

      if (!matches) {
        console.log(`   ⚠️  Warning: Some expected values missing`);
        console.log(`   Expected: [${expected.join(', ')}]`);
        allEnumsValid = false;
      }
    } else {
      console.error(`❌ ${enumName}: ${result.error}`);
      allEnumsValid = false;
    }

    console.log('');
  }

  // Verify tables exist
  console.log('\n📋 Testing Tables:\n');

  const tablesToTest = [
    'nft_collection',
    'eco_points_transactions',
    'family_challenges',
    'onboarding_sessions'
  ];

  let allTablesValid = true;

  for (const tableName of tablesToTest) {
    const tableExists = await verifyTable(tableName);
    if (!tableExists) {
      allTablesValid = false;
    }
  }

  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('📊 VERIFICATION SUMMARY\n');

  if (allEnumsValid && allTablesValid) {
    console.log('✅ All ENUMs and tables verified successfully');
    console.log('✅ Migration 20260901000004_nft_gamification_tables.sql completed');
    process.exit(0);
  } else {
    if (!allEnumsValid) {
      console.error('❌ Some ENUMs failed verification');
    }
    if (!allTablesValid) {
      console.error('❌ Some tables failed verification');
    }
    console.error('\n⚠️  Please check the migration file and apply it to Supabase');
    process.exit(1);
  }
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
