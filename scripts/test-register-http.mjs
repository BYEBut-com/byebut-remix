#!/usr/bin/env node
/**
 * Test device registration via HTTP (simulates device agent)
 */

async function testRegister() {
  const payload = {
    device_name: "Test Laptop HTTP",
    platform: "windows",
    parent_user_id: "1fae075c-2540-4cb8-8b01-effde2222d7e",
    public_key: "a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6a7b8c9d0e1f2"
  };

  console.log('🔍 Testing device registration via HTTP...\n');
  console.log('📤 Sending:', JSON.stringify(payload, null, 2));

  try {
    const response = await fetch('http://localhost:3102/api/child-devices/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    console.log(`\n📥 Response (${response.status}):`);
    console.log(JSON.stringify(data, null, 2));

    if (response.status === 201) {
      console.log('\n✅ Registration successful!');
      console.log(`   Device ID: ${data.device_id}`);
      console.log(`   Device Token: ${data.device_token?.substring(0, 20)}...`);
      console.log(`   Registration Code: ${data.registration_code}`);
      return true;
    } else {
      console.log('\n❌ Registration failed');
      return false;
    }
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    return false;
  }
}

await testRegister();
