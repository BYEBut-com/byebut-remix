/**
 * Script para configurar credenciales de Mercado Pago de forma segura
 * Este script agrega las variables de entorno al archivo .env
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const envPath = path.join(__dirname, '.env');

// Credenciales de Mercado Pago proporcionadas
const mercadopagoConfig = {
  'MERCADOPAGO_ACCESS_TOKEN': 'APP_USR-7172391609550199-060915-fa76d12e526e0dfd85c3a1743b00f19c-1373442311',
  'MERCADOPAGO_PUBLIC_KEY': 'APP_USR-4ed9b8c9-9cbb-4516-be76-60743a872ead',
  'MERCADOPAGO_CLIENT_ID': '7172391609550199',
  'MERCADOPAGO_CLIENT_SECRET': '2g5L2v6BVSGMQRlbJ6vyuyfakfLtA3Bf'
};

// Leer el archivo .env actual si existe
let envContent = '';
if (fs.existsSync(envPath)) {
  envContent = fs.readFileSync(envPath, 'utf8');
}

// Actualizar o agregar las variables de Mercado Pago
Object.entries(mercadopagoConfig).forEach(([key, value]) => {
  const regex = new RegExp(`^${key}=.*$`, 'm');
  if (regex.test(envContent)) {
    // Reemplazar si ya existe
    envContent = envContent.replace(regex, `${key}=${value}`);
  } else {
    // Agregar si no existe
    envContent += `\n${key}=${value}`;
  }
});

// Escribir el archivo .env actualizado
fs.writeFileSync(envPath, envContent.trim() + '\n');

console.log('✅ Credenciales de Mercado Pago configuradas exitosamente en .env');
console.log('⚠️  IMPORTANTE: El archivo .env está en .gitignore por seguridad');
console.log('⚠️  No commits estas credenciales al repositorio');