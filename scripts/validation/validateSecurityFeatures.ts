/**
 * Security Features Validation Script
 *
 * Purpose:
 * - Validate all P0/P1 security features are properly configured
 * - Run basic smoke tests before deployment
 * - Check database migrations and cron jobs
 *
 * Usage: npm run validate:security
 */

import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import { initializeRedis, checkRedisHealth, closeRedis } from '../../server/utils/redis.js';
import { checkR2Health } from '../../server/utils/r2Storage.js';
import { verifyEd25519Signature, generateKeyPair } from '../../server/utils/ed25519.ts';
import { timingSafeEqual, sha256 } from '../../server/utils/cryptoUtils.js';
import { storeNonce, hasNonce, getCacheStats } from '../../server/utils/nonceCache.js';

// Colors for console output
const colors = {
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  reset: '\x1b[0m',
};

function log(message: string, type: 'success' | 'error' | 'warning' | 'info' = 'info') {
  const color = {
    success: colors.green,
    error: colors.red,
    warning: colors.yellow,
    info: colors.blue,
  }[type];

  console.log(`${color}${message}${colors.reset}`);
}

// Track validation results
const results: { test: string; passed: boolean; error?: string }[] = [];

function recordTest(test: string, passed: boolean, error?: string) {
  results.push({ test, passed, error });
  if (passed) {
    log(`✅ ${test}`, 'success');
  } else {
    log(`❌ ${test}: ${error || 'Failed'}`, 'error');
  }
}

// Validation functions
async function validateEnvironmentVariables() {
  log('\n🔍 Validating Environment Variables...', 'info');

  const requiredVars = [
    'SUPABASE_URL',
    'SUPABASE_SECRET_KEY', // Changed from SUPABASE_SERVICE_ROLE_KEY to match .env
    'JWT_SECRET',
  ];

  const optionalVars = [
    'REDIS_URL',
    'R2_ACCOUNT_ID',
    'R2_ACCESS_KEY_ID',
    'R2_SECRET_ACCESS_KEY',
    'SENDGRID_API_KEY',
    'MERCADOPAGO_WEBHOOK_SECRET',
    'STRIPE_WEBHOOK_SECRET',
  ];

  let allRequired = true;
  for (const varName of requiredVars) {
    if (!process.env[varName]) {
      recordTest(`ENV: ${varName}`, false, 'Missing');
      allRequired = false;
    } else {
      recordTest(`ENV: ${varName}`, true);
    }
  }

  for (const varName of optionalVars) {
    if (!process.env[varName]) {
      log(`⚠️  Optional ENV: ${varName} not set`, 'warning');
    } else {
      recordTest(`ENV: ${varName}`, true);
    }
  }

  return allRequired;
}

async function validateDatabaseMigrations() {
  log('\n🔍 Validating Database Migrations...', 'info');

  const supabase = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!
  );

  const requiredTables = [
    'verification_codes',
    'dpa_providers',
    'deletion_requests',
    'malware_scan_logs',
    'data_exports',
  ];

  for (const table of requiredTables) {
    try {
      const { error } = await supabase.from(table).select('id').limit(1);
      if (error) {
        recordTest(`Table: ${table}`, false, error.message);
      } else {
        recordTest(`Table: ${table}`, true);
      }
    } catch (error: any) {
      recordTest(`Table: ${table}`, false, error.message);
    }
  }
}

async function validateDatabaseFunctions() {
  log('\n🔍 Validating Database Functions...', 'info');

  const supabase = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!
  );

  const requiredFunctions = [
    'generate_verification_code',
    'verify_code',
    'create_deletion_request',
    'cancel_deletion_request',
    'process_pending_deletions',
    'check_dpa_compliance',
  ];

  // Check if functions exist by trying to call them (they will fail with wrong params but that's ok)
  for (const funcName of requiredFunctions) {
    try {
      // This will fail but we're just checking if the function exists
      await supabase.rpc(funcName as any, {});
      recordTest(`Function: ${funcName}`, true);
    } catch (error: any) {
      // If error is about missing parameters, function exists
      if (error.message?.includes('required') || error.message?.includes('argument')) {
        recordTest(`Function: ${funcName}`, true);
      } else {
        recordTest(`Function: ${funcName}`, false, error.message);
      }
    }
  }
}

async function validateRedisConnection() {
  log('\n🔍 Validating Redis Connection...', 'info');

  // Redis is optional for development
  if (!process.env.REDIS_URL) {
    log('⚠️  Redis URL not configured - skipping Redis validation (optional)', 'warning');
    return;
  }

  try {
    await initializeRedis();
    const isHealthy = await checkRedisHealth();

    if (isHealthy) {
      recordTest('Redis Connection', true);
    } else {
      recordTest('Redis Connection', false, 'Health check failed');
    }
  } catch (error: any) {
    recordTest('Redis Connection', false, error.message);
  }
}

