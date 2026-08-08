import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import { nextLandingPlugin } from './vite-plugin-next-landing';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), nextLandingPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: (id) => {
            // Core React libraries (combine to avoid circular dependencies)
            // Note: motion/framer-motion must stay with react-vendor to avoid circular chunk deps
            if (id.includes('react') || id.includes('react-dom') || id.includes('react-router') || 
                id.includes('motion') || id.includes('framer-motion') || id.includes('canvas-confetti')) {
              return 'react-vendor';
            }
            // Lucide icons (large icon library - separate chunk)
            if (id.includes('lucide-react')) {
              return 'icons-vendor';
            }
            // Supabase and auth
            if (id.includes('@supabase') || id.includes('@tanstack/react-query')) {
              return 'supabase-vendor';
            }
            // Charts and data visualization
            if (id.includes('recharts')) {
              return 'charts-vendor';
            }
            // Payment providers
            if (id.includes('mercadopago') || id.includes('stripe')) {
              return 'payment-vendor';
            }
            // AWS SDK
            if (id.includes('@aws-sdk')) {
              return 'aws-vendor';
            }
            // Analytics
            if (id.includes('posthog')) {
              return 'analytics-vendor';
            }
            // Error tracking
            if (id.includes('@sentry')) {
              return 'sentry-vendor';
            }
            // Archived components (large legacy code)
            if (id.includes('archived')) {
              return 'archived-components';
            }
          },
        },
      },
      chunkSizeWarningLimit: 600,
      // Enable source maps for production debugging
      sourcemap: true,
      // Optimize chunks
      minify: 'terser',
      terserOptions: {
        compress: {
          drop_console: true, // Remove console.log in production
          drop_debugger: true,
          pure_funcs: ['console.log', 'console.info', 'console.debug'],
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true' ? {
        // Don't proxy HMR websockets - let them connect directly
        // clientPort will be automatically set to the server port
      } : false,
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      // Configuración de puertos fijos - NO cambiar automáticamente si está ocupado
      port: 3001,
      strictPort: true, // Fallar explícitamente si el puerto está ocupado
      host: '0.0.0.0',
      proxy: {
        '/ws': {
          target: process.env.VITE_WS_URL || 'ws://localhost:8080',
          ws: true,
          changeOrigin: true,
        },
      },
    },
  };
});
