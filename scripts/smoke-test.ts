/**
 * Smoke Test Script for ByeBut MVP
 * 
 * This script validates that all critical services are running and accessible.
 * Run this after deployment to verify the system is operational.
 * 
 * Usage:
 *   node --import tsx scripts/smoke-test.ts
 * 
 * Environment variables required:
 *   - API_BASE_URL: Backend API URL (default: http://localhost:3002)
 *   - FRONTEND_URL: Frontend URL (default: http://localhost:3000)
 *   - RUST_SIDECAR_URL: Rust sidecar URL (default: http://localhost:8080)
 */

import http from 'http';

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3002';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
const RUST_SIDECAR_URL = process.env.RUST_SIDECAR_URL || 'http://localhost:8080';

interface TestResult {
  name: string;
  status: 'pass' | 'fail' | 'skip';
  duration: number;
  error?: string;
}

const results: TestResult[] = [];

async function httpGet(url: string, timeout = 5000): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    
    const req = http.get(url, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        resolve({ status: res.statusCode || 0, body: data });
      });
    });

    req.on('error', reject);
    req.setTimeout(timeout, () => {
      req.destroy();
      reject(new Error(`Request timeout after ${timeout}ms`));
    });
  });
}

async function runTest(name: string, testFn: () => Promise<void>): Promise<void> {
  const startTime = Date.now();
  try {
    await testFn();
    const duration = Date.now() - startTime;
    results.push({ name, status: 'pass', duration });
    console.log(`✅ ${name} (${duration}ms)`);
  } catch (error) {
    const duration = Date.now() - startTime;
    const errorMessage = error instanceof Error ? error.message : String(error);
    results.push({ name, status: 'fail', duration, error: errorMessage });
    console.log(`❌ ${name} (${duration}ms) - ${errorMessage}`);
  }
}

async function main() {
  console.log('🔍 ByeBut MVP Smoke Test\n');
  console.log('=====================================\n');
  console.log(`API Base URL: ${API_BASE_URL}`);
  console.log(`Frontend URL: ${FRONTEND_URL}`);
  console.log(`Rust Sidecar URL: ${RUST_SIDECAR_URL}\n`);
  console.log('=====================================\n');

  // Test 1: Backend Health Check
  await runTest('Backend Health Check', async () => {
    const response = await httpGet(`${API_BASE_URL}/api/monitoring/health`);
    if (response.status !== 200) {
      throw new Error(`Expected status 200, got ${response.status}`);
    }
    const body = JSON.parse(response.body);
    if (body.status !== 'healthy') {
      throw new Error(`Expected status 'healthy', got '${body.status}'`);
    }
  });

  // Test 2: Backend Metrics Endpoint
  await runTest('Backend Metrics Endpoint', async () => {
    const response = await httpGet(`${API_BASE_URL}/api/monitoring/metrics`);
    if (response.status !== 200) {
      throw new Error(`Expected status 200, got ${response.status}`);
    }
  });

  // Test 3: Rust Sidecar Health Check
  await runTest('Rust Sidecar Health Check', async () => {
    const response = await httpGet(`${RUST_SIDECAR_URL}/health`);
    if (response.status !== 200) {
      throw new Error(`Expected status 200, got ${response.status}`);
    }
  });

  // Test 4: Rust Sidecar Swarm Status
  await runTest('Rust Sidecar Swarm Status', async () => {
    const response = await httpGet(`${RUST_SIDECAR_URL}/api/swarm/status`);
    if (response.status !== 200) {
      throw new Error(`Expected status 200, got ${response.status}`);
    }
  });

  // Test 5: Frontend Accessibility
  await runTest('Frontend Accessibility', async () => {
    const response = await httpGet(FRONTEND_URL);
    if (response.status !== 200) {
      throw new Error(`Expected status 200, got ${response.status}`);
    }
    if (!response.body.includes('<!DOCTYPE html>')) {
      throw new Error('Response does not appear to be HTML');
    }
  });

  // Test 6: Child Devices API Endpoint
  await runTest('Child Devices API Endpoint', async () => {
    const response = await httpGet(`${API_BASE_URL}/api/child-devices`);
    // May return 401 if not authenticated, but should not return 404/500
    if (response.status === 404 || response.status >= 500) {
      throw new Error(`Endpoint not available (status ${response.status})`);
    }
  });

  // Test 7: Screen Time API Endpoint
  await runTest('Screen Time API Endpoint', async () => {
    const response = await httpGet(`${API_BASE_URL}/api/child-devices/test-id/screen-time`);
    // May return 404 if device doesn't exist, but should not return 500
    if (response.status >= 500) {
      throw new Error(`Endpoint error (status ${response.status})`);
    }
  });

  // Print Summary
  console.log('\n=====================================');
  console.log('📊 Test Summary:\n');
  
  const passed = results.filter(r => r.status === 'pass').length;
  const failed = results.filter(r => r.status === 'fail').length;
  const skipped = results.filter(r => r.status === 'skip').length;
  
  console.log(`   Passed: ${passed}`);
  console.log(`   Failed: ${failed}`);
  console.log(`   Skipped: ${skipped}`);
  
  if (failed > 0) {
    console.log('\n❌ Failed Tests:');
    results.filter(r => r.status === 'fail').forEach(r => {
      console.log(`   - ${r.name}: ${r.error}`);
    });
  }
  
  const totalDuration = results.reduce((sum, r) => sum + r.duration, 0);
  console.log(`\n⏱️  Total Duration: ${totalDuration}ms`);
  
  if (failed === 0) {
    console.log('\n🎉 All smoke tests passed! System is operational.');
    process.exit(0);
  } else {
    console.log('\n⚠️  Some smoke tests failed. Please review the errors above.');
    process.exit(1);
  }
}

main().catch(err => {
  console.error('\n❌ Smoke test runner failed:', err);
  process.exit(1);
});
