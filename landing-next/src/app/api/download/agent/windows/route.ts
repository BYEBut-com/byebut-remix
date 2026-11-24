import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getBackendBaseUrl } from '@/lib/backendUrl';

const BACKEND_URL = getBackendBaseUrl();

/**
 * GET /api/download/agent/windows
 * Serves Windows agent installer (.exe) to authenticated users
 *
 * Flow:
 * 1. Verify user authentication
 * 2. Get latest version from env or default
 * 3. Construct CDN URL or fallback to local public folder
 * 4. Log download event for analytics
 * 5. Redirect to installer (NO proxying through Next.js)
 *
 * Returns:
 * - 401: User not authenticated
 * - 302: Redirect to installer file
 * - 500: Configuration error
 */
export async function GET(request: NextRequest) {
  try {
    // 1. Obtener usuario o sesión si existe (opcional - no bloquea la descarga desde la landing)
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    let userId: string | null = null;
    let userEmail: string | null = null;

    // Intentar extraer token desde Authorization header o cookies (byebut_session o sb-*-auth-token)
    const authHeader = request.headers.get('authorization');
    const cookieHeader = request.headers.get('cookie');
    let accessToken = authHeader?.replace('Bearer ', '');

    if (!accessToken && cookieHeader) {
      const cookies = cookieHeader.split(';').map((c) => c.trim());
      // Revisar cookie byebut_session estándar o sb-*-auth-token de Supabase
      const byebutCookie = cookies.find((c) => c.startsWith('byebut_session='));
      if (byebutCookie) {
        accessToken = byebutCookie.split('=')[1];
      } else {
        const authCookie = cookies.find((c) => c.startsWith('sb-') && c.includes('-auth-token'));
        if (authCookie) {
          try {
            const cookieValue = authCookie.split('=')[1];
            const decoded = JSON.parse(decodeURIComponent(cookieValue));
            accessToken = decoded.access_token || decoded;
          } catch (e) {
            console.warn('[Download] Failed to parse auth cookie:', e);
          }
        }
      }
    }

    if (accessToken && supabaseUrl && supabaseAnonKey) {
      try {
        const supabase = createClient(supabaseUrl, supabaseAnonKey);
        const {
          data: { user },
        } = await supabase.auth.getUser(accessToken);
        if (user) {
          userId = user.id;
          userEmail = user.email || null;
        }
      } catch (err) {
        console.warn('[Download] Non-blocking auth check failed:', err);
      }
    }

    // 2. Get latest version and construct filename
    const cdnUrl = process.env.CDN_URL;
    const latestVersion = process.env.AGENT_VERSION || '1.0.0';
    // Preferir el instalador con wizard (Inno Setup) sobre el exe suelto.
    // Candidatos en orden de preferencia; el primero que exista en disco gana.
    const installerCandidates = [
      `ByeButAgent-Setup-v${latestVersion}.exe`,
      'ByeButAgent-Setup.exe',
      `ByeButAgent-v${latestVersion}.exe`,
    ];
    // Nombre por defecto (también el que se usa en el redirect a CDN)
    const defaultInstallerFilename = installerCandidates[0];

    // 3. Log download event for analytics (fire and forget - don't block download)
    logDownloadEvent(userId || 'anonymous', 'windows', latestVersion).catch((error) => {
      console.warn('[Download] Failed to log analytics:', error);
    });

    // 4. Si hay CDN configurado, redirigir al CDN
    if (cdnUrl) {
      const cdnTarget = `${cdnUrl.replace(/\/$/, '')}/installers/${defaultInstallerFilename}`;
      console.log('[Download] Using CDN redirect:', cdnTarget);
      return NextResponse.redirect(cdnTarget, 302);
    }

    // 5. Direct Streaming desde disco local: garantiza Content-Length exacto, octet-stream y zero 0KB files
    const fs = await import('fs');
    const path = await import('path');

    let resolvedFilename: string | null = null;
    let localInstallerPath: string | null = null;
    for (const candidate of installerCandidates) {
      const candidatePath = path.join(process.cwd(), 'public', 'installers', candidate);
      if (fs.existsSync(candidatePath)) {
        resolvedFilename = candidate;
        localInstallerPath = candidatePath;
        break;
      }
    }

    if (!resolvedFilename || !localInstallerPath) {
      console.error('[Download] No installer binary found in public/installers/', {
        tried: installerCandidates,
      });
      return NextResponse.json(
        { error: 'Installer binary not found', filename: installerCandidates[0] },
        { status: 404 }
      );
    }
    const installerFilename = resolvedFilename;

    const stat = fs.statSync(localInstallerPath);
    const nodeStream = fs.createReadStream(localInstallerPath);

    // Transform Node Readable to Web ReadableStream for Next.js 14 App Router
    const webStream = new ReadableStream({
      start(controller) {
        nodeStream.on('data', (chunk) => controller.enqueue(chunk));
        nodeStream.on('end', () => controller.close());
        nodeStream.on('error', (err) => controller.error(err));
      },
    });

    console.log('[Download] Streaming binary to user directly:', {
      file: installerFilename,
      bytes: stat.size,
      user: userId || 'anonymous',
    });

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${installerFilename}"`,
        'Content-Length': stat.size.toString(),
        'Cache-Control': 'public, max-age=3600, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('[Download] Unexpected error:', error);
    return NextResponse.json(
      {
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Failed to process download request',
      },
      { status: 500 }
    );
  }
}

/**
 * Log download event to backend analytics endpoint
 * Fire-and-forget - does not block download
 */
async function logDownloadEvent(userId: string, platform: string, version: string): Promise<void> {
  try {
    await fetch(`${BACKEND_URL}/api/v1/analytics/track`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        event: 'agent_download',
        user_id: userId,
        platform,
        version,
        timestamp: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(5000), // 5 second timeout for analytics
    });
  } catch (error) {
    // Silently fail - analytics should not block downloads
    console.warn('[Download] Analytics tracking failed:', error);
  }
}
