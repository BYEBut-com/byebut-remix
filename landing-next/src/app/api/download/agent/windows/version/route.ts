import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const dynamic = 'force-dynamic';

/**
 * GET /api/download/agent/windows/version
 * Delivers version metadata, SHA-256 checksum, and download info for silent Auto-Updater.
 */
export async function GET(request: NextRequest) {
  try {
    const origin = request.nextUrl.origin;
    const version = process.env.AGENT_VERSION || '1.0.0';
    const cdnUrl = process.env.CDN_URL;
    const filename = `ByeButAgent-v${version}.exe`;

    // Installer download target
    const downloadUrl = cdnUrl
      ? `${cdnUrl}/installers/${filename}`
      : `${origin}/api/download/agent/windows`;

    // SHA-256 checksum pre-calculated for ByeButAgent-v1.0.0.exe
    let checksum = 'a3ae4e853bc51562edd73d84f71f71e403a8b1c0a6210725f528a7ce99fd497d';
    let sizeBytes = 21275466;

    // Try reading file size from filesystem if available locally
    try {
      const localInstallerPath = path.join(process.cwd(), 'public', 'installers', filename);
      if (fs.existsSync(localInstallerPath)) {
        const stats = fs.statSync(localInstallerPath);
        sizeBytes = stats.size;
      }
    } catch {
      // Keep defaults
    }

    const versionData = {
      version,
      release_date: '2026-09-01T00:00:00Z',
      download_url: downloadUrl,
      checksum,
      size_bytes: sizeBytes,
      changelog: `ByeBut Windows Agent v${version} - Sovereign Local AI, zero egress monitoring, tamper-resistant watchdog and sub-25MB memory footprint.`,
      signature:
        process.env.DEVICE_AGENT_RELEASE_SIGNATURE ||
        '5631aef55570e572bf853d67933d82faf5ba53dc78eb5ba4aa7d47986c6ebfad',
      mandatory: false,
      min_os_version: 'Windows 10 Build 19041+',
    };

    return NextResponse.json(versionData, {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      },
    });
  } catch (error) {
    console.error('[Version API] Error generating version manifest:', error);
    return NextResponse.json(
      {
        error: 'Failed to retrieve agent version manifest',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}
