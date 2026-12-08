/**
 * Simple test script for /api/checkout route
 *
 * Tests:
 * 1. Returns 401 for unauthenticated requests
 * 2. Returns appropriate structure for authenticated requests (requires valid token)
 */

const http = require('http');

function testUnauthorized() {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: 'localhost',
        port: 3000,
        path: '/api/checkout',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(data);
            if (res.statusCode === 401) {
              console.log('✅ Test 1 PASSED: Returns 401 for unauthenticated request');
              console.log('   Response:', parsed);
              resolve();
            } else {
              console.log('❌ Test 1 FAILED: Expected 401, got', res.statusCode);
              console.log('   Response:', parsed);
              reject(new Error('Wrong status code'));
            }
          } catch (e) {
            console.log('❌ Test 1 FAILED: Could not parse response');
            console.log('   Raw response:', data);
            reject(e);
          }
        });
      }
    );

    req.on('error', (e) => {
      console.log('❌ Test 1 FAILED: Network error -', e.message);
      console.log('   Make sure Next.js is running on port 3000: npm run dev');
      reject(e);
    });

    req.end(
      JSON.stringify({
        billingCycle: 'monthly',
        currency: 'USD',
      })
    );
  });
}

async function runTests() {
  console.log('Testing /api/checkout route...\n');

  try {
    await testUnauthorized();

    console.log('\n✅ All basic tests passed!');
    console.log('\n📝 Note: Full end-to-end test requires:');
    console.log('   1. Valid Supabase auth token');
    console.log('   2. Backend running on port 3002');
    console.log('   3. Mercado Pago credentials configured');
    console.log('\nTo test with authentication, use:');
    console.log('   curl -X POST http://localhost:3100/api/checkout \\');
    console.log('     -H "Authorization: Bearer <your-token>" \\');
    console.log('     -H "Content-Type: application/json"');

    process.exit(0);
  } catch (error) {
    console.log('\n❌ Tests failed');
    process.exit(1);
  }
}

runTests();
