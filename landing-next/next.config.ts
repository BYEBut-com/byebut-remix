import type { NextConfig } from "next";
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  typescript: {
    ignoreBuildErrors: false,
  },

  // Server-side mode para full image optimization
  // output: "export" comentado para habilitar next/image con optimización

  // Prefijo de assets para CDN (opcional, dejar vacío para Vercel)
  assetPrefix: "",

  turbopack: {
    root: process.cwd(),
  },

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
    
    return [
      {
        source: '/:all*(svg|jpg|jpeg|png|gif|webp|ico)',
        headers: [
          {
            key: 'Cache-Control',
            value: isDev ? 'no-cache' : 'public, max-age=31536000, immutable',
          },
        ],
      },
      ...(isDev ? [] : [{
        source: '/:path*',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on'
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload'
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN'
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff'
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin'
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()'
          },
          {
            key: 'Content-Security-Policy',
            value: "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net https://fonts.googleapis.com https://fonts.gstatic.com https://va.vercel-scripts.com https://*.vercel.sh https://vercel.live https://*.vercel.live; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: https:; font-src 'self' https://fonts.gstatic.com; connect-src 'self' https: wss: https://api.web3modal.org https://pulse.walletconnect.org; frame-src https://vercel.live https://*.vercel.live; frame-ancestors 'self'; base-uri 'self'; form-action 'self'"
          },
        ],
      }]),
    ];
  },

  // Experimental features
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  
  // Server external packages (moved from experimental)
  serverExternalPackages: ['@supabase/supabase-js'],

  // Proxies hacia el motor Rust Sidecar
  async rewrites() {
    return [
      {
        source: '/api/agent/:path*',
        destination: 'http://127.0.0.1:8080/api/agent/:path*',
      },
      {
        source: '/health',
        destination: 'http://127.0.0.1:8080/health',
      },
    ];
  },
  
  // Webpack optimizations
  webpack: (config, { isServer }) => {
    // Fallback para dependencias opcionales de @coinbase/cdp-sdk
    if (!isServer) {
      config.resolve = {
        ...config.resolve,
        fallback: {
          ...config.resolve?.fallback,
        },
      };

      // Optimizar bundle splitting
      config.optimization = {
        ...config.optimization,
        splitChunks: {
          chunks: 'all',
          cacheGroups: {
            default: false,
            vendors: false,
            commons: {
              name: 'commons',
              chunks: 'all',
              minChunks: 2,
            },
          },
        },
      };
    }
    return config;
  },
};

export default withNextIntl(nextConfig);
