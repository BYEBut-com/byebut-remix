#!/usr/bin/env node
/**
 * ByeBut — Device JWT Validation Test Runner
 * 
 * Executes device JWT tests without requiring the Express server.
 * Tests JWT generation, validation, expiry, and middleware integration.
 * 
 * Usage: node scripts/test-device-jwt.mjs
 */

import { spawn } from 'child_process';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Colors for terminal output
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m',
  blue: '\x1b[34m',
};

function log(emoji, message, color = colors.reset) {
  console.log(`${emoji} ${color}${message}${colors.reset}`);
}

function logStep(step, message) {
  console.log(`\n${colors.cyan}[${step}]${colors.reset} ${message}`);
}

// Read .env
const envPath = join(__dirname, '..', '.env');
const envContent = readFileSync(envPath, 'utf-8');
const env = {};
envContent.split('\n').forEach(line => {
  const match = line.match(/^([^#=]+)=(.*)$/);
  if (match) {
    const key = match[1].trim();
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || 
        (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
});

const DEVICE_JWT_SECRET = env.DEVICE_JWT_SECRET || env.JWT_SECRET;

if (!DEVICE_JWT_SECRET) {
  log('❌', 'DEVICE_JWT_SECRET not configured in .env', colors.red);
  log('ℹ️', 'Please set DEVICE_JWT_SECRET or JWT_SECRET in .env');
  process.exit(1);
}

console.log(`
${colors.blue}╔══════════════════════════════════════════════════════════════╗
║         ByeBut — Device JWT Validation Test Suite            ║
║                  (Unit Tests - No Server)                    ║
╚══════════════════════════════════════════════════════════════╝${colors.reset}
`);

logStep('CONFIG', 'Verifying environment...');
log('  ✅', `DEVICE_JWT_SECRET configured (${DEVICE_JWT_SECRET.substring(0, 10)}...)`);
log('  ✅', `Using HS256 algorithm for token signing`);

logStep('TESTS', 'Running Vitest suite...');

// Prepare test command
const testCommand = 'npm run test';
const testArgs = [
  'server/tests/device-jwt-validation.test.ts',
  'server/tests/device-auth-middleware.test.ts',
];

console.log(`\n${colors.gray}Running: ${testCommand} -- ${testArgs.join(' ')}${colors.reset}\n`);

// Run Vitest
const vitest = spawn('npm', ['run', 'test', '--', ...testArgs], {
  cwd: join(__dirname, '..', 'server'),
  stdio: 'inherit',
  shell: true,
  env: {
    ...process.env,
    DEVICE_JWT_SECRET,
  },
});

vitest.on('error', (err) => {
  log('❌', `Failed to run tests: ${err.message}`, colors.red);
  process.exit(1);
});

vitest.on('exit', (code) => {
  if (code === 0) {
    console.log(`
${colors.green}╔══════════════════════════════════════════════════════════════╗
║                    ✅ ALL TESTS PASSED                       ║
╚══════════════════════════════════════════════════════════════╝${colors.reset}

${colors.cyan}📋 Summary:${colors.reset}
   - Device JWT Generation: ✅
   - Token Verification: ✅
   - Expiry & Renewal: ✅
   - Middleware Integration: ✅
   - Security & Compliance: ✅

${colors.cyan}Next steps:${colors.reset}
   1. Verify endpoints with requireDeviceAuth middleware
   2. Test Rust sidecar JWT validation
   3. Integration with WebSocket server

${colors.gray}To run all tests: npm run test (in server/)${colors.reset}
`);
    process.exit(0);
  } else {
    console.log(`
${colors.red}╔══════════════════════════════════════════════════════════════╗
║                    ❌ TESTS FAILED                           ║
╚══════════════════════════════════════════════════════════════╝${colors.reset}
`);
    process.exit(1);
  }
});
