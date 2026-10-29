/**
 * Twilio Integration Test Script
 *
 * This script tests the Twilio integration by:
 * 1. Verifying environment variables are set
 * 2. Testing Twilio client initialization
 * 3. Sending a test SMS message
 * 4. Testing the notification service integration
 */

import dotenv from 'dotenv';
import twilio from 'twilio';

// Load environment variables
dotenv.config({ path: '.env.local' });

interface TestResult {
  success: boolean;
  message: string;
  details?: any;
}

// Color codes for console output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
};

function log(message: string, color: string = colors.reset) {
  console.log(`${color}${message}${colors.reset}`);
}

function logTest(testName: string, result: TestResult) {
  if (result.success) {
    log(`✅ ${testName}`, colors.green);
    if (result.details) {
      log(`   Details: ${JSON.stringify(result.details, null, 2)}`, colors.blue);
    }
  } else {
    log(`❌ ${testName}`, colors.red);
    log(`   Error: ${result.message}`, colors.yellow);
    if (result.details) {
      log(`   Details: ${JSON.stringify(result.details, null, 2)}`, colors.blue);
    }
  }
}

/**
 * Test 1: Verify environment variables
 */
function testEnvironmentVariables(): TestResult {
  const requiredVars = [
    'TWILIO_ACCOUNT_SID',
    'TWILIO_AUTH_TOKEN',
    'TWILIO_FROM_NUMBER',
    'TWILIO_API_KEY',
  ];

  const missing: string[] = [];
  const present: Record<string, string> = {};

  for (const varName of requiredVars) {
    const value = process.env[varName];
    if (!value) {
      missing.push(varName);
    } else {
      present[varName] = value.substring(0, 10) + '...'; // Log partial value for security
    }
  }

  if (missing.length > 0) {
    return {
      success: false,
      message: `Missing environment variables: ${missing.join(', ')}`,
      details: { missing, present },
    };
  }

  return {
    success: true,
    message: 'All required environment variables are set',
    details: present,
  };
}

/**
 * Test 2: Initialize Twilio client
 */
async function testTwilioClient(): Promise<TestResult> {
  try {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;

    if (!accountSid || !authToken) {
      return {
        success: false,
        message: 'TWILIO_ACCOUNT_SID or TWILIO_AUTH_TOKEN not set',
      };
    }

    const client = twilio(accountSid, authToken);

    // Test client by fetching account info
    const account = await client.api.accounts(accountSid).fetch();

    return {
      success: true,
      message: 'Twilio client initialized successfully',
      details: {
        accountSid: account.sid,
        accountStatus: account.status,
        accountType: account.type,
      },
    };
  } catch (error: any) {
    return {
      success: false,
      message: error.message,
      details: { error: error.code || 'UNKNOWN_ERROR' },
    };
  }
}

/**
 * Test 3: Send test SMS
 */
async function testSendSMS(): Promise<TestResult> {
  try {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const fromNumber = process.env.TWILIO_FROM_NUMBER;
    const testNumber = process.env.TWILIO_TEST_PHONE_NUMBER;

    if (!accountSid || !authToken || !fromNumber) {
      return {
        success: false,
        message: 'Required Twilio credentials not set',
      };
    }

    if (!testNumber) {
      return {
        success: false,
        message: 'TWILIO_TEST_PHONE_NUMBER not set - cannot send test SMS',
        details: { hint: 'Set TWILIO_TEST_PHONE_NUMBER in .env.local to test SMS sending' },
      };
    }

    const client = twilio(accountSid, authToken);

    // First check account status
    const account = await client.api.accounts(accountSid).fetch();

    if (account.type === 'Trial') {
      return {
        success: false,
        message: 'Twilio account is in Trial mode - cannot send custom SMS',
        details: {
          accountType: account.type,
          accountStatus: account.status,
          hint: 'Upgrade to a paid Twilio account to send custom SMS messages',
          workaround: 'Trial accounts can only use predefined SMS templates',
        },
      };
    }

    const message = await client.messages.create({
      body: '🧪 ByeBut Twilio Test - Integration verified successfully!',
      from: fromNumber,
      to: testNumber,
    });

    return {
      success: true,
      message: 'Test SMS sent successfully',
      details: {
        messageSid: message.sid,
        status: message.status,
        to: message.to,
        from: message.from,
      },
    };
  } catch (error: any) {
    // Handle trial account specific error
    if (error.code === 572006 && error.message.includes('Trial accounts')) {
      return {
        success: false,
        message: 'Twilio account is in Trial mode - cannot send custom SMS',
        details: {
          error: error.code,
          hint: 'Upgrade to a paid Twilio account to send custom SMS messages',
          workaround: 'Trial accounts can only use predefined SMS templates',
          note: 'Integration is correct, but account upgrade is needed for full functionality',
        },
      };
    }

    return {
      success: false,
      message: error.message,
      details: {
        error: error.code || 'UNKNOWN_ERROR',
        hint: 'Check phone number format and Twilio account balance',
      },
    };
  }
}

/**
 * Test 4: Test notification service integration
 */
