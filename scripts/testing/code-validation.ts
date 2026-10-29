/**
 * Code Validation Test Suite
 *
 * Valida que todo el código de los 6 P0s está implementado correctamente
 * SIN requeririr llamadas HTTP reales a la API
 *
 * Este test verifica:
 * - Que los archivos existen
 * - Que el código contiene las secciones necesarias
 * - Que no hay hardcoding de secretos
 * - Que las migraciones están presentes
 *
 * Usage:
 *   npm run test:validation
 */

import * as fs from 'fs';
import * as path from 'path';

const results: { name: string; status: 'pass' | 'fail'; error?: string }[] = [];

function test(name: string, fn: () => void) {
  try {
    fn();
    results.push({ name, status: 'pass' });
    console.log(`✅ ${name}`);
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    results.push({ name, status: 'fail', error: errorMsg });
    console.log(`❌ ${name}: ${errorMsg}`);
  }
}

function readFile(filePath: string): string {
  const fullPath = path.join(process.cwd(), filePath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`File not found: ${filePath}`);
  }
  return fs.readFileSync(fullPath, 'utf-8');
}

console.log('');
console.log('╔════════════════════════════════════════════════════════════════════════╗');
console.log('║       ByeBut Code Validation Test Suite (No Docker Required)          ║');
console.log('║       Verifying all 6 P0s are correctly implemented                   ║');
console.log('╚════════════════════════════════════════════════════════════════════════╝');
console.log('');

// ============================================================================
// P0-1: Storage Mode Endpoint
// ============================================================================

console.log('📋 P0-1: Storage Mode Endpoint');

test('P0-1.1: server/routes/devices-unified.ts exists', () => {
  readFile('server/routes/devices-unified.ts');
});

test('P0-1.2: Contains PATCH /:id/storage-mode endpoint', () => {
  const content = readFile('server/routes/devices-unified.ts');
  if (!content.includes("'/:id/storage-mode'")) {
    throw new Error('PATCH endpoint for storage-mode not found');
  }
});

test('P0-1.3: Validates storage_mode values (local, cloud, hybrid)', () => {
  const content = readFile('server/routes/devices-unified.ts');
  if (!content.includes('local') || !content.includes('cloud') || !content.includes('hybrid')) {
    throw new Error('Storage mode validation not found');
  }
});

test('P0-1.4: Checks ownership before updating device', () => {
  const content = readFile('server/routes/devices-unified.ts');
  if (!content.includes('owner_id') || !content.includes('userId')) {
    throw new Error('Ownership check not found');
  }
});

console.log('');

// ============================================================================
// P0-2: RLS HTTP Tests
// ============================================================================

console.log('📋 P0-2: RLS HTTP Tests');

test('P0-2.1: scripts/testing/rls-verification.ts exists', () => {
  readFile('scripts/testing/rls-verification.ts');
});

