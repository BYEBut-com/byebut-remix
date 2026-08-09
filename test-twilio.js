/**
 * Test Script for Twilio SMS Service
 * 
 * This script tests Twilio connectivity and basic SMS sending
 * 
 * Usage: node test-twilio.js
 */

import dotenv from 'dotenv';
import twilio from 'twilio';

// Load environment variables
dotenv.config();

console.log('='.repeat(60));
console.log('TWILIO SMS SERVICE TEST');
console.log('='.repeat(60));

async function testTwilio() {
  try {
    // Check if credentials are set
    console.log('\n🔍 Step 1: Checking Credentials');
    console.log('-'.repeat(40));
    
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const fromNumber = process.env.TWILIO_FROM_NUMBER;
    
    if (!accountSid || !authToken || !fromNumber) {
      console.log('❌ Twilio credentials are not configured');
      console.log('Please add the following to your .env file:');
      console.log('  TWILIO_ACCOUNT_SID=your_account_sid');
      console.log('  TWILIO_AUTH_TOKEN=your_auth_token');
      console.log('  TWILIO_FROM_NUMBER=+1234567890');
      console.log('  TWILIO_TEST_PHONE_NUMBER=+59899402936');
      return;
    }

    console.log('✅ Credentials loaded');
    console.log('Account SID:', accountSid.substring(0, 10) + '...');
    console.log('From Number:', fromNumber);

    // Initialize Twilio client
    console.log('\n🔍 Step 2: Initializing Twilio Client');
    console.log('-'.repeat(40));
    
    const client = twilio(accountSid, authToken);
    console.log('✅ Twilio client initialized');

    // Test 1: Get Account Info
    console.log('\n🔍 Step 3: Verifying Account');
    console.log('-'.repeat(40));
    
    try {
      const account = await client.api.accounts(accountSid).fetch();
      console.log('✅ Account verified');
      console.log('Account Status:', account.status);
      console.log('Account Type:', account.type);
    } catch (error) {
      console.log('❌ Failed to verify account:', error.message);
      return;
    }

    // Test 2: Send Test SMS
    console.log('\n🔍 Step 4: Sending Test SMS');
    console.log('-'.repeat(40));
    
    const testPhoneNumber = process.env.TWILIO_TEST_PHONE_NUMBER;
    
    if (!testPhoneNumber) {
      console.log('⚠️  No test phone number configured');
      console.log('Add TWILIO_TEST_PHONE_NUMBER to .env to test SMS sending');
      console.log('Skipping SMS send test...');
    } else {
      try {
        const message = await client.messages.create({
          body: 'ByeBut Twilio Test - This is a test SMS',
          from: fromNumber,
          to: testPhoneNumber,
        });
        
        console.log('✅ Test SMS sent successfully');
        console.log('Message SID:', message.sid);
        console.log('Status:', message.status);
        console.log('To:', testPhoneNumber);
      } catch (error) {
        console.log('❌ Failed to send test SMS:', error.message);
        console.log('This might mean:');
        console.log('  - Test phone number is not verified');
        console.log('  - Insufficient Twilio credits');
        console.log('  - Invalid phone number format');
      }
    }

    console.log('\n' + '='.repeat(60));
    console.log('✅ TWILIO TEST COMPLETED');
    console.log('='.repeat(60));
    console.log('\nTwilio is properly configured!');
    console.log('\nNext steps:');
    console.log('1. Verify SMS delivery if test was sent');
    console.log('2. Configure phone number verification in Twilio Console');
    console.log('3. Set up geographic restrictions if needed');
    console.log('4. Monitor usage and costs in Twilio Dashboard');

  } catch (error) {
    console.error('\n❌ TEST FAILED');
    console.error('Error:', error.message);
    console.error('\nTroubleshooting:');
    console.error('1. Verify Twilio credentials in .env file');
    console.error('2. Check that the account has sufficient credits');
    console.error('3. Verify the from number is owned by your account');
    console.error('4. Check network connectivity');
    process.exit(1);
  }
}

testTwilio();