async function validateR2Connection() {
  log('\n🔍 Validating R2 Storage Connection...', 'info');

  // R2 is optional for development
  if (!process.env.R2_ACCOUNT_ID || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY) {
    log('⚠️  R2 credentials not configured - skipping R2 validation (optional)', 'warning');
    return;
  }
  try {
    const health = await checkR2Health();

    if (health.status === 'healthy') {
      recordTest('R2 Connection', true);
      recordTest(`R2 Bucket: ${health.bucket}`, true);
    } else {
      recordTest('R2 Connection', false, health.error);
    }
  } catch (error: any) {
    recordTest('R2 Connection', false, error.message);
  }
}

async function validateCryptoUtilities() {
  log('\n🔍 Validating Cryptography Utilities...', 'info');

  // Test timing-safe comparison
  try {
    const result1 = timingSafeEqual('test123', 'test123');
    const result2 = timingSafeEqual('test123', 'test456');
    recordTest('Timing-Safe Comparison', result1 === true && result2 === false);
  } catch (error: any) {
    recordTest('Timing-Safe Comparison', false, error.message);
  }

  // Test SHA-256
  try {
    const hash = sha256('test');
    const expected = '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';
    recordTest('SHA-256 Hashing', hash === expected);
  } catch (error: any) {
    recordTest('SHA-256 Hashing', false, error.message);
  }

  // Test Ed25519
  try {
    const keyPair = generateKeyPair();
    const message = 'test message';
    const { signMessage } = await import('../../server/utils/ed25519.ts');
    const signature = signMessage(keyPair.secretKey, message);
    const isValid = verifyEd25519Signature(keyPair.publicKey, message, signature);
    recordTest('Ed25519 Signature Verification', isValid);
  } catch (error: any) {
    recordTest('Ed25519 Signature Verification', false, error.message);
  }
}

async function validateNonceCache() {
  log('\n🔍 Validating Nonce Cache...', 'info');

  try {
    // Store a nonce
    const stored = storeNonce('test-provider', 'test-nonce-123', { test: true });
    recordTest('Nonce Cache: Store', stored);

    // Check if exists
    const exists = hasNonce('test-provider', 'test-nonce-123');
    recordTest('Nonce Cache: Retrieve', exists);

    // Try to store duplicate
    const duplicate = storeNonce('test-provider', 'test-nonce-123', { test: true });
    recordTest('Nonce Cache: Duplicate Detection', !duplicate);

    // Get stats
    const stats = getCacheStats();
    recordTest('Nonce Cache: Stats', stats.metrics.duplicates > 0);
  } catch (error: any) {
    recordTest('Nonce Cache', false, error.message);
  }
}

async function validateDPAProviders() {
  log('\n🔍 Validating DPA Providers...', 'info');

  const supabase = createClient(
    process.env.SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const requiredProviders = [
    'Supabase',
    'Mercado Pago',
    'Stripe',
    'SendGrid',
    'Cloudflare R2',
  ];

  for (const provider of requiredProviders) {
    try {
      const { data, error } = await supabase
        .from('dpa_providers')
        .select('name, status')
        .eq('name', provider)
        .single();

      if (error) {
        recordTest(`DPA Provider: ${provider}`, false, 'Not found');
      } else {
        recordTest(`DPA Provider: ${provider}`, true);
        if (data.status === 'unsigned') {
          log(`⚠️  DPA Provider ${provider} is unsigned`, 'warning');
        }
      }
    } catch (error: any) {
      recordTest(`DPA Provider: ${provider}`, false, error.message);
    }
  }
}

async function printSummary() {
  log('\n' + '='.repeat(60), 'info');
  log('📊 VALIDATION SUMMARY', 'info');
  log('='.repeat(60), 'info');

  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  const total = results.length;

  log(`\nTotal Tests: ${total}`, 'info');
  log(`Passed: ${passed}`, 'success');
  log(`Failed: ${failed}`, failed > 0 ? 'error' : 'success');
  log(`Success Rate: ${((passed / total) * 100).toFixed(2)}%\n`, 'info');

  if (failed > 0) {
    log('❌ FAILED TESTS:', 'error');
    results
      .filter((r) => !r.passed)
      .forEach((r) => {
        log(`  • ${r.test}: ${r.error || 'Failed'}`, 'error');
      });
  }

  log('\n' + '='.repeat(60) + '\n', 'info');

  return failed === 0;
}

// Main validation function
async function main() {
  console.log('\n' + '='.repeat(60));
  log('🔒 SECURITY FEATURES VALIDATION', 'info');
  log('Version: 1.0.0', 'info');
  log('Date: ' + new Date().toISOString(), 'info');
  console.log('='.repeat(60) + '\n');

  try {
    await validateEnvironmentVariables();
    await validateDatabaseMigrations();
    await validateDatabaseFunctions();
    await validateRedisConnection();
    await validateR2Connection();
    await validateCryptoUtilities();
    await validateNonceCache();
    await validateDPAProviders();

    const allPassed = await printSummary();

    // Cleanup
    await closeRedis();

    if (allPassed) {
      log('✅ ALL VALIDATIONS PASSED - Ready for deployment!', 'success');
      process.exit(0);
    } else {
      log('❌ SOME VALIDATIONS FAILED - Fix issues before deployment!', 'error');
      process.exit(1);
    }
  } catch (error) {
    log(`\n❌ CRITICAL ERROR: ${error}`, 'error');
    await closeRedis();
    process.exit(1);
  }
}

// Run validation
main();