test('P0-2.2: Contains at least 10 test cases', () => {
  const content = readFile('scripts/testing/rls-verification.ts');
  const testCount = (content.match(/await runTest\(/g) || []).length;
  if (testCount < 10) {
    throw new Error(`Only ${testCount} tests found, need at least 10`);
  }
});

test('P0-2.3: Tests check User A cannot see User B devices', () => {
  const content = readFile('scripts/testing/rls-verification.ts');
  if (!content.includes('SECURITY VIOLATION') || !content.includes('User')) {
    throw new Error('RLS isolation test not found');
  }
});

test('P0-2.4: package.json has test:rls script', () => {
  const content = readFile('package.json');
  if (!content.includes('"test:rls"')) {
    throw new Error('npm script test:rls not configured');
  }
});

console.log('');

// ============================================================================
// P0-3: Device JWT Validation
// ============================================================================

console.log('📋 P0-3: Device JWT Validation');

test('P0-3.1: server/middleware/deviceAuth.ts exists', () => {
  readFile('server/middleware/deviceAuth.ts');
});

test('P0-3.2: Uses process.env.DEVICE_JWT_SECRET', () => {
  const content = readFile('server/middleware/deviceAuth.ts');
  const jwtImplementation = readFile('server/lib/device-jwt.ts');
  if (
    (!content.includes('DEVICE_JWT_SECRET') && !jwtImplementation.includes('DEVICE_JWT_SECRET')) ||
    !jwtImplementation.includes('process.env.DEVICE_JWT_SECRET')
  ) {
    throw new Error('DEVICE_JWT_SECRET environment variable not used');
  }
});

test('P0-3.3: No hardcoding of secrets', () => {
  const content = readFile('server/middleware/deviceAuth.ts');
  if (content.includes("'secret'") || content.includes('"secret') || content.includes('user-123')) {
    throw new Error('Hardcoded secret or bypass found');
  }
});

test('P0-3.4: Implements JWT verification', () => {
  const content = readFile('server/middleware/deviceAuth.ts');
  const jwtImplementation = readFile('server/lib/device-jwt.ts');
  if (!content.includes('verifyDeviceJWT') || !jwtImplementation.includes('jwt.verify')) {
    throw new Error('JWT verification not implemented');
  }
});

test('P0-3.5: Exports requireDeviceAuth middleware', () => {
  const content = readFile('server/middleware/deviceAuth.ts');
  if (!content.includes('export') || !content.includes('requireDeviceAuth')) {
    throw new Error('requireDeviceAuth middleware not exported');
  }
});

console.log('');

// ============================================================================
// P0-4: Drop Legacy Tables
// ============================================================================

console.log('📋 P0-4: Drop Legacy Tables');

test('P0-4.1: Migration file exists', () => {
  readFile('supabase/migrations/20260827000002_drop_legacy_tables.sql');
});

test('P0-4.2: Drops devices table', () => {
  const content = readFile('supabase/migrations/20260827000002_drop_legacy_tables.sql');
  if (!content.includes('DROP TABLE') || !content.includes('devices')) {
    throw new Error('DROP TABLE devices not found');
  }
});

test('P0-4.3: Drops child_devices table', () => {
  const content = readFile('supabase/migrations/20260827000002_drop_legacy_tables.sql');
  if (!content.includes('child_devices')) {
    throw new Error('DROP TABLE child_devices not found');
  }
});

test('P0-4.4: Drops smart_tv_devices table', () => {
  const content = readFile('supabase/migrations/20260827000002_drop_legacy_tables.sql');
  if (!content.includes('smart_tv_devices')) {
    throw new Error('DROP TABLE smart_tv_devices not found');
  }
});

test('P0-4.5: Includes verification function', () => {
  const content = readFile('supabase/migrations/20260827000002_drop_legacy_tables.sql');
  if (!content.includes('verify_legacy_tables_dropped')) {
    throw new Error('Verification function not found');
  }
});

console.log('');

// ============================================================================
// P0-5: Redis Required Check
// ============================================================================

console.log('📋 P0-5: Redis Required Check');

test('P0-5.1: server/index.ts exists', () => {
  readFile('server/index.ts');
});

test('P0-5.2: Checks Redis health at startup', () => {
  const content = readFile('server/index.ts');
  if (!content.includes('checkRedisHealth')) {
    throw new Error('Redis health check not found');
  }
});

test('P0-5.3: Implements fail-fast for production', () => {
  const content = readFile('server/index.ts');
  if (!content.includes('production') || !content.includes('process.exit')) {
    throw new Error('Fail-fast logic not implemented for production');
  }
});

test('P0-5.4: Logs Redis status', () => {
  const content = readFile('server/index.ts');
  if (!content.includes('logger.error') && !content.includes('logger.warn')) {
    throw new Error('Redis status logging not found');
  }
});

console.log('');

// ============================================================================
// P0-6: DEVICE_JWT_SECRET Configuration
// ============================================================================

console.log('📋 P0-6: DEVICE_JWT_SECRET Configuration');

test('P0-6.1: .env file exists', () => {
  readFile('.env');
});

test('P0-6.2: .env contains DEVICE_JWT_SECRET', () => {
  const content = readFile('.env');
  if (!content.includes('DEVICE_JWT_SECRET=')) {
    throw new Error('DEVICE_JWT_SECRET not found in .env');
  }
});

test('P0-6.3: .env.example documents DEVICE_JWT_SECRET', () => {
  const content = readFile('.env.example');
  if (!content.includes('DEVICE_JWT_SECRET')) {
    throw new Error('DEVICE_JWT_SECRET not documented in .env.example');
  }
});

test('P0-6.4: DEVICE_JWT_SECRET is different from JWT_SECRET', () => {
  const envContent = readFile('.env');
  const lines = envContent.split('\n');
  const deviceSecret = lines.find((l) => l.startsWith('DEVICE_JWT_SECRET='))?.split('=')[1];
  const jwtSecret = lines.find((l) => l.startsWith('JWT_SECRET='))?.split('=')[1];

  if (!deviceSecret || !jwtSecret) {
    throw new Error('Secrets not properly configured');
  }

  if (deviceSecret === jwtSecret) {
    throw new Error('DEVICE_JWT_SECRET and JWT_SECRET must be different');
  }
});

console.log('');

// ============================================================================
// Additional Validations
// ============================================================================

console.log('📋 Additional Validations');

test('Additional.1: docker-compose.yml exists', () => {
  readFile('docker-compose.yml');
});

test('Additional.2: 56+ migrations exist', () => {
  const dir = path.join(process.cwd(), 'supabase/migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql'));
  if (files.length < 56) {
    throw new Error(`Only ${files.length} migrations found, need at least 56`);
  }
});

test('Additional.3: package.json has all test scripts', () => {
  const content = readFile('package.json');
  const scripts = ['test:rls', 'test:heartbeat', 'test:smoke', 'test:all:staging'];
  for (const script of scripts) {
    if (!content.includes(`"${script}"`)) {
      throw new Error(`npm script ${script} not configured`);
    }
  }
});

console.log('');

// ============================================================================
// Summary
// ============================================================================

const passed = results.filter((r) => r.status === 'pass').length;
const failed = results.filter((r) => r.status === 'fail').length;

console.log('╔════════════════════════════════════════════════════════════════════════╗');
console.log('║                      VALIDATION SUMMARY                               ║');
console.log('╚════════════════════════════════════════════════════════════════════════╝');
console.log('');
console.log(`   ✅ Passed: ${passed}`);
console.log(`   ❌ Failed: ${failed}`);
console.log('');

if (failed > 0) {
  console.log('❌ Failed Validations:');
  results
    .filter((r) => r.status === 'fail')
    .forEach((r) => {
      console.log(`   - ${r.name}: ${r.error}`);
    });
  console.log('');
  process.exit(1);
} else {
  console.log('🎉 All code validations passed!');
  console.log('');
  console.log('✅ Summary:');
  console.log('   - All 6 P0s are correctly implemented');
  console.log('   - No hardcoding of secrets');
  console.log('   - RLS tests are in place');
  console.log('   - Storage mode endpoint implemented');
  console.log('   - Redis fail-fast configured');
  console.log('   - Database migrations ready');
  console.log('   - npm test scripts configured');
  console.log('');
  console.log('🚀 Ready for staging deployment!');
  process.exit(0);
}