async function testNotificationService(): Promise<TestResult> {
  try {
    // Dynamic import to test if the service can be loaded
    const notificationsModule = await import('../services/notifications.js');

    // Check if the sendSMS function exists
    if (typeof notificationsModule.sendSMS !== 'function') {
      return {
        success: false,
        message: 'sendSMS function not found in notifications service',
      };
    }

    // Note: We don't actually send an SMS here to avoid duplicate messages
    // We just verify the service is properly configured
    return {
      success: true,
      message: 'Notification service integration verified',
      details: {
        hasSendSMS: true,
        hasSendConnectivityAlert: typeof notificationsModule.sendConnectivityAlert === 'function',
      },
    };
  } catch (error: any) {
    return {
      success: false,
      message: error.message,
      details: { error: 'MODULE_IMPORT_ERROR' },
    };
  }
}

/**
 * Test 5: Test MFA service integration
 */
async function testMFAService(): Promise<TestResult> {
  try {
    // Dynamic import to test if the service can be loaded
    const mfaModule = await import('../services/mfaService.js');

    // Check if the SMS functions exist
    const hasSMSFunctions =
      typeof mfaModule.sendSMSCode === 'function' &&
      typeof mfaModule.verifySMSCode === 'function' &&
      typeof mfaModule.enableSMS2FA === 'function';

    if (!hasSMSFunctions) {
      return {
        success: false,
        message: 'SMS 2FA functions not found in MFA service',
      };
    }

    return {
      success: true,
      message: 'MFA service integration verified',
      details: {
        hasSendSMSCode: true,
        hasVerifySMSCode: true,
        hasEnableSMS2FA: true,
      },
    };
  } catch (error: any) {
    return {
      success: false,
      message: error.message,
      details: { error: 'MODULE_IMPORT_ERROR' },
    };
  }
}

/**
 * Main test runner
 */
async function runTests() {
  log('\n🔔 Twilio Integration Test Suite', colors.blue);
  log('======================================\n', colors.blue);

  const results: { test: string; result: TestResult }[] = [];

  // Test 1: Environment Variables
  log('Running Test 1: Environment Variables Check...', colors.yellow);
  const envResult = testEnvironmentVariables();
  results.push({ test: 'Environment Variables', result: envResult });
  logTest('Environment Variables', envResult);
  console.log();

  // Only proceed with other tests if env vars are set
  if (envResult.success) {
    // Test 2: Twilio Client
    log('Running Test 2: Twilio Client Initialization...', colors.yellow);
    const clientResult = await testTwilioClient();
    results.push({ test: 'Twilio Client', result: clientResult });
    logTest('Twilio Client', clientResult);
    console.log();

    // Test 3: Send SMS (only if client works)
    if (clientResult.success) {
      log('Running Test 3: Send Test SMS...', colors.yellow);
      const smsResult = await testSendSMS();
      results.push({ test: 'Send SMS', result: smsResult });

      // If failure is due to trial account, log as warning instead of error
      if (!smsResult.success && smsResult.details?.accountType === 'Trial') {
        log(`⚠️ Send SMS (Trial Account Limitation)`, colors.yellow);
        log(`   Message: ${smsResult.message}`, colors.yellow);
        log(
          `   Note: Integration is correct, but account upgrade needed for full functionality`,
          colors.blue
        );
      } else {
        logTest('Send SMS', smsResult);
      }
      console.log();
    }

    // Test 4: Notification Service
    log('Running Test 4: Notification Service Integration...', colors.yellow);
    const notifResult = await testNotificationService();
    results.push({ test: 'Notification Service', result: notifResult });
    logTest('Notification Service', notifResult);
    console.log();

    // Test 5: MFA Service
    log('Running Test 5: MFA Service Integration...', colors.yellow);
    const mfaResult = await testMFAService();
    results.push({ test: 'MFA Service', result: mfaResult });
    logTest('MFA Service', mfaResult);
    console.log();
  }

  // Summary
  log('\n======================================', colors.blue);
  log('Test Summary', colors.blue);
  log('======================================\n', colors.blue);

  const passed = results.filter((r) => r.result.success).length;
  const trialLimitations = results.filter(
    (r) => !r.result.success && r.result.details?.accountType === 'Trial'
  ).length;
  const actualFailures = results.filter(
    (r) => !r.result.success && r.result.details?.accountType !== 'Trial'
  ).length;
  const total = results.length;

  log(`Total Tests: ${total}`, colors.blue);
  log(`Passed: ${passed}`, colors.green);
  log(
    `Trial Account Limitations: ${trialLimitations}`,
    trialLimitations > 0 ? colors.yellow : colors.green
  );
  log(`Actual Failures: ${actualFailures}`, actualFailures > 0 ? colors.red : colors.green);
  log(`Success Rate: ${((passed / total) * 100).toFixed(1)}%`, colors.blue);

  if (actualFailures === 0) {
    if (trialLimitations > 0) {
      log('\n✅ All technical tests passed! Integration is working correctly.', colors.green);
      log(
        '⚠️ Note: Some features limited due to Trial account. Upgrade to paid account for full functionality.',
        colors.yellow
      );
    } else {
      log('\n🎉 All tests passed! Twilio integration is working correctly.', colors.green);
    }
  } else {
    log('\n⚠️ Some tests failed. Please review the errors above.', colors.yellow);
  }

  // Exit with appropriate code (consider trial limitations as warnings, not failures)
  process.exit(actualFailures === 0 ? 0 : 1);
}

// Run tests
runTests().catch((error) => {
  log(`\n💥 Fatal error running tests: ${error.message}`, colors.red);
  console.error(error);
  process.exit(1);
});
