/**
 * Test Script for SendGrid Email Service
 * 
 * This script tests SendGrid connectivity and basic email sending
 * 
 * Usage: node test-sendgrid.js
 */

import dotenv from 'dotenv';
import sgMail from '@sendgrid/mail';

// Load environment variables
dotenv.config();

console.log('='.repeat(60));
console.log('SENDGRID EMAIL SERVICE TEST');
console.log('='.repeat(60));

async function testSendGrid() {
  try {
    // Check if API key is set
    console.log('\n🔍 Step 1: Checking API Key');
    console.log('-'.repeat(40));
    
    const apiKey = process.env.SENDGRID_API_KEY;
    
    if (!apiKey || apiKey === 'SG.your_sendgrid_api_key_here') {
      console.log('❌ SendGrid API key is not configured');
      console.log('Please add the following to your .env file:');
      console.log('  SENDGRID_API_KEY=your_actual_api_key');
      console.log('  SENDGRID_FROM_EMAIL=noreply@byebut.com');
      console.log('  SENDGRID_FROM_NAME=ByeBut');
      return;
    }

    console.log('✅ API key loaded');
    console.log('From Email:', process.env.SENDGRID_FROM_EMAIL);
    console.log('From Name:', process.env.SENDGRID_FROM_NAME);

    // Set API key
    sgMail.setApiKey(apiKey);

    // Test 1: Send Test Email
    console.log('\n🔍 Step 2: Sending Test Email');
    console.log('-'.repeat(40));
    
    const testEmail = process.env.E2E_TEST_EMAIL || 'test@example.com';
    
    const msg = {
      to: testEmail,
      from: {
        email: process.env.SENDGRID_FROM_EMAIL || 'noreply@byebut.com',
        name: process.env.SENDGRID_FROM_NAME || 'ByeBut',
      },
      subject: 'ByeBut SendGrid Test Email',
      text: 'This is a test email from ByeBut SendGrid configuration.',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #333;">ByeBut SendGrid Test</h2>
          <p>This is a test email to verify SendGrid is properly configured.</p>
          <p><strong>Timestamp:</strong> ${new Date().toISOString()}</p>
          <hr style="margin: 20px 0; border: none; border-top: 1px solid #eee;">
          <p style="color: #666; font-size: 12px;">This is an automated test email.</p>
        </div>
      `,
    };

    try {
      await sgMail.send(msg);
      console.log('✅ Test email sent successfully to:', testEmail);
    } catch (error) {
      console.log('❌ Failed to send test email:', error.message);
      if (error.response) {
        console.log('SendGrid Response:', error.response.body);
      }
      return;
    }

    console.log('\n' + '='.repeat(60));
    console.log('✅ ALL TESTS PASSED');
    console.log('='.repeat(60));
    console.log('\nSendGrid is properly configured and ready to use!');
    console.log('\nNext steps:');
    console.log('1. Verify email delivery in your inbox');
    console.log('2. Configure email templates in SendGrid Dashboard');
    console.log('3. Set up sender authentication (SPF/DKIM)');

  } catch (error) {
    console.error('\n❌ TEST FAILED');
    console.error('Error:', error.message);
    console.error('\nTroubleshooting:');
    console.error('1. Verify SendGrid API key in .env file');
    console.error('2. Check that the API key has correct permissions');
    console.error('3. Verify sender email is verified in SendGrid');
    console.error('4. Check network connectivity');
    process.exit(1);
  }
}

testSendGrid();
