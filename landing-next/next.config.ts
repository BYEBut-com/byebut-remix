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
};

export default nextConfig;
