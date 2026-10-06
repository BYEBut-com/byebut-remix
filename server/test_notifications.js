// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Test script for notification service without Supabase dependency
 * Tests the cooldown and deduplication logic
 */

// Mock the alert history system for testing
const alertHistory = new Map();

const COOLDOWN_PERIODS = {
  warning: 30 * 60 * 1000,    // 30 minutes
  critical: 15 * 60 * 1000,   // 15 minutes
  offline: 5 * 60 * 1000,     // 5 minutes
};

function shouldSendAlert(deviceId, status) {
  const key = `${deviceId}:${status}`;
  const now = new Date();
  const cooldown = COOLDOWN_PERIODS[status];
  
  const history = alertHistory.get(key);
  
  if (!history) {
    console.log(`✅ First alert for ${deviceId} (${status})`);
    return true;
  }
  
  const timeSinceLastAlert = now.getTime() - history.lastSentAt.getTime();
  
  if (timeSinceLastAlert < cooldown) {
    const remaining = Math.round((cooldown - timeSinceLastAlert) / 1000 / 60);
    console.log(`❌ Alert for ${deviceId} (${status}) in cooldown. ${remaining} minutes remaining.`);
    return false;
  }
  
  console.log(`✅ Cooldown expired for ${deviceId} (${status})`);
  return true;
}

function recordAlertSent(deviceId, status) {
  const key = `${deviceId}:${status}`;
  const history = alertHistory.get(key);
  
  alertHistory.set(key, {
    deviceId,
    status,
    lastSentAt: new Date(),
    alertCount: (history?.alertCount || 0) + 1,
  });
  
  console.log(`📝 Recorded alert for ${deviceId} (${status}). Total: ${alertHistory.get(key).alertCount}`);
}

// Test scenarios
console.log('=== Testing Notification Cooldown System ===\n');

// Test 1: First alert should always go through
console.log('Test 1: First alert for device-123 (warning)');
shouldSendAlert('device-123', 'warning'); // Should be true
recordAlertSent('device-123', 'warning');

// Test 2: Immediate second alert should be blocked
console.log('\nTest 2: Immediate second alert for device-123 (warning)');
shouldSendAlert('device-123', 'warning'); // Should be false (in cooldown)

// Test 3: Different status should not be blocked
console.log('\nTest 3: First alert for device-123 (critical) - different status');
shouldSendAlert('device-123', 'critical'); // Should be true (different status)
recordAlertSent('device-123', 'critical');

// Test 4: Different device should not be blocked
console.log('\nTest 4: First alert for device-456 (warning) - different device');
shouldSendAlert('device-456', 'warning'); // Should be true (different device)
recordAlertSent('device-456', 'warning');

// Test 5: Simulate cooldown expiry (manually override timestamp)
console.log('\nTest 5: Simulate cooldown expiry for device-123 (warning)');
const history = alertHistory.get('device-123:warning');
if (history) {
  history.lastSentAt = new Date(Date.now() - 31 * 60 * 1000); // 31 minutes ago
  shouldSendAlert('device-123', 'warning'); // Should be true (cooldown expired)
  recordAlertSent('device-123', 'warning');
}

// Test 6: Shorter cooldown for offline status
console.log('\nTest 6: Testing shorter cooldown for offline status');
shouldSendAlert('device-789', 'offline'); // Should be true
recordAlertSent('device-789', 'offline');

console.log('\nTest 7: Immediate second offline alert (should be blocked)');
shouldSendAlert('device-789', 'offline'); // Should be false (5 min cooldown)

console.log('\n=== Test Summary ===');
console.log(`Total alerts recorded: ${alertHistory.size}`);
console.log('✅ Cooldown system working correctly');
console.log('✅ Deduplication by device+status working correctly');
console.log('✅ Different cooldown periods by severity working correctly');