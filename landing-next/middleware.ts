import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';

// Subdomain mapping for multi-product architecture
const SUBDOMAIN_TO_PRODUCT: Record<string, string> = {
  familydigital: 'family_digital',
  school: 'school_education',
  enterprise: 'enterprise_corporate',
  government: 'government_public',
  healthcare: 'healthcare_hospital',
  casino: 'casino_eco_dimming',
  retail: 'retail_commerce',
  office: 'office_productivity',
};

// Subdomain to landing route mapping
const SUBDOMAIN_TO_ROUTE: Record<string, string> = {
  familydigital: '/families',
  school: '/schools',
  enterprise: '/enterprise',
  government: '/government',
  healthcare: '/healthcare',
  casino: '/casino',
  retail: '/retail',
  office: '/office',
};

// Rust Sidecar URL for tenant resolution
const RUST_SIDECAR_URL = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080';

// Tenant cache to avoid repeated calls to Rust Sidecar
const tenantCache = new Map<string, { data: any; expiresAt: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const hostname = request.headers.get('host') || 'localhost';

  // ============================================
  // MULTI-PRODUCT SUBDOMAIN ROUTING
  // ============================================

  // Extract subdomain from hostname
  const subdomain = extractSubdomain(hostname);

  if (subdomain && SUBDOMAIN_TO_PRODUCT[subdomain]) {
    const productType = SUBDOMAIN_TO_PRODUCT[subdomain];
    const targetRoute = SUBDOMAIN_TO_ROUTE[subdomain];

    // Redirect subdomain to specific landing if user is on root path
    if (pathname === '/' || pathname === '') {
      const url = request.nextUrl.clone();
      url.pathname = targetRoute;
      return NextResponse.redirect(url);
    }

    // Resolve tenant info from Rust Sidecar (with caching)
    const tenantInfo = await resolveTenantInfo(hostname, subdomain);

    if (tenantInfo) {
      const response = NextResponse.next();

      // Add tenant context headers for pages
      response.headers.set('x-tenant-id', tenantInfo.tenant_id);
      response.headers.set('x-product-type', productType);
      response.headers.set('x-organization-id', tenantInfo.organization_id);

      // Add branding headers (optional, for CSS customization)
      response.headers.set('x-brand-color', tenantInfo.branding.primary_color);
      response.headers.set('x-brand-secondary-color', tenantInfo.branding.secondary_color);

      return response;
    }
  }

  // ============================================
  // EXISTING MIDDLEWARE LOGIC
  // ============================================

  const isInternalTool =
    pathname === '/ide' ||
    pathname.startsWith('/ide/') ||
    pathname === '/agent-test' ||
    pathname.startsWith('/agent-test/');

  const isAdminTool = pathname === '/admin' || pathname.startsWith('/admin/');
  const isDashboardRoute = pathname === '/dashboard' || pathname.startsWith('/dashboard/');

  if (
    isAdminTool &&
    process.env.NODE_ENV === 'production' &&
    process.env.ENABLE_ADMIN_DASHBOARD !== 'true'
  ) {
    return NextResponse.redirect(new URL('/', request.url));
  }

  if (isInternalTool || isAdminTool || isDashboardRoute) {
    if (
      isInternalTool &&
      process.env.NODE_ENV === 'production' &&
      process.env.ENABLE_INTERNAL_IDE !== 'true'
    ) {
      return NextResponse.redirect(new URL('/', request.url));
    }

    // Forward the pathname so server components (p.ej. dashboard/layout.tsx)
    // puedan redirigir a /auth preservando ?next=<ruta>.
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set('x-pathname', pathname);
    const response = NextResponse.next({ request: { headers: requestHeaders } });

    // EN DESARROLLO: Permitir acceso directo sin autenticación
    if (process.env.NODE_ENV === 'development') {
      response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      response.headers.set('Cache-Control', 'no-store');
      response.headers.set('X-Dev-Mode', 'auth-bypass-enabled');
      return response;
    }

    // Check for auth token in cookies or header (from auth store)
    let authToken =
      request.cookies.get('byebut_session')?.value ||
      request.headers.get('authorization')?.replace('Bearer ', '');

    if (!authToken) {
      const allCookies = request.cookies.getAll();
      const sbCookie = allCookies.find(
        (c) => c.name.startsWith('sb-') && c.name.includes('-auth-token')
      );
      if (sbCookie) {
        try {
          const parsed = JSON.parse(decodeURIComponent(sbCookie.value));
          authToken = parsed.access_token || (Array.isArray(parsed) ? parsed[0] : parsed);
        } catch {
          authToken = sbCookie.value;
        }
      }
    }

    if (authToken) {
      try {
        // If we have a token, validate it with Supabase
        const supabase = createClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
          { auth: { persistSession: false, autoRefreshToken: false } }
        );

        const {
          data: { user },
          error,
        } = await supabase.auth.getUser(authToken);

        if (user && !error) {
          response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
          response.headers.set('Cache-Control', 'no-store');
          return response;
        }
      } catch (error) {
        console.log('Auth validation failed:', error);
      }
    }

    // EN PRODUCCIÓN: Requerir autenticación
    const loginUrl = new URL('/auth?mode=login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Skip i18n middleware for API routes and static files
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.match(/\.(jpg|jpeg|png|gif|ico|svg|webp|woff|woff2|ttf|eot|css|js)$/) ||
    pathname === '/favicon.ico' ||
    pathname === '/manifest.json' ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml'
  ) {
    return NextResponse.next();
  }

  // The app uses I18nProvider for messages and has no /[locale] route tree.
  // Keep canonical URLs unprefixed so browsers with another locale do not hit /en or /pt 404s.
  let response = NextResponse.next();

  // Bloquear /web3-dev y /identity-dev en producción — solo accesibles en desarrollo
  if (
    (pathname.startsWith('/web3-dev') || pathname.startsWith('/identity-dev')) &&
    process.env.NODE_ENV === 'production'
  ) {
    return NextResponse.redirect(new URL('/', request.url));
  }

  // Supabase SSR - Create server client and refresh session
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value;
        },
        set(name: string, value: string, options: CookieOptions) {
          request.cookies.set({
            name,
            value,
            ...options,
          });
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          });
          response.cookies.set({
            name,
            value,
            ...options,
          });
        },
        remove(name: string, options: CookieOptions) {
          request.cookies.set({
            name,
            value: '',
            ...options,
          });
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          });
          response.cookies.set({
            name,
            value: '',
            ...options,
          });
        },
      },
    }
  );

  // Refresh session if expired - only for protected routes
  // Skip for static assets and public pages to reduce latency
  const publicPaths = ['/', '/api/health', '/auth', '/login', '/signup'];
  const isPublicPath = publicPaths.some((path) => pathname.startsWith(path));
  const isStaticAsset = pathname.match(
    /\.(jpg|jpeg|png|gif|ico|svg|webp|woff|woff2|ttf|eot|css|js)$/
  );

  if (!isPublicPath && !isStaticAsset) {
    await supabase.auth.getSession();
  }

  // Security headers
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-XSS-Protection', '1; mode=block');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');

  // Cache control for static assets
  if (pathname.match(/\.(jpg|jpeg|png|gif|ico|svg|webp|woff|woff2|ttf|eot)$/)) {
    response.headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  } else if (pathname.startsWith('/_next/static')) {
    response.headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  } else if (pathname === '/' || pathname.match(/\.(html?)$/)) {
    response.headers.set('Cache-Control', 'public, max-age=3600, s-maxage=3600');
  }

  // HSTS - Strict Transport Security (sincronizado con next.config.ts)
  if (process.env.NODE_ENV === 'production') {
    response.headers.set(
      'Strict-Transport-Security',
      'max-age=63072000; includeSubDomains; preload'
    );
  }

  // Content Security Policy (sincronizado con next.config.ts)
  const isDev = process.env.NODE_ENV === 'development';
  let cspValue =
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net https://fonts.googleapis.com https://fonts.gstatic.com https://va.vercel-scripts.com https://*.vercel.sh https://vercel.live https://*.vercel.live; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https:; font-src 'self' https://fonts.gstatic.com; connect-src 'self' https: wss: https://api.web3modal.org https://pulse.walletconnect.org; frame-src https://vercel.live https://*.vercel.live; frame-ancestors 'self'; base-uri 'self'; form-action 'self'";

  // En desarrollo, agregar permisos para localhost
  if (isDev) {
    const configuredOrigin = (value: string | undefined, fallback: string) => {
      try {
        return new URL(value || fallback).origin;
      } catch {
        return fallback;
      }
    };
    const backendOrigin = configuredOrigin(
      process.env.NEXT_PUBLIC_API_URL,
      'http://localhost:3002'
    );
    const rustOrigin = configuredOrigin(
      process.env.NEXT_PUBLIC_RUST_SIDECAR_URL,
      'http://127.0.0.1:8080'
    );
    const websocketOrigins = [
      configuredOrigin(process.env.NEXT_PUBLIC_WS_URL, 'ws://localhost:8080'),
      configuredOrigin(process.env.NEXT_PUBLIC_BACKEND_WS_URL, 'ws://localhost:3002'),
      configuredOrigin(process.env.NEXT_PUBLIC_RUST_SIDECAR_WS_URL, 'ws://localhost:8080'),
    ];

    // localhost ↔ 127.0.0.1 son orígenes CSP distintos y el repo usa ambos
    // según el archivo (~10 hooks fetchean localhost:8080 mientras el
    // default del sidecar es 127.0.0.1:8080). Para origen loopback,
    // incluir ambas grafías.
    const withLoopbackAliases = (origins: string[]) => {
      const out = new Set(origins);
      for (const o of origins) {
        try {
          const u = new URL(o);
          const port = u.port ? `:${u.port}` : '';
          if (u.hostname === 'localhost') out.add(`${u.protocol}//127.0.0.1${port}`);
          else if (u.hostname === '127.0.0.1' || u.hostname === '[::1]')
            out.add(`${u.protocol}//localhost${port}`);
        } catch {
          /* noop */
        }
      }
      return [...out];
    };

    cspValue = cspValue.replace(
      "connect-src 'self' https: wss:",
      `connect-src 'self' https: wss: ${withLoopbackAliases([
        backendOrigin,
        rustOrigin,
        ...websocketOrigins,
      ]).join(' ')}`
    );
    cspValue = cspValue.replace(
      "script-src 'self'",
      `script-src 'self' ${backendOrigin} ${rustOrigin}`
    );
  }

  response.headers.set('Content-Security-Policy', cspValue);

  // Bot protection - basic rate limiting headers
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0] ||
    request.headers.get('x-real-ip') ||
    'unknown';
  const userAgent = request.headers.get('user-agent') || '';

  // Block obvious bots (optional - adjust based on your needs)
  const botPatterns = [/bot/i, /crawler/i, /spider/i, /scraper/i, /curl/i, /wget/i];

  const isBot = botPatterns.some((pattern) => pattern.test(userAgent));

  if (isBot && pathname !== '/api/health') {
    // Allow bots to crawlers like Google, just add tracking
    response.headers.set('X-Bot-Detection', 'true');
  }

  return response;
}

