import { Plugin } from 'vite';
import fs from 'fs';
import path from 'path';

export function nextLandingPlugin(): Plugin {
  return {
    name: 'next-landing',
    configureServer(server) {
      return () => {
        // Insert middleware at the beginning to intercept requests before Vite's default handlers
        server.middlewares.use((req, res, next) => {
          // Serve Next.js static files for root path
          if (req.url === '/' || req.url === '/index.html') {
            const indexPath = path.resolve(__dirname, '../landing-next/out/index.html');
            try {
              const html = fs.readFileSync(indexPath, 'utf-8');
              res.setHeader('Content-Type', 'text/html');
              res.end(html);
              return;
            } catch (e) {
              console.error('Error serving Next.js landing:', e);
              next();
              return;
            }
          }
          // Serve Next.js static assets
          if (req.url?.startsWith('/_next/')) {
            const assetPath = path.resolve(__dirname, '../landing-next/out', req.url);
            try {
              const content = fs.readFileSync(assetPath);
              const ext = path.extname(assetPath);
              const mimeTypes: Record<string, string> = {
                '.js': 'application/javascript',
                '.css': 'text/css',
                '.json': 'application/json',
                '.txt': 'text/plain',
              };
              res.setHeader('Content-Type', mimeTypes[ext] || 'application/octet-stream');
              res.end(content);
              return;
            } catch (e) {
              console.error('Error serving Next.js asset:', e);
              next();
              return;
            }
          }
          next();
        });
      };
    },
  };
}
