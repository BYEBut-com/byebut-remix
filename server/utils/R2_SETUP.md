# Cloudflare R2 Setup Guide

## Overview

This guide covers the setup and configuration of Cloudflare R2 for binary distribution and GDPR-compliant data exports.

**Requirements:**

- GDPR Art. 20 (Data Portability) - Requirement 2.5
- Binary distribution with SHA-256 checksums - Requirement 6.1
- Malware scan storage - Requirement 7.5

---

## Prerequisites

1. Cloudflare account with R2 access
2. R2 bucket created in Cloudflare Dashboard
3. API token with "Object Read & Write" permissions

---

## Step 1: Create R2 Bucket

1. Log in to [Cloudflare Dashboard](https://dash.cloudflare.com)
2. Navigate to **R2** → **Create bucket**
3. Choose a bucket name (e.g., `byebut-storage`)
4. Select a region (auto-selected)
5. Click **Create bucket**

---

## Step 2: Generate API Credentials

1. In R2 dashboard, click **Manage R2 API Tokens**
2. Click **Create API token**
3. Configure token:
   - **Token Name**: `byebut-backend-production`
   - **Permissions**: `Object Read & Write`
   - **Bucket**: Select your bucket or choose "All buckets"
4. Click **Create API token**
5. **IMPORTANT**: Copy the credentials immediately (they won't be shown again):
   - `Account ID`
   - `Access Key ID`
   - `Secret Access Key`

---

## Step 3: Configure Environment Variables

Add the following to your `.env` file:

```bash
# Cloudflare R2 Configuration
R2_ACCOUNT_ID=your_r2_account_id_here
R2_ACCESS_KEY_ID=your_r2_access_key_here
R2_SECRET_ACCESS_KEY=your_r2_secret_key_here
R2_BUCKET=byebut-storage
R2_ENDPOINT=https://your_account.r2.cloudflarestorage.com
R2_PUBLIC_BASE_URL=https://your_account.r2.cloudflarestorage.com/bucket

# Optional: Cloudflare API token for advanced features
CLOUDFLARE_API_TOKEN=your_cloudflare_api_token_here
```

### Environment Variable Reference

| Variable               | Required | Description                | Example                                         |
| ---------------------- | -------- | -------------------------- | ----------------------------------------------- |
| `R2_ACCOUNT_ID`        | ✅ Yes   | Your Cloudflare account ID | `3855e5c720be5faa832a4e663172a56e`              |
| `R2_ACCESS_KEY_ID`     | ✅ Yes   | S3-compatible access key   | `a1b2c3d4e5f6...`                               |
| `R2_SECRET_ACCESS_KEY` | ✅ Yes   | S3-compatible secret key   | `x9y8z7w6v5u4...`                               |
| `R2_BUCKET`            | ✅ Yes   | Bucket name                | `byebut-storage`                                |
| `R2_ENDPOINT`          | ⚠️ Auto  | S3 endpoint URL            | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
| `R2_PUBLIC_BASE_URL`   | ❌ No    | Public URL for CDN         | `https://cdn.byebut.com`                        |

---

## Step 4: Verify Configuration

Run the health check to verify R2 is configured correctly:

```bash
# Health check endpoint
curl http://localhost:3002/api/health/r2

# Expected response (success):
{
  "service": "r2-storage",
  "status": "ok",
  "bucket": "byebut-storage",
  "accountId": "3855e5c720be5faa832a4e663172a56e",
  "endpoint": "https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com",
  "sample": "exports/user-123/export-abc.json"
}

# Expected response (not configured):
{
  "service": "r2-storage",
  "status": "unconfigured",
  "message": "R2 variables not set"
}
```

---

## Step 5: Test Upload & Download

Use the provided utility functions to test uploads:

```typescript
import { uploadBinary, generateBinaryDownloadUrl } from './utils/r2Storage';

// Upload a binary
const result = await uploadBinary(
  './path/to/binary.exe',
  'binaries/device-agent-v1.0.0-windows-x64.exe',
  {
    version: '1.0.0',
    platform: 'windows',
    architecture: 'x64',
  }
);

console.log('Uploaded:', result);

// Generate signed download URL (5 minute TTL)
const downloadUrl = await generateBinaryDownloadUrl(
  'binaries/device-agent-v1.0.0-windows-x64.exe',
  300 // 5 minutes
);

console.log('Download URL:', downloadUrl);
```

---

## Step 6: CDN Configuration (Optional)

For production deployments, configure a custom domain with Cloudflare CDN:

1. In R2 dashboard, click your bucket
2. Navigate to **Settings** → **Custom Domains**
3. Click **Connect Domain**
4. Enter your domain (e.g., `cdn.byebut.com`)
5. Follow DNS setup instructions
6. Update `R2_PUBLIC_BASE_URL` to use your custom domain

**Benefits:**

- Global CDN distribution
- DDoS protection
- Custom SSL certificates
- Bandwidth savings (Cloudflare's free tier includes generous CDN bandwidth)

---

## Usage Examples

### Binary Distribution (Requirement 6.1)

```typescript
import { uploadBinary, generateBinaryDownloadUrl, binaryExists } from './utils/r2Storage';

// Check if binary exists
const exists = await binaryExists('binaries/agent-v1.0.0.exe');

// Upload with checksum metadata
const result = await uploadBinary(
  './builds/agent-v1.0.0.exe',
  'binaries/agent-v1.0.0-windows-x64.exe',
  {
    version: '1.0.0',
    platform: 'windows',
    sha256: 'abc123...def456',
    malware_scan: 'clean',
  }
);

// Generate download URL with 5-minute TTL (GDPR requirement)
const url = await generateBinaryDownloadUrl('binaries/agent-v1.0.0-windows-x64.exe', 300);
```

### Data Export (GDPR Art. 20 - Requirement 2.5)

```typescript
import { uploadDataExport, generateExportDownloadUrl } from './utils/r2Storage';

// Upload user data export
const exportResult = await uploadDataExport(
  'user-abc123',
  'export-def456',
  'json',
  Buffer.from(JSON.stringify(userData)),
  {
    export_type: 'full',
    gdpr_article: '20',
    generated_at: new Date().toISOString(),
  }
);

// Generate signed download URL (5-minute TTL per GDPR requirement)
const exportUrl = await generateExportDownloadUrl(
  'user-abc123',
  'export-def456',
  'json',
  300 // 5 minutes
);

// User downloads file within 5 minutes
// After download or expiration, delete from R2
await deleteDataExport('user-abc123', 'export-def456', 'json');
```

### Malware Scan Storage (Requirement 7.5)

```typescript
import { uploadBinary, generateStorageKey } from './utils/r2Storage';

// Upload scanned binary with metadata
const scanKey = generateStorageKey('scanned-binaries', 'agent-v1.0.0.exe');

await uploadBinary('./builds/agent-v1.0.0.exe', scanKey, {
  scan_status: 'completed',
  scan_result: 'clean',
  scanner_version: 'clamav-1.0.0',
  scanned_at: new Date().toISOString(),
  sha256_checksum: 'abc123...def456',
});
```

---

## Bucket Structure

Recommended folder structure for the R2 bucket:

```
byebut-storage/
├── binaries/
│   ├── windows/
│   │   ├── x64/
│   │   │   └── byebut-agent-1.0.0-windows-x64.exe
│   │   └── arm64/
│   │       └── byebut-agent-1.0.0-windows-arm64.exe
│   ├── macos/
│   │   ├── x64/
│   │   └── arm64/
│   │       └── byebut-agent-1.0.0-macos-arm64.dmg
│   ├── linux/
│   │   ├── x64/
│   │   │   └── byebut-agent-1.0.0-linux-x64
│   │   └── arm64/
│   └── manifest.json
├── exports/
│   └── user-{userId}/
│       └── export-{exportId}.{format}
├── scanned-binaries/
│   └── {hash}/
│       └── metadata.json
└── .health-check (optional marker file)
```

---

## Security Considerations

### 1. **Credential Security**

- ❌ NEVER commit R2 credentials to version control
- ✅ Use environment variables or secret management
- ✅ Rotate API tokens every 90 days
- ✅ Use least-privilege permissions (Object Read & Write only)

### 2. **Signed URL TTL**

- ✅ Default: 5 minutes (300 seconds) per GDPR requirement
- ✅ For data exports: 5 minutes (Art. 20 compliance)
- ✅ For binary downloads: 5 minutes (prevents link sharing)

### 3. **Public Access**

- ❌ Do NOT enable public access on the bucket
- ✅ Use signed URLs for all downloads
- ✅ Validate checksums on binary downloads

### 4. **Data Retention**

- ✅ Delete data exports after download or 24 hours (whichever comes first)
- ✅ Keep binaries indefinitely for version rollback
- ✅ Delete user data exports on GDPR deletion requests

---

## Monitoring & Logging

All R2 operations are logged via the backend logger:

```typescript
// Example log entries
logger.info('[R2] ✅ Uploaded binary: binaries/agent-v1.0.0.exe (ETag: abc123)');
logger.info('[R2] ✅ Generated signed URL for: exports/user-123/export-abc.json (expires in 300s)');
logger.error('[R2] ❌ Failed to upload binary: Connection timeout');
```

Monitor R2 health via the `/api/health/r2` endpoint:

```bash
# Production monitoring
curl -H "Authorization: Bearer $ADMIN_TOKEN" \
  https://api.byebut.com/api/health/r2
```

---

## Troubleshooting

### Error: "R2 credentials not configured"

**Cause:** Missing or invalid environment variables

**Solution:**

1. Verify all required env vars are set in `.env`
2. Restart the server after updating `.env`
3. Check account ID matches Cloudflare dashboard

### Error: "Access Denied"

**Cause:** API token lacks permissions

**Solution:**

1. Regenerate API token with "Object Read & Write" permissions
2. Ensure token is scoped to the correct bucket
3. Update `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`

### Error: "NoSuchBucket"

**Cause:** Bucket name mismatch

**Solution:**

1. Verify `R2_BUCKET` matches bucket name in Cloudflare dashboard
2. Ensure bucket exists and is in the correct account
3. Check for typos (bucket names are case-sensitive)

### Slow Upload/Download Performance

**Cause:** Not using CDN or wrong region

**Solution:**

1. Configure custom domain with Cloudflare CDN
2. Use `R2_PUBLIC_BASE_URL` for CDN URLs
3. Enable caching headers for binaries

---

## Testing

Run the R2 storage test suite:

```bash
# Run all R2 tests
npm run test server/utils/r2Storage.test.ts

# Run with coverage
npm run test:coverage -- server/utils/r2Storage.test.ts

# Run specific test
npm run test -- server/utils/r2Storage.test.ts -t "should generate signed URL"
```

Expected test output:

```
✓ R2 Storage Configuration
  ✓ Client Initialization
    ✓ should initialize R2 client with environment variables
    ✓ should throw error when R2 credentials are missing
    ✓ should return existing client on subsequent calls
  ✓ Signed URL Generation
    ✓ should generate signed URL with default 5-minute TTL
    ✓ should generate signed URL with custom TTL
    ✓ should generate export download URL with 5-minute TTL
    ✓ should handle CSV export URL generation
  ✓ Health Check
    ✓ should return healthy status when R2 is accessible
    ✓ should handle NotFound error as healthy
    ✓ should return unhealthy status on connection error
```

---

## Migration from Local Storage

If migrating from local file storage to R2:

1. Create migration script:

```typescript
import fs from 'fs';
import { uploadBinary } from './utils/r2Storage';

async function migrateToR2() {
  const localFiles = fs.readdirSync('./binaries');

  for (const file of localFiles) {
    const localPath = `./binaries/${file}`;
    const r2Key = `binaries/${file}`;

    await uploadBinary(localPath, r2Key);
    console.log(`Migrated: ${file}`);
  }
}

migrateToR2();
```

2. Update download endpoints to use R2 signed URLs
3. Verify all downloads work
4. Archive local files after successful migration

---

## Cost Estimation

Cloudflare R2 pricing (as of 2024):

- **Storage**: $0.015/GB/month
- **Class A Operations** (writes): $4.50/million
- **Class B Operations** (reads): $0.36/million
- **Egress**: **FREE** (no bandwidth charges)

**Example costs** (1000 active users):

- Storage: 50GB × $0.015 = **$0.75/month**
- Uploads: 10,000/month × $4.50/million = **$0.05/month**
- Downloads: 100,000/month × $0.36/million = **$0.04/month**
- **Total: ~$0.84/month** (excluding CDN)

Compare to S3: ~$10-20/month with bandwidth costs.

---

## References

- [Cloudflare R2 Documentation](https://developers.cloudflare.com/r2/)
- [AWS S3 SDK for JavaScript v3](https://docs.aws.amazon.com/AWSJavaScriptSDK/v3/latest/clients/client-s3/)
- [GDPR Art. 20 - Right to Data Portability](https://gdpr-info.eu/art-20-gdpr/)

---

**Last Updated:** 2024-12-20  
**Status:** ✅ Production Ready  
**Maintainer:** Backend Team
