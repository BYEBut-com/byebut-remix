/**
 * Security Components Initialization Script
 * 
 * Este script inicializa todos los componentes de seguridad
 * al arrancar el servidor.
 */

import { logger } from '../services/logger.js';
import { cache } from '../utils/cacheOperations.js';
import { checkR2Health } from '../utils/r2Storage.js';
import { pool } from '../services/db.js';

interface InitializationStatus {
  component: string;
  status: 'success' | 'warning' | 'error';
  message?: string;
}

/**
 * Initialize all security components
 */
export async function initializeSecurityComponents(): Promise<InitializationStatus[]> {
  const results: InitializationStatus[] = [];

  console.log('\n🔒 Initializing Security Components...\n');

  // 1. Database Migrations Check
  try {
    const migrations = await pool.query(`
      SELECT version FROM schema_migrations 
      ORDER BY applied_at DESC 
      LIMIT 5
    `);
    
    results.push({
      component: 'Database Migrations',
      status: 'success',
      message: `${migrations.rows.length} migrations applied`,
    });
    console.log('  ✅ Database Migrations:', migrations.rows.length, 'applied');
  } catch (error: any) {
    results.push({
      component: 'Database Migrations',
      status: 'warning',
      message: error.message,
    });
    console.log('  ⚠️  Database Migrations:', error.message);
  }

  // 2. Redis Cache (LRU fallback available)
  try {
    await cache.set('init-test', 'ok', 60);
    const value = await cache.get('init-test');
    
    if (value === 'ok') {
      results.push({
        component: 'Redis Cache',
        status: 'success',
        message: 'Connected and operational',
      });
      console.log('  ✅ Redis Cache: Connected');
    } else {
      throw new Error('Cache test failed');
    }
  } catch (error: any) {
    results.push({
      component: 'Redis Cache',
      status: 'warning',
      message: 'Using LRU fallback (Redis unavailable)',
    });
    console.log('  ⚠️  Redis Cache: Using LRU fallback');
  }

  // 3. R2 Storage
  try {
    const r2Health = await checkR2Health();
    
    if (r2Health.status === 'healthy') {
      results.push({
        component: 'R2 Storage',
        status: 'success',
        message: `Bucket: ${r2Health.bucket}`,
      });
      console.log('  ✅ R2 Storage:', r2Health.bucket);
    } else if (r2Health.status === 'unconfigured') {
      results.push({
        component: 'R2 Storage',
        status: 'warning',
        message: 'Not configured (set R2 env vars)',
      });
      console.log('  ⚠️  R2 Storage: Not configured');
    } else {
      throw new Error(r2Health.error || 'Unknown error');
    }
  } catch (error: any) {
    results.push({
      component: 'R2 Storage',
      status: 'error',
      message: error.message,
    });
    console.log('  ❌ R2 Storage:', error.message);
  }

  // 4. Ed25519 Crypto Library
  try {
    const { isValidPublicKey } = await import('../utils/ed25519.js');
    const testKey = '0'.repeat(64);
    const valid = isValidPublicKey(testKey);
    
    results.push({
      component: 'Ed25519 Crypto',
      status: 'success',
      message: 'TweetNaCl loaded',
    });
    console.log('  ✅ Ed25519 Crypto: TweetNaCl loaded');
  } catch (error: any) {
    results.push({
      component: 'Ed25519 Crypto',
      status: 'error',
      message: error.message,
    });
    console.log('  ❌ Ed25519 Crypto:', error.message);
  }

  // 5. Database Tables (GDPR)
  try {
    const tables = await pool.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
        AND table_name IN (
          'verification_codes',
          'deletion_requests',
          'dpa_providers',
          'malware_scan_logs'
        )
    `);
    
    const expectedTables = ['verification_codes', 'deletion_requests', 'dpa_providers', 'malware_scan_logs'];
    const foundTables = tables.rows.map(r => r.table_name);
    const missingTables = expectedTables.filter(t => !foundTables.includes(t));
    
    if (missingTables.length === 0) {
      results.push({
        component: 'GDPR Tables',
        status: 'success',
        message: `${foundTables.length}/4 tables present`,
      });
      console.log('  ✅ GDPR Tables:', foundTables.length, '/4 tables present');
    } else {
      results.push({
        component: 'GDPR Tables',
        status: 'warning',
        message: `Missing: ${missingTables.join(', ')}`,
      });
      console.log('  ⚠️  GDPR Tables: Missing', missingTables.join(', '));
    }
  } catch (error: any) {
    results.push({
      component: 'GDPR Tables',
      status: 'error',
      message: error.message,
    });
    console.log('  ❌ GDPR Tables:', error.message);
  }

  // 6. SendGrid (Email Service)
  try {
    if (process.env.SENDGRID_API_KEY) {
      results.push({
        component: 'SendGrid Email',
        status: 'success',
        message: 'API key configured',
      });
      console.log('  ✅ SendGrid Email: Configured');
    } else {
      results.push({
        component: 'SendGrid Email',
        status: 'warning',
        message: 'Not configured (set SENDGRID_API_KEY)',
      });
      console.log('  ⚠️  SendGrid Email: Not configured');
    }
  } catch (error: any) {
    results.push({
      component: 'SendGrid Email',
      status: 'error',
      message: error.message,
    });
    console.log('  ❌ SendGrid Email:', error.message);
  }

  // Summary
  const successCount = results.filter(r => r.status === 'success').length;
  const warningCount = results.filter(r => r.status === 'warning').length;
  const errorCount = results.filter(r => r.status === 'error').length;

  console.log(`\n📊 Security Initialization Summary:`);
  console.log(`   ✅ Success: ${successCount}`);
  console.log(`   ⚠️  Warnings: ${warningCount}`);
  console.log(`   ❌ Errors: ${errorCount}`);
  console.log(`\n🔒 Security initialization complete.\n`);

  // Log to audit
  logger.info('security_initialization', {
    success: successCount,
    warnings: warningCount,
    errors: errorCount,
    details: results,
  });

  return results;
}

/**
 * Verify all P0 requirements are met
 */
export async function verifyGDPRCompliance(): Promise<{
  compliant: boolean;
  missingRequirements: string[];
}> {
  const missingRequirements: string[] = [];

  // Check Art. 8 - Parental Verification
  try {
    const verificationCodes = await pool.query(`
      SELECT COUNT(*) FROM verification_codes LIMIT 1
    `);
    if (verificationCodes.rows.length === 0) {
      missingRequirements.push('GDPR Art. 8: verification_codes table missing');
    }
  } catch {
    missingRequirements.push('GDPR Art. 8: verification_codes table error');
  }

  // Check Art. 17 - Data Deletion
  try {
    const deletionRequests = await pool.query(`
      SELECT COUNT(*) FROM deletion_requests LIMIT 1
    `);
    if (deletionRequests.rows.length === 0) {
      missingRequirements.push('GDPR Art. 17: deletion_requests table missing');
    }
  } catch {
    missingRequirements.push('GDPR Art. 17: deletion_requests table error');
  }

  // Check Art. 28 - DPA Providers
  try {
    const dpaProviders = await pool.query(`
      SELECT COUNT(*) FROM dpa_providers LIMIT 1
    `);
    if (dpaProviders.rows.length === 0) {
      missingRequirements.push('GDPR Art. 28: dpa_providers table missing');
    }
  } catch {
    missingRequirements.push('GDPR Art. 28: dpa_providers table error');
  }

  // Check Art. 20 - Data Export (R2)
  const r2Health = await checkR2Health();
  if (r2Health.status !== 'healthy' && r2Health.status !== 'unconfigured') {
    missingRequirements.push('GDPR Art. 20: R2 storage error');
  }

  return {
    compliant: missingRequirements.length === 0,
    missingRequirements,
  };
}

export default {
  initializeSecurityComponents,
  verifyGDPRCompliance,
};
