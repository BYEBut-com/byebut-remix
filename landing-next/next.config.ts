import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Next.js nativo en Vercel - genera automáticamente páginas estáticas
  // No usar output: "export" para que Vercel maneje el routing
  
  // Prefijo de assets para CDN (opcional, dejar vacío para Vercel)
  assetPrefix: "",

  // Imágenes: optimización automática de Vercel
  images: {
    unoptimized: false,
  },

  // Trailing slash para compatibilidad con hosting estático
  trailingSlash: false,
};

export default nextConfig;
