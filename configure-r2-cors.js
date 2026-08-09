/**
 * Configure CORS for Cloudflare R2 Bucket
 * 
 * This script configures CORS settings for the R2 bucket using Cloudflare API
 * 
 * Usage: node configure-r2-cors.js
 */

import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

console.log('='.repeat(60));
console.log('CLOUDFLARE R2 CORS CONFIGURATION');
console.log('='.repeat(60));

// Configuration
const accountId = process.env.R2_ACCOUNT_ID;
const apiToken = process.env.CLOUDFLARE_API_TOKEN;
const bucket = process.env.R2_BUCKET || 'byebut-com';

async function configureCORS() {
  try {
    // Check if credentials are set
    console.log('\n🔍 Step 1: Checking Credentials');
    console.log('-'.repeat(40));
    
    if (!accountId || !apiToken) {
      console.log('❌ Cloudflare credentials are not set');
      console.log('Please add the following to your .env file:');
      console.log('  CLOUDFLARE_API_TOKEN=your_api_token');
      console.log('  R2_ACCOUNT_ID=your_account_id');
      return;
    }

    console.log('✅ Credentials loaded');
    console.log('Account ID:', accountId);
    console.log('Bucket:', bucket);

    // CORS Configuration
    console.log('\n🔍 Step 2: Configuring CORS');
    console.log('-'.repeat(40));
    
    const corsConfig = {
      "rules": [
        {
          "allowed": {
            "origins": ["*"],
            "methods": ["GET", "PUT", "POST", "DELETE", "HEAD"],
            "headers": ["*"]
          },
          "expose_headers": ["ETag", "Content-Length", "Content-Type"],
          "max_age_seconds": 3600
        }
      ]
    };

    console.log('CORS Configuration:');
    console.log(JSON.stringify(corsConfig, null, 2));

    // Configure CORS using Cloudflare API
    const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/r2/buckets/${bucket}/cors`;
    
    console.log('\n🔍 Step 3: Sending CORS Configuration');
    console.log('-'.repeat(40));
    console.log('URL:', url);

    const response = await fetch(url, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(corsConfig),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.log('❌ Failed to configure CORS');
      console.log('Status:', response.status);
      console.log('Response:', errorText);
      return;
    }

    const result = await response.json();
    console.log('✅ CORS configured successfully');
    console.log('Response:', JSON.stringify(result, null, 2));

    console.log('\n' + '='.repeat(60));
    console.log('✅ CORS CONFIGURATION COMPLETED');
    console.log('='.repeat(60));
    console.log('\nCORS is now configured for the bucket:', bucket);
    console.log('\nAllowed Origins: *');
    console.log('Allowed Methods: GET, PUT, POST, DELETE, HEAD');
    console.log('Allowed Headers: *');
    console.log('Max Age: 3600 seconds');

  } catch (error) {
    console.error('\n❌ CONFIGURATION FAILED');
    console.error('Error:', error.message);
    console.error('\nTroubleshooting:');
    console.error('1. Verify CLOUDFLARE_API_TOKEN in .env file');
    console.error('2. Check that the API token has R2 Edit permissions');
    console.error('3. Verify the bucket exists');
    console.error('4. Check network connectivity');
    process.exit(1);
  }
}

configureCORS();
