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
    // 1. Verify user authentication
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      console.error('[Download] Missing Supabase configuration');
      return NextResponse.json(
        { error: 'Service configuration error' },
        { status: 500 }
      );
    }

    // Get authorization token from cookie or header
    const authHeader = request.headers.get('authorization');
    const cookieHeader = request.headers.get('cookie');
    
    // Extract token from cookie (Supabase stores as sb-<project-ref>-auth-token)
    let accessToken = authHeader?.replace('Bearer ', '');
    
    if (!accessToken && cookieHeader) {
      const cookies = cookieHeader.split(';').map(c => c.trim());
      const authCookie = cookies.find(c => c.startsWith('sb-') && c.includes('-auth-token'));
      
      if (authCookie) {
        try {
          const cookieValue = authCookie.split('=')[1];
          const decoded = JSON.parse(decodeURIComponent(cookieValue));
          accessToken = decoded.access_token || decoded;
        } catch (e) {
          console.error('[Download] Failed to parse auth cookie:', e);
        }
      }
    }

    if (!accessToken) {
      console.log('[Download] No authentication token found');
      return NextResponse.json(
        { error: 'Unauthorized - Authentication required to download agent' },
        { status: 401 }
      );
    }

    // Verify user session with Supabase
    const supabase = createClient(supabaseUrl, supabaseAnonKey);
    const { data: { user }, error: authError } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      console.error('[Download] Authentication failed:', authError?.message);
      return NextResponse.json(
        { error: 'Unauthorized - Invalid or expired session' },
        { status: 401 }
      );
    }

    // 2. Get latest version and construct URL
    const cdnUrl = process.env.CDN_URL;
    const latestVersion = process.env.AGENT_VERSION || '1.0.0';
    const installerFilename = `ByeButAgent-v${latestVersion}.exe`;

    let installerUrl: string;

    // Use CDN if configured (production)
    if (cdnUrl) {
      installerUrl = `${cdnUrl}/installers/${installerFilename}`;
      console.log('[Download] Using CDN URL:', installerUrl);
    } else {
      // Fallback to local public folder (dev mode)
      const origin = request.nextUrl.origin;
      installerUrl = `${origin}/installers/${installerFilename}`;
      console.log('[Download] Using local public folder (dev mode):', installerUrl);
    }

    // 3. Log download event for analytics (fire and forget - don't block download)
    logDownloadEvent(user.id, 'windows', latestVersion).catch(error => {
      console.error('[Download] Failed to log analytics:', error);
      // Don't fail download if analytics fails
    });

    // 4. Return redirect to installer URL (NOT proxied through Next.js)
    console.log('[Download] Redirecting user to installer:', {
      userId: user.id,
      email: user.email,
      platform: 'windows',
      version: latestVersion,
      url: installerUrl,
    });

    return NextResponse.redirect(installerUrl, 302);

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
async function logDownloadEvent(
  userId: string,
  platform: string,
  version: string
): Promise<void> {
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