/**
 * Extract subdomain from hostname
 * Examples:
 * - familydigital.byebut.com -> familydigital
 * - school.byebut.com -> school
 * - localhost -> null (fallback)
 */
function extractSubdomain(hostname: string): string | null {
  // Handle localhost for development
  if (
    hostname === 'localhost' ||
    hostname.startsWith('127.0.0.1') ||
    hostname.startsWith('[::1]')
  ) {
    return null; // Default to family for local dev
  }

  const parts = hostname.split('.');

  if (parts.length < 2) {
    return null;
  }

  const subdomain = parts[0].toLowerCase();

  // Validate subdomain
  if (subdomain === 'www' || subdomain === '') {
    return null;
  }

  return subdomain;
}

/**
 * Resolve tenant info from Rust Sidecar with caching
 */
async function resolveTenantInfo(hostname: string, subdomain: string): Promise<any | null> {
  const cacheKey = `${hostname}-${subdomain}`;
  const now = Date.now();

  // Check cache first
  const cached = tenantCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  try {
    // Call Rust Sidecar to resolve tenant
    const response = await fetch(`${RUST_SIDECAR_URL}/api/multi-product/resolve-tenant`, {
      headers: {
        host: hostname,
      },
    });

    if (!response.ok) {
      console.error('Failed to resolve tenant from Rust Sidecar:', response.statusText);
      return null;
    }

    const tenantInfo = await response.json();

    // Cache the result
    tenantCache.set(cacheKey, {
      data: tenantInfo,
      expiresAt: now + CACHE_TTL,
    });

    return tenantInfo;
  } catch (error) {
    console.error('Error resolving tenant:', error);
    return null;
  }
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     * - api/ (API routes)
     * - assets
     */
    '/((?!_next/static|_next/image|favicon.ico|public|api|assets).*)',
  ],
};
