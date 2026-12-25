import createNextIntlPlugin from 'next-intl/plugin';
import { BiccWebpackArtifactPlugin } from './src/lib/cache/bicc-webpack-artifact-plugin.mjs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/**
 * Next.js config — ESM native (.mjs).
 *
 * Why .mjs instead of .ts?
 *   package.json declares "type": "module".  Next.js compiles .ts configs to
 *   CommonJS (next.config.compiled.js) which uses `exports`, causing a
 *   ReferenceError in an ESM package.  A .mjs file is loaded directly as ESM,
 *   skipping the SWC compilation step entirely.
 *
 * Why pathToFileURL for cacheHandler?
 *   Next.js resolves cacheHandler relative to distDir (.next/dev/).  Providing
 *   a file:// URL prevents that join and points directly to the source file.
 */

/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',

  // BICC cache handler — only when BICC_CACHE_URL is configured
  ...(process.env.BICC_CACHE_URL
    ? {
        cacheHandler: pathToFileURL(
          resolve(process.cwd(), 'src/lib/cache/bicc-cache-handler.mjs')
        ).href,
        cacheMaxMemorySize: 0,
      }
    : {}),

  typescript: {
    ignoreBuildErrors: false,
  },

  // Server-side mode para full image optimization
  // output: "export" comentado para habilitar next/image con optimización

  // Prefijo de assets para CDN (opcional, dejar vacío para Vercel)
  assetPrefix: '',

  // Turbopack deshabilitado por incompatibilidad con RainbowKit CSS
  // turbopack: {
  //   root: process.cwd(),
  // },

  // Allow dev origins for browser preview
  allowedDevOrigins: ['127.0.0.1'],

  // Deshabilitar service worker temporalmente para debugging
  // reactStrictMode: true,

  // Imágenes: optimización automática de Next.js
  images: {
    // Configurar dominios permitidos para imágenes externas
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
    // Formatos de imagen optimizados
    formats: ['image/avif', 'image/webp'],
    // Tamaños de dispositivo por defecto
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    // Tamaños de imagen por defecto
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    // Cache en memoria
    minimumCacheTTL: 60,
    // Deshabilitar placeholder blur para mejor performance
    unoptimized: false,
  },

  // Trailing slash para compatibilidad
  trailingSlash: false,

  // Optimizaciones de Lighthouse
  compress: true,

  // Optimización de producción (swcMinify is now default in Next.js)

  // Optimización de bundle
  productionBrowserSourceMaps: false,

  // Headers para cache de assets estáticos y security
  async headers() {
    const isDev = process.env.NODE_ENV === 'development';

    // Security headers mejorados (CSP manejado por src/proxy.ts — Next 16 renombró middleware→proxy)
    const securityHeaders = [
      {
        key: 'X-DNS-Prefetch-Control',
        value: 'on',
      },
      {
        key: 'X-Frame-Options',
        value: 'SAMEORIGIN',
      },
      {
        key: 'X-Content-Type-Options',
        value: 'nosniff',
      },
      {
        key: 'Referrer-Policy',
        value: 'strict-origin-when-cross-origin',
      },
      {
        key: 'Permissions-Policy',
        value: 'camera=(self), microphone=(self), geolocation=(self), payment=(self)',
      },
      {
        key: 'Cross-Origin-Embedder-Policy',
        value: 'require-corp',
      },
      {
        key: 'Cross-Origin-Opener-Policy',
        value: 'same-origin-allow-popups',
      },
    ];

    // HSTS solo en producción
    const prodHeaders = [
      ...securityHeaders,
      {
        key: 'Strict-Transport-Security',
        value: 'max-age=63072000; includeSubDomains; preload',
      },
    ];

    return [
      {
        source: '/:all*(svg|jpg|jpeg|png|gif|webp|ico|avif)',
        headers: [
          {
            key: 'Cache-Control',
            value: isDev ? 'no-cache' : 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/_next/static/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: isDev ? 'no-cache' : 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/:path*',
        headers: isDev ? securityHeaders : prodHeaders,
      },
    ];
  },

  // Experimental features
  experimental: {
    optimizePackageImports: ['lucide-react'],
    agentUpgrade: 'security',
  },

  // Server external packages (moved from experimental)
  serverExternalPackages: ['@supabase/supabase-js'],

  // Proxies hacia el motor Rust Sidecar
  async rewrites() {
    const configuredBackendUrl =
      process.env.BACKEND_URL?.trim() || process.env.NEXT_PUBLIC_API_URL?.trim();
    const backendUrl = (() => {
      const value = configuredBackendUrl;
      if (!value) {
        if (process.env.NODE_ENV === 'production') {
          throw new Error(
            'BACKEND_URL or NEXT_PUBLIC_API_URL must be configured for production rewrites'
          );
        }
        return 'http://localhost:3102';
      }
      if (!/^https?:\/\/\S+$/i.test(value)) {
        throw new Error('BACKEND_URL or NEXT_PUBLIC_API_URL must be an absolute HTTP(S) URL');
      }
      return value.replace(/\/+$/, '');
    })();
    const llmSidecarUrl = (
      process.env.LLM_SIDECAR_URL ||
      process.env.NEXT_PUBLIC_LLM_SIDECAR_URL ||
      'http://127.0.0.1:8092'
    ).replace(/\/$/, '');
    const superaritaSidecarUrl = (
      process.env.SUPERARITA_SIDECAR_URL ||
      'http://127.0.0.1:8096'
    ).replace(/\/$/, '');

    return [
      // ── AEO: Markdown para agentes ──────────────────────────────────────
      // /blog/{slug}.md → API route determinista (blogPosts.ts → Markdown).
      // Además, content-negotiation: Accept: text/markdown en /blog/{slug}
      // sirve la misma versión sin cambiar la URL.
      {
        source: '/blog/:slug*.md',
        destination: '/api/md/blog/:slug*',
      },
      {
        source: '/blog/:slug',
        has: [{ type: 'header', key: 'accept', value: '.*text/markdown.*' }],
        destination: '/api/md/blog/:slug',
      },
      // Carbon & ESG endpoints (Express backend)
      {
        source: '/api/v1/carbon/:path*',
        destination: `${backendUrl}/api/v1/carbon/:path*`,
      },
      {
        source: '/api/v1/esg/:path*',
        destination: `${backendUrl}/api/v1/esg/:path*`,
      },
      {
        source: '/api/agent/control-plane',
        destination: `${backendUrl}/api/agent/control-plane`,
      },
      {
        source: '/api/agent/:path*',
        destination: `${backendUrl}/api/agent/:path*`,
      },
      {
        source: '/api/v1/auth/webauthn/:path*',
        destination: `${backendUrl}/api/v1/auth/webauthn/:path*`,
      },
      {
        source: '/api/v1/drp/:path*',
        destination: `${backendUrl}/api/v1/drp/:path*`,
      },
      {
        source: '/api/v1/subagents/:path*',
        destination: `${backendUrl}/api/v1/subagents/:path*`,
      },
      // NOTA (audit 2026-11-27): se eliminaron los rewrites muertos
      // /api/v1/apps/:path* y /api/v1/auth/:path* → :8080. Ningún caller en
      // landing-next/src los usa; además /api/v1/auth/* ahora cae al
      // catch-all /api/v1/:path* → Express, que SÍ implementa /auth/*
      // (authRoutes), cosa que el rewrite a :8080 sombreaba.
      // NOTA (2026-12-08, auth gap): se eliminaron los rewrites directos a
      // sidecars para /api/v1/{analyze,co2,zkp,udlp,presentation,crypto,
      // blind-relay}. Analyze/co2/zkp tienen equivalente Express autenticado
      // (routes/analyze.ts requireAdmin, co2.ts, zkp.ts) — el rewrite los
      // sombreaba y bypaseaba la auth de usuario. udlp/presentation/crypto/
      // blind-relay no tienen callers ni equivalente Express: si se
      // necesitan, se re-exponen como proxy Express autenticado, nunca como
      // rewrite directo (no puede inyectar x-sidecar-key ni auth de usuario).
      // Todas caen al catch-all /api/v1/:path* → Express.
      // All other /api/v1/* routes → Express backend (media, video, nft, speech, screen, etc)
      {
        source: '/api/v1/:path*',
        destination: `${backendUrl}/api/v1/:path*`,
      },
      {
        source: '/api/speech/:path*',
        destination: `${backendUrl}/api/speech/:path*`,
      },
      // rust-llm-sidecar (:8092) — guía conversacional del concierge.
      // /api/llm/chat → sidecar /api/chat (protocolo Ollama).
      {
        source: '/api/llm/:path*',
        destination: `${llmSidecarUrl}/api/:path*`,
      },
      // rust-superarita-sidecar (:8096) — gemelo digital ARITA.
      // /api/superarita/{scene,telemetry,suggestions,jump-test,climb-metrics}
      // → sidecar /api/{...}. Endpoints internos del IDE, sin auth de usuario
      // (el sidecar no tiene guard; la página ya pasa por authorizeIDEAccess).
      {
        source: '/api/superarita/:path*',
        destination: `${superaritaSidecarUrl}/api/:path*`,
      },
      {
        source: '/api/media/:path*',
        destination: `${backendUrl}/api/v1/media/:path*`,
      },
      {
        source: '/api/analyze/:path*',
        destination: `${backendUrl}/api/v1/analyze/:path*`,
      },
      {
        source: '/api/screen/:path*',
        destination: `${backendUrl}/api/v1/screen/:path*`,
      },
      {
        source: '/health',
        destination: `${backendUrl}/health`,
      },
      // Catch-all legacy /api/* (sin /v1): src/lib/api.ts llama
      // /api/organizations, /api/gamification, /api/simulator, etc. Los
      // route handlers de src/app/api/* ganan siempre (filesystem primero);
      // esto solo proxea los paths que Next no implementa → Express (:3102),
      // que los sirve vía el alias /api → apiV1Router. Sin esto, en prod
      // (NEXT_PUBLIC_API_URL sin setear) esos calls dan 404 en Next.
      {
        source: '/api/:path*',
        destination: `${backendUrl}/api/:path*`,
      },
    ];
  },

  // Legacy/dead links → canonical pages (2026-11-11)
  // Consolas internas movidas de /dashboard/* a /admin/internal/* (2026-11-17)
  async redirects() {
    return [
      { source: '/docs', destination: '/resources', permanent: false },
      { source: '/legal/privacy-policy', destination: '/privacy', permanent: false },
      { source: '/dashboard/agent', destination: '/admin/internal/agent', permanent: false },
      { source: '/dashboard/agent-tasks', destination: '/admin/internal/agent-tasks', permanent: false },
      { source: '/dashboard/ai', destination: '/admin/internal/ai', permanent: false },
      { source: '/dashboard/automation', destination: '/admin/internal/automation', permanent: false },
      { source: '/dashboard/debt-technical', destination: '/admin/internal/debt-technical', permanent: false },
      { source: '/dashboard/subagent-executor', destination: '/admin/internal/subagent-executor', permanent: false },
      { source: '/dashboard/swarm-intelligence', destination: '/admin/internal/swarm-intelligence', permanent: false },
      { source: '/dashboard/ui-optimization', destination: '/admin/internal/ui-optimization', permanent: false },
      // Consolas movidas a /admin/internal/* el 2026-11-27 — las rutas viejas
      // 404eaban; :path* cubre subrutas (devices/[id], org-admin/create,
      // predictions/validation).
      { source: '/dashboard/system/:path*', destination: '/admin/internal/system/:path*', permanent: false },
      { source: '/dashboard/monitoring/:path*', destination: '/admin/internal/monitoring/:path*', permanent: false },
      { source: '/dashboard/predictions/:path*', destination: '/admin/internal/predictions/:path*', permanent: false },
      { source: '/dashboard/valuation/:path*', destination: '/admin/internal/valuation/:path*', permanent: false },
      { source: '/dashboard/marketing/:path*', destination: '/admin/internal/marketing/:path*', permanent: false },
      { source: '/dashboard/kyc/:path*', destination: '/admin/internal/kyc/:path*', permanent: false },
      { source: '/dashboard/settings/:path*', destination: '/admin/internal/settings/:path*', permanent: false },
      { source: '/dashboard/devices/:path*', destination: '/admin/internal/devices/:path*', permanent: false },
      { source: '/dashboard/org-admin/:path*', destination: '/admin/internal/org-admin/:path*', permanent: false },
      // Vertical "casino" renombrado a Eco Timing (2026-12) — redirects 307.
      { source: '/casino', destination: '/eco-timing', permanent: false },
      { source: '/dashboard/casino', destination: '/dashboard/eco-timing', permanent: false },
      { source: '/dashboard/casino/:path*', destination: '/dashboard/eco-timing/:path*', permanent: false },
      { source: '/onboarding/casino', destination: '/onboarding/eco-timing', permanent: false },
      { source: '/onboarding/casino/:path*', destination: '/onboarding/eco-timing/:path*', permanent: false },
      // Duplicados de verticales → canonical (las landings bespoke son las
      // linkeadas por nav/sitemap; las de template quedan como alias 308).
      // 2026-12-11: landings verticales fuera de la narrativa → redirect 308
      // permanente a la home (consolida SEO, no 404). Las páginas físicas
      // quedan en app/ por si se reactivan; el redirect gana siempre.
      { source: '/families', destination: '/', permanent: true },
      { source: '/family', destination: '/', permanent: true },
      { source: '/schools', destination: '/', permanent: true },
      { source: '/school', destination: '/', permanent: true },
      { source: '/healthcare', destination: '/', permanent: true },
      { source: '/government', destination: '/', permanent: true },
      { source: '/retail', destination: '/', permanent: true },
      { source: '/office', destination: '/', permanent: true },
      { source: '/tech-startups', destination: '/', permanent: true },
      { source: '/faq/families', destination: '/faq', permanent: true },
      // Posts de blog de la narrativa familiar → índice del blog.
      { source: '/blog/5-estrategias-para-conversaciones-saludables-sobre-pantallas', destination: '/blog', permanent: true },
      { source: '/blog/el-impacto-del-tiempo-de-pantalla-en-el-desarrollo-infantil', destination: '/blog', permanent: true },
      { source: '/blog/ia-on-device-vs-monitoreo-invasivo', destination: '/blog', permanent: true },
      // Legales viejos en inglés con placeholder → canonical ES.
      { source: '/terms-updated', destination: '/terms', permanent: true },
      { source: '/privacy-updated', destination: '/privacy', permanent: true },
    ];
  },

  // Webpack optimizations
  webpack: (config, { isServer }) => {
    if (process.env.BICC_WEBPACK_CACHE_ENABLED === 'true') {
      const baseUrl = process.env.BICC_CACHE_URL;
      if (!baseUrl) {
        throw new Error(
          'BICC_CACHE_URL is required when BICC Webpack artifact storage is enabled'
        );
      }
      config.plugins.push(
        new BiccWebpackArtifactPlugin({
          baseUrl,
          token: process.env.BICC_CACHE_TOKEN,
          compilerName: isServer ? 'server' : 'client',
        })
      );
    }

    // Fallback para dependencias opcativas que no aplican al bundle web:
    // - @react-native-async-storage/async-storage: import condicional de
    //   @metamask/sdk (solo React Native; en browser nunca se ejecuta).
    // - pino-pretty: transporte opcional de pino (dev-only) que
    //   @walletconnect/logger intenta resolver en build.
    // `false` = módulo vacío; los imports están guardados por feature-detect.
    // @react-native-async-storage/async-storage: import de @metamask/sdk
    // (vía @wagmi/connectors) que solo corre en React Native — en web nunca
    // se ejecuta. Se aliasa a un stub con la API no-op (más seguro que
    // `fallback: false` por si algún path la toca en browser).
    // `pino-pretty` no necesita alias: quedó instalado como devDependency
    // (pino lo requiere "separately" para su transport opcional).
    config.resolve = {
      ...config.resolve,
      alias: {
        ...config.resolve?.alias,
        '@react-native-async-storage/async-storage$': resolve(
          process.cwd(),
          'src/lib/webpack-stubs/async-storage.js'
        ),
      },
    };

    if (!isServer) {
      config.resolve = {
        ...config.resolve,
        fallback: {
          ...config.resolve?.fallback,
        },
      };

      // Bundle splitting: vendors pesados aislados en chunks propios para que
      // cada ruta solo descargue lo que usa (antes TODO lo compartido por ≥2
      // módulos caía en un único 'commons' de ~900KB que la landing pagaba
      // completa: monaco, walletconnect, recharts, supabase, ethers...).
      config.optimization = {
        ...config.optimization,
        splitChunks: {
          chunks: 'all',
          cacheGroups: {
            monacoVendor: {
              test: /[\\/]node_modules[\\/](@monaco-editor|monaco-editor)/,
              name: 'vendor-monaco',
              chunks: 'all',
              priority: 40,
            },
            web3Vendor: {
              test: /[\\/]node_modules[\\/](@rainbow-me|@walletconnect|wagmi|viem|ethers|@web3modal|@metamask|@coinbase)/,
              name: 'vendor-web3',
              chunks: 'all',
              priority: 40,
            },
            chartVendor: {
              test: /[\\/]node_modules[\\/](recharts|d3-|victory|chart\.js)/,
              name: 'vendor-charts',
              chunks: 'all',
              priority: 40,
            },
            pdfVendor: {
              test: /[\\/]node_modules[\\/]@react-pdf/,
              name: 'vendor-pdf',
              chunks: 'all',
              priority: 40,
            },
            defaultVendors: {
              test: /[\\/]node_modules[\\/]/,
              priority: -10,
              reuseExistingChunk: true,
            },
            default: {
              minChunks: 2,
              priority: -20,
              reuseExistingChunk: true,
            },
          },
        },
      };
    }
    return config;
  },
};

export default withNextIntl(nextConfig);
