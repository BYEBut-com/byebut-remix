# Device Agent Installers

This directory serves Windows agent installers in local development mode.

## Production Setup

In production, installers should be served from a CDN (Cloudflare R2, Vercel Blob, or GitHub Releases) for:

- Better performance and bandwidth
- Global CDN distribution
- No load on Next.js/Vercel servers

Configure `CDN_URL` environment variable to use CDN instead of this folder.

## Local Development Setup

For local testing without CDN:

1. Build the Windows installer:

   ```bash
   cd device-agent
   pwsh build-windows.ps1
   ```

2. Copy the built installer here:

   ```bash
   cp device-agent/dist/ByeButAgent-v1.0.0.exe landing-next/public/installers/
   ```

3. The download API route will automatically serve from this folder when `CDN_URL` is not configured.

## File Naming Convention

Installers MUST follow this naming pattern:

- `ByeButAgent-v{VERSION}.exe` (Windows)
- `ByeButAgent-v{VERSION}.dmg` (macOS - future)
- `ByeButAgent-v{VERSION}.AppImage` (Linux - future)

The `{VERSION}` is read from the `AGENT_VERSION` environment variable (default: 1.0.0).

## Security Notes

- This directory is served publicly (no authentication required)
- Authentication is enforced at the API route level (`/api/download/agent/windows`)
- Only authenticated users can download installers
- Direct access to `/installers/ByeButAgent-v1.0.0.exe` will work in dev, but should be blocked in production

## Production CDN Setup

### Option 1: Cloudflare R2 (Recommended)

```bash
# Upload to R2
wrangler r2 object put byebut-cdn/installers/ByeButAgent-v1.0.0.exe --file device-agent/dist/ByeButAgent-v1.0.0.exe

# Set CDN_URL in production env
CDN_URL=https://cdn.byebut.com
```

### Option 2: GitHub Releases (Free)

```bash
# Create GitHub release and upload installer
gh release create v1.0.0 device-agent/dist/ByeButAgent-v1.0.0.exe

# Set CDN_URL to GitHub release URL
CDN_URL=https://github.com/byebut/byebut-remix/releases/download/v1.0.0
```

### Option 3: Vercel Blob

```bash
# Upload to Vercel Blob (requires @vercel/blob package)
npx vercel blob upload device-agent/dist/ByeButAgent-v1.0.0.exe --token YOUR_TOKEN

# Set CDN_URL from Vercel Blob dashboard
```

## Gitignore

`.exe`, `.dmg`, and `.AppImage` files are gitignored by default.
Do NOT commit installer binaries to the repository.
