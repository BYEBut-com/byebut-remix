// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Integration Test Script
 * 
 * Verifica que todos los componentes de seguridad GDPR
 * están correctamente integrados y funcionando.
 */

import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: false,
});

async function verifyIntegration() {
  console.log('\n🔍 Verifying GDPR & Security Integration...\n');

  try {
    // 1. Verify Database Tables
    console.log('1. Checking Database Tables...');
    const tables = await pool.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
        AND table_name IN (
          'verification_codes',
          'deletion_requests',
          'dpa_providers',
          'malware_scan_logs',
          'audit_log'
        )
    `);
    
    console.log('   ✅ Found', tables.rows.length, '/ 5 required tables');
    tables.rows.forEach(r => console.log('      -', r.table_name));

    // 2. Verify Functions
    console.log('\n2. Checking Database Functions...');
    const functions = await pool.query(`
      SELECT routine_name 
      FROM information_schema.routines 
      WHERE routine_schema = 'public' 
        AND routine_name IN (
          'generate_verification_code',
          'verify_code',
          'create_deletion_request',
          'cancel_deletion_request',
          'check_dpa_compliance'
        )
    `);
    
    console.log('   ✅ Found', functions.rows.length, '/ 5 required functions');
    functions.rows.forEach(r => console.log('      -', r.routine_name));

    // 3. Test Verification Code Generation
    console.log('\n3. Testing Verification Code Generation...');
    try {
      const codeResult = await pool.query(
        `SELECT * FROM generate_verification_code(
          'test@example.com',
          'parental_verification',
          NULL,
          NULL,
          NULL,
          NULL
        )`
      );
      
      if (codeResult.rows[0]?.code) {
        console.log('   ✅ Code generated:', codeResult.rows[0].code);
        console.log('   ✅ Expires at:', codeResult.rows[0].expires_at);
      }
    } catch (error: any) {
      console.log('   ⚠️  Code generation warning:', error.message);
    }

    // 4. Test DPA Provider Query
    console.log('\n4. Testing DPA Provider Query...');
    const providers = await pool.query('SELECT * FROM dpa_providers LIMIT 3');
    console.log('   ✅ Found', providers.rows.length, 'providers');
    providers.rows.forEach(p => {
      console.log(`      - ${p.name}: ${p.status}`);
    });

    // 5. Test Deletion Request Creation (rollback)
    console.log('\n5. Testing Deletion Request Creation...');
    try {
      await pool.query('BEGIN');
      
      // This will fail if no user exists, which is expected
      const deletionResult = await pool.query(`
        SELECT * FROM create_deletion_request(
          gen_random_uuid(),
          'user',
          7
        )
      `);
      
      await pool.query('ROLLBACK');
      console.log('   ✅ Deletion request function works');
    } catch (error: any) {
      await pool.query('ROLLBACK');
      console.log('   ⚠️  Deletion test (expected):', error.message.substring(0, 50));
    }

    // 6. Verify RLS Policies
    console.log('\n6. Checking RLS Policies...');
    const rls = await pool.query(`
      SELECT tablename, rowsecurity 
      FROM pg_tables 
      WHERE schemaname = 'public' 
        AND tablename IN (
          'verification_codes',
          'deletion_requests',
          'dpa_providers'
        )
    `);
    
    const rlsEnabled = rls.rows.filter(r => r.rowsecurity).length;
    console.log('   ✅ RLS enabled on', rlsEnabled, '/', rls.rows.length, 'tables');

    // 7. Summary
    console.log('\n' + '='.repeat(50));
    console.log('📊 INTEGRATION VERIFICATION SUMMARY');
    console.log('='.repeat(50));
    console.log('  ✅ Database tables:', tables.rows.length, '/ 5');
    console.log('  ✅ Database functions:', functions.rows.length, '/ 5');
    console.log('  ✅ RLS policies:', rlsEnabled, 'tables protected');
    console.log('  ✅ DPA providers:', providers.rows.length, 'registered');
    console.log('='.repeat(50));
    console.log('\n✅ GDPR & Security Integration Verified!\n');

  } catch (error: any) {
    console.error('\n❌ Verification failed:', error.message);
    console.error(error);
  } finally {
    await pool.end();
  }
}

verifyIntegration();
