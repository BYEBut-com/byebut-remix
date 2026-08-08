import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static Site Generation para deploy en Vercel
  output: "export",
  
  // Prefijo de assets para CDN (opcional, dejar vacío para Vercel)
  assetPrefix: "",

  // Imágenes: unoptimized porque output:export no soporta next/image con servidor
  images: {
    unoptimized: true,
  },

  // Trailing slash para compatibilidad con hosting estático
  trailingSlash: false,

  // Optimizaciones de Lighthouse
  compress: true,
  
  // Headers para cache de assets estáticos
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
        ],
      },
    ];
  },
};

export default nextConfig;
