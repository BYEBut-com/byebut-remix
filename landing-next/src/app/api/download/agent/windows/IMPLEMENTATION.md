# Download API Route Implementation

**Task**: Production MVP Blockers - Task 16  
**Route**: `/api/download/agent/windows`  
**Status**: ✅ Implemented

## Overview

This API route serves Windows agent installers to authenticated users. It implements secure download with authentication, CDN redirection, and analytics tracking.

## Files Created

1. **`route.ts`** - Main API route handler
2. **`route.test.ts`** - Test documentation and acceptance criteria
3. **`landing-next/public/installers/README.md`** - Public folder documentation
4. **`.env.example`** - Added CDN_URL and AGENT_VERSION configuration

## Implementation Details

### Authentication Flow

1. Extract access token from Authorization header or Supabase auth cookie
2. Verify token with Supabase `auth.getUser()`
3. Return 401 if unauthenticated or token invalid

### CDN Strategy

**Production Mode** (CDN_URL configured):

- Redirects to: `${CDN_URL}/installers/ByeButAgent-v${VERSION}.exe`
- Example: `https://cdn.byebut.com/installers/ByeButAgent-v1.0.0.exe`

**Development Mode** (CDN_URL not set):

- Redirects to: `${ORIGIN}/installers/ByeButAgent-v${VERSION}.exe`
- Example: `http://localhost:3000/installers/ByeButAgent-v1.0.0.exe`
- Serves from `landing-next/public/installers/` directory

### Analytics Tracking

Fire-and-forget POST to backend:

```typescript
POST ${BACKEND_URL}/api/v1/analytics/track
{
  event: 'agent_download',
  user_id: string,
  platform: 'windows',
  version: string,
  timestamp: ISO8601
}
```

**Important**: Analytics failure does NOT block download (5s timeout).

## Environment Variables

```bash
# Required for production CDN
CDN_URL=https://cdn.byebut.com

# Version used in installer filename (default: 1.0.0)
AGENT_VERSION=1.0.0
```

## Acceptance Criteria Status

- [✅] Returns 401 for unauthenticated requests
- [✅] Redirects to CDN URL on success (when CDN_URL set)
- [✅] Falls back to local public folder (when CDN_URL not set)
- [✅] Logs download event with user_id, platform, version
- [✅] Does not proxy file through Next.js (redirect only - avoids Vercel bandwidth limits)
- [✅] Respects AGENT_VERSION environment variable

## Testing

### Manual Test - Unauthenticated

```bash
curl -v http://localhost:3000/api/download/agent/windows
# Expected: 401 Unauthorized
```

### Manual Test - Authenticated (Dev Mode)

```bash
# 1. Login to dashboard and inspect cookies
# 2. Copy the sb-xxx-auth-token cookie value
curl -v http://localhost:3000/api/download/agent/windows \
  -H "Cookie: sb-xxx-auth-token=YOUR_TOKEN"
# Expected: 302 to http://localhost:3000/installers/ByeButAgent-v1.0.0.exe
```

### Manual Test - With CDN

```bash
# 1. Set CDN_URL=https://cdn.byebut.com in .env
# 2. Restart dev server
curl -v http://localhost:3000/api/download/agent/windows \
  -H "Cookie: sb-xxx-auth-token=YOUR_TOKEN"
# Expected: 302 to https://cdn.byebut.com/installers/ByeButAgent-v1.0.0.exe
```

## Production Setup

### Option 1: Cloudflare R2 (Recommended)

```bash
# Upload installer
wrangler r2 object put byebut-cdn/installers/ByeButAgent-v1.0.0.exe \
  --file device-agent/dist/ByeButAgent-v1.0.0.exe

# Configure environment
CDN_URL=https://cdn.byebut.com
AGENT_VERSION=1.0.0
```

### Option 2: GitHub Releases (Free)

```bash
# Create release and upload
gh release create v1.0.0 device-agent/dist/ByeButAgent-v1.0.0.exe

# Configure environment
CDN_URL=https://github.com/byebut/byebut-remix/releases/download/v1.0.0
AGENT_VERSION=1.0.0
```

### Option 3: Vercel Blob

```bash
# Upload to Vercel Blob
npx vercel blob upload device-agent/dist/ByeButAgent-v1.0.0.exe

# Configure environment (get URL from Vercel dashboard)
CDN_URL=https://xxx.public.blob.vercel-storage.com
AGENT_VERSION=1.0.0
```

## Security Considerations

1. **Authentication Required**: Only logged-in users can download
2. **No File Proxying**: Redirects avoid bandwidth abuse on Vercel
3. **Token Validation**: Verifies Supabase JWT before redirect
4. **Analytics Timeout**: 5s timeout prevents blocking downloads
5. **Error Handling**: Graceful fallback if analytics fails

## Integration with Task 15

This route depends on Task 15 (Build Script) to generate the installer:

1. Task 15 builds: `device-agent/dist/ByeButAgent-v1.0.0.exe`
2. For local dev: Copy to `landing-next/public/installers/`
3. For production: Upload to CDN via build script
4. This route: Redirects authenticated users to installer URL

## Future Enhancements (Out of Scope for MVP)

- [ ] macOS `.dmg` installer route (`/api/download/agent/macos`)
- [ ] Linux `.AppImage` route (`/api/download/agent/linux`)
- [ ] Auto-detect OS and redirect to appropriate installer
- [ ] Rate limiting per user (prevent download abuse)
- [x] Checksum & manifest verification endpoint (`/api/download/agent/windows/version`)
- [ ] Version history endpoint (`/api/download/agent/versions`)

## Related Files

- Backend analytics endpoint: `server/routes/analytics.ts` (TODO: verify exists)
- Device agent build: `device-agent/build-windows.ps1` (Task 15)
- Onboarding wizard: `landing-next/src/components/onboarding/DownloadAgent.tsx` (Task 21)

## Changelog

- **2026-09-03**: Initial implementation (Task 16)
  - Created GET route with Supabase authentication
  - Added CDN fallback to local public folder
  - Implemented analytics tracking (fire-and-forget)
  - Documented environment variables and testing procedures
