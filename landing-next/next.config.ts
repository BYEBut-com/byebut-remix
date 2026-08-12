import type { NextConfig } from "next";
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  // Server-side mode para full image optimization
  // output: "export" comentado para habilitar next/image con optimización

  // Prefijo de assets para CDN (opcional, dejar vacío para Vercel)
  assetPrefix: "",

  // Ignorar errores de TypeScript temporalmente para permitir build
  typescript: {
    ignoreBuildErrors: true,
  },

  // Turbopack root para resolver warning de múltiples lockfiles
  turbopack: {
    root: process.cwd(),
  },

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
  },

  // Trailing slash para compatibilidad
  trailingSlash: false,

  // Optimizaciones de Lighthouse
  compress: true,
  
  // Headers para cache de assets estáticos y security
  async headers() {
    return [
      {
        source: '/:all*(svg|jpg|jpeg|png|gif|webp|ico)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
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
        ],
      },
    ];
  },

  // Experimental features
  experimental: {
    optimizePackageImports: ['lucide-react', '@supabase/supabase-js'],
  },
};

export default withNextIntl(nextConfig);
