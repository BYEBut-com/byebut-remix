// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Servidor HTTP simple para servir reportes de bundle analyzer
 * 
 * Uso:
 * - node --import tsx scripts/serve-bundle-report.ts
 * - Luego abre http://localhost:8080 en tu navegador
 */

import * as http from 'http';
import * as fs from 'fs';
import * as path from 'path';

const PORT = 8080;
const REPORTS_DIR = path.join(process.cwd(), 'landing-next', '.next', 'analyze');

const mimeTypes: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  const requestUrl = req.url ?? '/';
  console.log(`${req.method} ${requestUrl}`);

  // Servir el reporte client.html por defecto
  let filePath = path.join(REPORTS_DIR, requestUrl === '/' ? 'client.html' : requestUrl);

  // Verificar si el archivo existe
  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('File not found');
    return;
  }

  // Determinar el tipo MIME
  const ext = path.extname(filePath);
  const contentType = mimeTypes[ext] || 'application/octet-stream';

  // Leer y servir el archivo
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('Server error');
      return;
    }

    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  });
});

server.listen(PORT, () => {
  console.log(`📊 Bundle Analyzer Report Server`);
  console.log(`================================`);
  console.log(`✅ Server running at http://localhost:${PORT}`);
  console.log(`\n📁 Available reports:`);
  
  if (fs.existsSync(REPORTS_DIR)) {
    const files = fs.readdirSync(REPORTS_DIR);
    files.forEach(file => {
      console.log(`   - http://localhost:${PORT}/${file}`);
    });
  } else {
    console.log(`   ⚠️  Reports directory not found: ${REPORTS_DIR}`);
    console.log(`   Run: npm run analyze first`);
  }
  
  console.log(`\n📝 Press Ctrl+C to stop the server\n`);
});