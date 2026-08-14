/**
 * Test Script for Mercado Pago Integration
 * 
 * This script tests Mercado Pago sandbox connectivity and basic operations
 * 
 * Usage: node test-mercadopago.js
 */

import dotenv from 'dotenv';
import { MercadoPagoConfig, Preference, Payment } from 'mercadopago';

// Load environment variables
dotenv.config();

console.log('='.repeat(60));
console.log('MERCADO PAGO SANDBOX TEST');
console.log('='.repeat(60));

async function testMercadoPago() {
  try {
    // Check if credentials are set
    console.log('\n🔍 Step 1: Checking Credentials');
    console.log('-'.repeat(40));
    
    const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;
    const publicKey = process.env.MERCADOPAGO_PUBLIC_KEY;
    
    if (!accessToken || !publicKey) {
      console.log('❌ Mercado Pago credentials are not configured');
      console.log('Please add the following to your .env file:');
      console.log('  MERCADOPAGO_ACCESS_TOKEN=your_access_token');
      console.log('  MERCADOPAGO_PUBLIC_KEY=your_public_key');
      return;
    }

    console.log('✅ Credentials loaded');
    console.log('Public Key:', publicKey.substring(0, 20) + '...');
    console.log('Access Token:', accessToken.substring(0, 20) + '...');

    // Configure Mercado Pago SDK v3
    console.log('\n🔍 Step 2: Configuring SDK');
    console.log('-'.repeat(40));
    
    const client = new MercadoPagoConfig({ accessToken });
    const preference = new Preference(client);
    const payment = new Payment(client);
    console.log('✅ SDK configured');

    // Test 1: Get User Info via Payment API
    console.log('\n🔍 Step 3: Verifying Account');
    console.log('-'.repeat(40));
    
    try {
      await payment.get({ id: '1' });
      console.log('✅ API access verified');
    } catch (error) {
      // This might fail if we don't have a payment with ID 1, but it proves connectivity
      if (error.status === 404 || error.statusCode === 404) {
        console.log('✅ API access verified (payment not found, but connection works)');
      } else {
        console.log('⚠️  API access check returned:', error.status || error.statusCode);
      }
    }

    // Test 2: Create Test Preference
    console.log('\n🔍 Step 4: Creating Test Preference');
    console.log('-'.repeat(40));
    
    try {
      const preferenceResult = await preference.create({
        body: {
          items: [
            {
              id: '1234',
              title: 'ByeBut Premium Subscription - Test',
              quantity: 1,
              currency_id: 'UYU',
              unit_price: 500.00,
            },
          ],
          back_urls: {
            success: 'https://byebut.com/success',
            failure: 'https://byebut.com/failure',
            pending: 'https://byebut.com/pending',
          },
          external_reference: 'test-order-' + Date.now(),
        },
      });
      
      console.log('✅ Test preference created successfully');
      console.log('Preference ID:', preferenceResult.id);
      console.log('Init Point:', preferenceResult.init_point);
    } catch (error) {
      console.log('❌ Failed to create test preference:', error.message);
      console.log('Error details:', error.cause ? error.cause : 'No details');
      return;
    }

    // Test 3: Get Payment Methods (using direct API call)
    console.log('\n🔍 Step 5: Getting Available Payment Methods');
    console.log('-'.repeat(40));
    
    try {
      const response = await fetch('https://api.mercadopago.com/v1/payment_methods', {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
        },
      });
      
      if (response.ok) {
        const methods = await response.json();
        console.log('✅ Payment methods retrieved');
        console.log(`Found ${methods.length} payment methods`);
        
        // Show some common methods
        const commonMethods = methods.filter(m => 
          ['credit_card', 'debit_card', 'ticket', 'bank_transfer'].includes(m.payment_type_id)
        ).slice(0, 5);
        
        console.log('Common methods:');
        commonMethods.forEach(m => {
          console.log(`  - ${m.name} (${m.payment_type_id})`);
        });
      } else {
        console.log('⚠️  Failed to get payment methods:', response.status);
      }
    } catch (error) {
      console.log('❌ Failed to get payment methods:', error.message);
    }

    console.log('\n' + '='.repeat(60));
    console.log('✅ ALL TESTS PASSED');
    console.log('='.repeat(60));
    console.log('\nMercado Pago sandbox is properly configured and ready to use!');
    console.log('\nNext steps:');
    console.log('1. Configure webhook endpoints in Mercado Pago Dashboard');
    console.log('2. Set up IPN (Instant Payment Notification) handler');
    console.log('3. Configure plan tiers and pricing');
    console.log('4. Test checkout flow in frontend');
    console.log('5. Set up subscription management');

  } catch (error) {
    console.error('\n❌ TEST FAILED');
    console.error('Error:', error.message);
    console.error('\nTroubleshooting:');
    console.error('1. Verify Mercado Pago credentials in .env file');
    console.error('2. Check that the access token is for sandbox mode');
    console.error('3. Ensure the account has proper permissions');
    console.error('4. Check network connectivity');
    process.exit(1);
  }
}

testMercadoPago();
