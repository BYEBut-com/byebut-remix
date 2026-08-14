/**
 * Test Script for Cloudflare R2 Connection
 * 
 * This script tests the R2 service connectivity and basic operations
 * using AWS SDK directly without importing TypeScript modules
 * 
 * Usage: node test-r2-connection.js
 */

import dotenv from 'dotenv';
import { S3Client, PutObjectCommand, ListObjectsV2Command, HeadObjectCommand } from '@aws-sdk/client-s3';

// Load environment variables
dotenv.config();

console.log('='.repeat(60));
console.log('CLOUDFLARE R2 CONNECTION TEST');
console.log('='.repeat(60));

// Configuration
const accountId = process.env.R2_ACCOUNT_ID;
const accessKeyId = process.env.R2_ACCESS_KEY_ID;
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
const bucket = process.env.R2_BUCKET || 'byebut-com';
const endpoint = process.env.R2_ENDPOINT || `https://${accountId}.r2.cloudflarestorage.com`;

async function testR2Connection() {
  try {
    // Check if credentials are set
    console.log('\n🔍 Step 1: Checking Credentials');
    console.log('-'.repeat(40));
    
    if (!accountId || !accessKeyId || !secretAccessKey) {
      console.log('❌ R2 environment variables are not set');
      console.log('Please add the following to your .env file:');
      console.log('  R2_ACCOUNT_ID=your_account_id');
      console.log('  R2_ACCESS_KEY_ID=your_access_key_id');
      console.log('  R2_SECRET_ACCESS_KEY=your_secret_access_key');
      console.log('  R2_BUCKET=byebut');
      console.log('  R2_ENDPOINT=https://your-account-id.r2.cloudflarestorage.com');
      return;
    }

    console.log('✅ Credentials loaded');
    console.log('Account ID:', accountId);
    console.log('Bucket:', bucket);
    console.log('Endpoint:', endpoint);

    // Initialize S3 Client
    console.log('\n🔍 Step 2: Initializing S3 Client');
    console.log('-'.repeat(40));
    
    const s3Client = new S3Client({
      region: 'auto',
      endpoint: endpoint,
      credentials: {
        accessKeyId: accessKeyId,
        secretAccessKey: secretAccessKey,
      },
    });
    console.log('✅ S3 Client initialized');

    // Test 1: List Files (Health Check)
    console.log('\n🔍 Step 3: Listing Files in Bucket');
    console.log('-'.repeat(40));
    
    try {
      const listCommand = new ListObjectsV2Command({
        Bucket: bucket,
        MaxKeys: 10,
      });
      const listResponse = await s3Client.send(listCommand);
      const files = listResponse.Contents || [];
      console.log(`✅ Found ${files.length} files in bucket`);
      
      if (files.length > 0) {
        console.log('Sample files:');
        files.slice(0, 3).forEach(file => {
          console.log(`  - ${file.Key} (${file.Size} bytes)`);
        });
      }
    } catch (error) {
      console.log('❌ Failed to list files:', error.message);
      console.log('This might mean the bucket does not exist yet');
      console.log('Please create the bucket in Cloudflare Dashboard first');
      return;
    }

    // Test 2: Upload Test File
    console.log('\n🔍 Step 4: Uploading Test File');
    console.log('-'.repeat(40));
    
    const testKey = `test/test-file-${Date.now()}.txt`;
    const testContent = 'Hello from ByeBut R2 test!';
    
    try {
      const putCommand = new PutObjectCommand({
        Bucket: bucket,
        Key: testKey,
        Body: testContent,
        ContentType: 'text/plain',
        Metadata: {
          test: 'true',
          timestamp: new Date().toISOString(),
        },
      });
      await s3Client.send(putCommand);
      console.log('✅ File uploaded successfully:', testKey);
    } catch (error) {
      console.log('❌ Failed to upload file:', error.message);
      return;
    }

    // Test 3: Verify File Exists
    console.log('\n🔍 Step 5: Verifying File Exists');
    console.log('-'.repeat(40));
    
    try {
      const headCommand = new HeadObjectCommand({
        Bucket: bucket,
        Key: testKey,
      });
      await s3Client.send(headCommand);
      console.log('✅ File exists and is accessible');
    } catch (error) {
      console.log('❌ File does not exist or is not accessible:', error.message);
      return;
    }

    // Test 4: List Test Files
    console.log('\n🔍 Step 6: Listing Test Files');
    console.log('-'.repeat(40));
    
    try {
      const listTestCommand = new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: 'test/',
        MaxKeys: 10,
      });
      const listTestResponse = await s3Client.send(listTestCommand);
      const testFiles = listTestResponse.Contents || [];
      console.log(`✅ Found ${testFiles.length} test files`);
      testFiles.forEach(file => {
        console.log(`  - ${file.Key}`);
      });
    } catch (error) {
      console.log('❌ Failed to list test files:', error.message);
    }

    console.log('\n' + '='.repeat(60));
    console.log('✅ ALL TESTS PASSED');
    console.log('='.repeat(60));
    console.log('\nR2 is properly configured and ready to use!');
    console.log('\nNext steps:');
    console.log('1. Configure CORS settings in Cloudflare Dashboard');
    console.log('2. Set up custom domain (optional)');
    console.log('3. Test binary upload workflow');

  } catch (error) {
    console.error('\n❌ TEST FAILED');
    console.error('Error:', error.message);
    console.error('\nTroubleshooting:');
    console.error('1. Verify R2 credentials in .env file');
    console.error('2. Check that the bucket exists in Cloudflare Dashboard');
    console.error('3. Ensure API token has correct permissions');
    console.error('4. Check network connectivity');
    process.exit(1);
  }
}

testR2Connection();
