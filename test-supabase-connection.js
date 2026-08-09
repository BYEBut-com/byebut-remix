/**
 * Test Script for Supabase Connection
 * 
 * This script tests Supabase database connectivity
 * 
 * Usage: node --import tsx test-supabase-connection.js
 */

import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

// Load environment variables
dotenv.config();

console.log('='.repeat(60));
console.log('SUPABASE CONNECTION TEST');
console.log('='.repeat(60));

async function testSupabaseConnection() {
  try {
    const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '';

    console.log('\n🔍 Step 1: Checking Credentials');
    console.log('-'.repeat(40));
    
    if (!supabaseUrl || !serviceRoleKey) {
      console.log('❌ Supabase credentials not configured');
      return;
    }

    console.log('✅ Credentials loaded');
    console.log('URL:', supabaseUrl);
    console.log('Key:', serviceRoleKey.substring(0, 20) + '...');

    // Initialize client
    console.log('\n🔍 Step 2: Initializing Client');
    console.log('-'.repeat(40));
    
    const supabase = createClient(supabaseUrl, serviceRoleKey);
    console.log('✅ Client initialized');

    // Test 1: Simple query
    console.log('\n🔍 Step 3: Testing Simple Query');
    console.log('-'.repeat(40));
    
    const { data: profiles, error: profilesError } = await supabase
      .from('profiles')
      .select('id, email')
      .limit(1);

    if (profilesError) {
      console.log('❌ Query failed:', profilesError.message);
      return;
    }

    console.log('✅ Query successful');
    console.log('Found profiles:', profiles?.length || 0);

    // Test 2: Insert into verification_codes
    console.log('\n🔍 Step 4: Testing Insert to verification_codes');
    console.log('-'.repeat(40));
    
    const { data: insertData, error: insertError } = await supabase
      .from('verification_codes')
      .insert({
        email: 'test@example.com',
        code: '123456',
        purpose: 'phone_verification',
        expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      })
      .select()
      .single();

    if (insertError) {
      console.log('❌ Insert failed:', insertError.message);
      console.log('Error details:', insertError);
    } else {
      console.log('✅ Insert successful');
      console.log('Verification ID:', insertData.id);
      
      // Clean up
      await supabase.from('verification_codes').delete().eq('id', insertData.id);
      console.log('✅ Cleanup successful');
    }

    console.log('\n' + '='.repeat(60));
    console.log('✅ SUPABASE CONNECTION TEST COMPLETED');
    console.log('='.repeat(60));

  } catch (error) {
    console.error('\n❌ TEST FAILED');
    console.error('Error:', error.message);
    process.exit(1);
  }
}

testSupabaseConnection();
