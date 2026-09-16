/**
 * Mercado Pago Smoke Tests
 * 
 * Quick verification tests for core Mercado Pago functionality.
 * These tests use simulation mode to avoid real payment operations.
 * 
 * Run with: FORCE_SIMULATION_MODE=true node server/services/mercadoPago/smoke-tests.ts
 */

import mercadoPago from '../mercadoPago.js';
import { refundPayment } from '../mercadoPago.js';
import { pathToFileURL } from 'node:url';

// ─── Test Configuration ───────────────────────────────────────────────────────

const TEST_CONFIG = {
  simulationMode: process.env.FORCE_SIMULATION_MODE === 'true',
  testEmail: 'test@example.com',
  testExternalRef: `test-${Date.now()}`,
};

console.log('🧪 Mercado Pago Smoke Tests');
console.log('===========================');
console.log(`Simulation Mode: ${TEST_CONFIG.simulationMode ? '✅ ENABLED' : '❌ DISABLED (RISKY!)'}`);
console.log('');

if (!TEST_CONFIG.simulationMode) {
  console.error('⚠️  WARNING: Tests should run in simulation mode!');
  console.error('Set FORCE_SIMULATION_MODE=true to enable safe testing.');
  process.exit(1);
}

// ─── Test 1: Family Subscription Creation ────────────────────────────────────

async function testFamilySubscription() {
  console.log('📋 Test 1: Family Subscription Creation');
  console.log('----------------------------------------');
  
  try {
    const result = await mercadoPago.createFamilySubscription({
      payerEmail: TEST_CONFIG.testEmail,
      billingCycle: 'monthly',
      currency: 'USD',
      externalReference: TEST_CONFIG.testExternalRef,
    });
    
    console.log('✅ Family subscription created successfully');
    console.log(`   ID: ${result.id}`);
    console.log(`   Preapproval Plan ID: ${result.preapprovalPlanId}`);
    console.log(`   Status: ${result.status}`);
    console.log(`   Init Point: ${result.initPoint}`);
    console.log('');
    
    return result;
  } catch (error) {
    console.error('❌ Family subscription test failed:', error);
    throw error;
  }
}

// ─── Test 2: Webhook Processing ───────────────────────────────────────────────

async function testWebhookProcessing() {
  console.log('📋 Test 2: Webhook Processing');
  console.log('------------------------------');
  
  try {
    // Simulate a payment webhook payload
    const mockWebhookPayload = {
      id: `123456789-${Date.now()}`,
      action: 'payment.created',
      data: {
        id: `payment-${Date.now()}`,
      },
      date_created: new Date().toISOString(),
      type: 'payment',
      api_version: 'v1',
      topic: 'preapproval_plan',
      resource: 'plan',
      receivedAt: new Date(),
    } as any;
    
    const result = await mercadoPago.processWebhook(mockWebhookPayload);
    
    if (!result.handled) {
      throw new Error(`Webhook was not handled: ${result.action}`);
    }

    console.log('✅ Webhook processed successfully');
    console.log(`   Result:`, result);
    console.log('');
    
    return result;
  } catch (error) {
    console.error('❌ Webhook processing test failed:', error);
    throw error;
  }
}

// ─── Test 3: Simple Refund ───────────────────────────────────────────────────

async function testRefund() {
  console.log('📋 Test 3: Simple Refund');
  console.log('-------------------------');
  
  try {
    const mockPaymentId = `payment-${Date.now()}`;
    const result = await refundPayment(mockPaymentId);

    if (result.status !== 'refunded') {
      throw new Error(`Unexpected refund status: ${result.status}`);
    }

    console.log('✅ Refund processed successfully');
    console.log(`   Payment ID: ${mockPaymentId}`);
    console.log(`   Status: ${result.status}`);
    console.log('');

    return result;
  } catch (error) {
    console.error('❌ Refund test failed:', error);
    throw error;
  }
}

// ─── Run All Tests ───────────────────────────────────────────────────────────

async function runSmokeTests() {
  console.log('Starting smoke tests...\n');
  
  const results = {
    familySubscription: null as any,
    webhookProcessing: null as any,
    refund: null as any,
  };
  
  try {
    // Test 1: Family Subscription
    results.familySubscription = await testFamilySubscription();
    
    // Test 2: Webhook Processing
    results.webhookProcessing = await testWebhookProcessing();
    
    // Test 3: Refund
    results.refund = await testRefund();
    
    console.log('🎉 All smoke tests passed successfully!');
    console.log('======================================');
    console.log('');
    console.log('Summary:');
    console.log(`✅ Family Subscription: ${results.familySubscription.id}`);
    console.log(`✅ Webhook Processing: ${results.webhookProcessing.action}`);
    console.log(`✅ Refund: ${results.refund.status}`);
    console.log('');
    
    process.exit(0);
  } catch (error) {
    console.error('');
    console.error('💥 Smoke tests failed!');
    console.error('====================');
    console.error('');
    console.error('Results:');
    console.log(`Family Subscription: ${results.familySubscription ? '✅' : '❌'}`);
    console.log(`Webhook Processing: ${results.webhookProcessing ? '✅' : '❌'}`);
    console.log(`Refund: ${results.refund ? '✅' : '❌'}`);
    console.error('');
    
    process.exit(1);
  }
}

// Run tests if executed directly
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runSmokeTests();
}

export { testFamilySubscription, testWebhookProcessing, testRefund, runSmokeTests };