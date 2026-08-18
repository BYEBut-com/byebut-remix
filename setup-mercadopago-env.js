/**
 * Script para configurar credenciales de Mercado Pago de forma segura
 * IMPORTANTE: NUNCA commitea credenciales reales. 
 * Este script es solo para desarrollo local.
 * Para producción, usa Railway secrets management.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const envPath = path.join(__dirname, '.env');

// IMPORTANTE: Reemplaza estos placeholders con tus credenciales REALES de Mercado Pago
// En producción, usa Railway: railway variables set MERCADOPAGO_ACCESS_TOKEN=<token>
// Nunca hardcodees credenciales reales en archivos
const mercadopagoConfig = {
  'MERCADOPAGO_ACCESS_TOKEN': 'APP_USR-<REPLACE_WITH_YOUR_PRODUCTION_TOKEN>',
  'MERCADOPAGO_PUBLIC_KEY': 'APP_USR-<REPLACE_WITH_YOUR_PUBLIC_KEY>',
  'MERCADOPAGO_CLIENT_ID': '<REPLACE_WITH_YOUR_CLIENT_ID>',
  'MERCADOPAGO_CLIENT_SECRET': '<REPLACE_WITH_YOUR_CLIENT_SECRET>'
};

console.warn('⚠️  SECURITY WARNING ⚠️');
console.warn('Este script contiene placeholders de credenciales de Mercado Pago.');
console.warn('Debes reemplazar los valores con tus credenciales REALES.');
console.warn('');
console.warn('Para producción (Railway):');
console.warn('  railway variables set MERCADOPAGO_ACCESS_TOKEN=<tu_token_real>');
console.warn('  railway variables set MERCADOPAGO_PUBLIC_KEY=<tu_public_key>');
console.warn('');
console.warn('NUNCA commitees credenciales reales en el repositorio.');
console.warn('');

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

console.log('✅ Variables de Mercado Pago agregadas a .env');
console.log('⚠️  IMPORTANTE: Reemplaza los valores de placeholders con credenciales reales');
console.log('⚠️  El archivo .env está en .gitignore por seguridad');
console.log('⚠️  No commitees credenciales al repositorio');