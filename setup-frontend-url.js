/**
 * Script para configurar FRONTEND_URL en .env
 * Necesario para que Mercado Pago acepte las URLs de callback
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const envPath = path.join(__dirname, '.env');

const frontendUrl = 'http://localhost:3000';

// Leer el archivo .env actual si existe
let envContent = '';
if (fs.existsSync(envPath)) {
  envContent = fs.readFileSync(envPath, 'utf8');
}

// Actualizar o agregar FRONTEND_URL
const regex = new RegExp(`^FRONTEND_URL=.*$`, 'm');
if (regex.test(envContent)) {
  // Reemplazar si ya existe
  envContent = envContent.replace(regex, `FRONTEND_URL=${frontendUrl}`);
} else {
  // Agregar si no existe
  envContent += `\nFRONTEND_URL=${frontendUrl}`;
}

// Escribir el archivo .env actualizado
fs.writeFileSync(envPath, envContent.trim() + '\n');

console.log('✅ FRONTEND_URL configurada en .env:', frontendUrl);