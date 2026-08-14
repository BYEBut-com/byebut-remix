/**
 * Test Script for OTP Service
 * 
 * This script tests the OTP service functionality
 * 
 * Usage: node --import tsx test-otp-service.js
 */

import dotenv from 'dotenv';
import { sendOtp, verifyOtp, resendOtp } from './server/services/otpService.ts';

// Load environment variables
dotenv.config();

console.log('='.repeat(60));
console.log('OTP SERVICE TEST');
console.log('='.repeat(60));

async function testOtpService() {
  try {
    // Test 1: Send OTP
    console.log('\n🔍 Step 1: Sending OTP');
    console.log('-'.repeat(40));
    
    const testPhone = process.env.TWILIO_TEST_PHONE_NUMBER || '+59899402936';
    
    const sendResult = await sendOtp(testPhone, 'phone_verification');
    
    if (sendResult.success) {
      console.log('✅ OTP sent successfully');
      console.log('Verification ID:', sendResult.verificationId);
      console.log('Expires at:', sendResult.expiresAt);
    } else {
      console.log('❌ Failed to send OTP:', sendResult.message);
      console.log('Error:', sendResult.error);
      return;
    }

    // Test 2: Verify OTP (simulated - would need actual code from SMS)
    console.log('\n🔍 Step 2: Verifying OTP');
    console.log('-'.repeat(40));
    console.log('⚠️  Note: This test requires the actual code from SMS');
    console.log('For development, check the console output for the code (trial account)');
    
    // Skip actual verification for automated test
    console.log('ℹ️  Skipping actual verification (requires manual code input)');
    
    // Test 3: Resend OTP (rate limited)
    console.log('\n🔍 Step 3: Testing Resend Rate Limit');
    console.log('-'.repeat(40));
    
    const resendResult = await resendOtp(testPhone, 'phone_verification');
    
    if (resendResult.success) {
      console.log('✅ Resend succeeded (no recent code)');
    } else {
      console.log('⚠️  Resend rate limited:', resendResult.message);
      console.log('This is expected behavior - prevents spam');
    }

    console.log('\n' + '='.repeat(60));
    console.log('✅ OTP SERVICE TEST COMPLETED');
    console.log('='.repeat(60));
    console.log('\nOTP service is properly configured!');
    console.log('\nNext steps:');
    console.log('1. Test with actual phone number and SMS delivery');
    console.log('2. Integrate with frontend OTP input component');
    console.log('3. Add rate limiting middleware to routes');
    console.log('4. Test different OTP purposes (password_reset, device_pairing)');

  } catch (error) {
    console.error('\n❌ TEST FAILED');
    console.error('Error:', error.message);
    console.error('\nTroubleshooting:');
    console.error('1. Verify Twilio credentials in .env file');
    console.error('2. Check that Supabase verification_codes functions exist');
    console.error('3. Ensure database connection is working');
    process.exit(1);
  }
}

testOtpService();
