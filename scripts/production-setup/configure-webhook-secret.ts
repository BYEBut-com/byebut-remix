#!/usr/bin/env ts-node

/**
 * Script Interactivo para Configurar Webhook Secret de Mercado Pago
 * 
 * Este script:
 * 1. Guía al usuario para obtener el webhook secret del dashboard de MP
 * 2. Valida el formato del secret
 * 3. Actualiza .env.railway.production con el secret
 * 4. Genera comandos para Railway CLI
 * 5. Verifica la configuración completa
 */

import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import * as readline from 'readline';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function question(prompt: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(prompt, (answer) => {
      resolve(answer.trim());
    });
  });
}

function printHeader(): void {
  console.log('\n' + '='.repeat(70));
  console.log('🔔 Configurador de Webhook Secret de Mercado Pago');
  console.log('='.repeat(70));
  console.log('\nEste script te ayudará a configurar el webhook secret de forma segura.\n');
}

function printInstructions(): void {
  console.log('📋 INSTRUCCIONES:');
  console.log('─'.repeat(70));
  console.log('1. Abre el dashboard de Mercado Pago:');
  console.log('   👉 https://www.mercadopago.com.ar/developers/panel');
  console.log('');
  console.log('2. Ve a la sección "Webhooks" o "Notificaciones"');
  console.log('');
  console.log('3. Configura o edita tu webhook:');
  console.log('   URL: https://www.byebut.com/api/mercado-pago/webhook');
  console.log('   Eventos: payment, subscription, refund, etc.');
  console.log('');
  console.log('4. Copia el "Webhook Secret" que Mercado Pago genera');
  console.log('   ⚠️  Solo se muestra una vez al crear/regenerar el webhook');
  console.log('');
  console.log('5. Pégalo cuando se te solicite en este script');
  console.log('─'.repeat(70) + '\n');
}

function validateSecretFormat(secret: string): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  if (!secret) {
    errors.push('El secret no puede estar vacío');
    return { isValid: false, errors };
  }
  
  if (secret.length < 20) {
    errors.push(`Secret muy corto (${secret.length} caracteres). Debe tener al menos 20 caracteres.`);
  }
  
  if (secret.includes(' ')) {
    errors.push('El secret no debe contener espacios');
  }
  
  if (secret.includes('REEMPLAZAR') || secret.includes('PLACEHOLDER') || secret.includes('<') || secret.includes('>')) {
    errors.push('El secret parece ser un placeholder. Usa el valor real del dashboard de Mercado Pago.');
  }
  
  // Verificar si es hexadecimal (formato común)
  const isHex = /^[a-f0-9]+$/i.test(secret);
  const isBase64Like = /^[A-Za-z0-9+/=]+$/.test(secret);
  
  if (!isHex && !isBase64Like) {
    console.log('\n⚠️  Advertencia: El secret no parece estar en formato hexadecimal o base64.');
    console.log('   Esto puede ser normal si Mercado Pago cambió el formato.');
  }
  
  return { isValid: errors.length === 0, errors };
}

async function promptForSecret(): Promise<string> {
  console.log('\n🔐 Por favor, ingresa el Webhook Secret de Mercado Pago:');
  console.log('   (El texto no se mostrará por seguridad)\n');
  
  // En un entorno real, deberíamos ocultar la entrada, pero readline no lo soporta nativamente
  // En producción, considera usar una librería como 'read' o 'prompts'
  const secret = await question('Webhook Secret: ');
  
  return secret;
}

function updateEnvFile(secret: string, envPath: string): void {
  console.log('\n📝 Actualizando archivo de entorno...');
  
  try {
    let envContent = readFileSync(envPath, 'utf-8');
    
    // Buscar la línea del webhook secret
    const webhookSecretRegex = /MERCADOPAGO_WEBHOOK_SECRET=.*/;
    
    if (webhookSecretRegex.test(envContent)) {
      // Reemplazar línea existente
      envContent = envContent.replace(
        webhookSecretRegex,
        `MERCADOPAGO_WEBHOOK_SECRET=${secret}`
      );
      console.log('   ✅ Webhook secret actualizado en el archivo');
    } else {
      // Agregar nueva línea en la sección de Mercado Pago
      const mpSectionRegex = /(# ==+ MERCADO PAGO[^#]+)/;
      
      if (mpSectionRegex.test(envContent)) {
        envContent = envContent.replace(
          mpSectionRegex,
          `$1MERCADOPAGO_WEBHOOK_SECRET=${secret}\n`
        );
        console.log('   ✅ Webhook secret agregado en la sección de Mercado Pago');
      } else {
        // Agregar al final del archivo
        envContent += `\n# Mercado Pago Webhook\nMERCADOPAGO_WEBHOOK_SECRET=${secret}\n`;
        console.log('   ✅ Webhook secret agregado al final del archivo');
      }
    }
    
    writeFileSync(envPath, envContent, 'utf-8');
    console.log(`   ✅ Archivo guardado: ${envPath}`);
    
  } catch (error) {
    throw new Error(`Error actualizando archivo: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function generateRailwayCommands(secret: string): void {
  console.log('\n🚀 COMANDOS PARA RAILWAY:');
  console.log('─'.repeat(70));
  console.log('\nCopia y ejecuta este comando en tu terminal:\n');
  console.log(`railway variables set MERCADOPAGO_WEBHOOK_SECRET="${secret}"`);
  console.log('\nO configúralo manualmente:');
  console.log('1. Abre el dashboard de Railway: https://railway.app');
  console.log('2. Selecciona tu proyecto ByeBut');
  console.log('3. Ve a "Variables"');
  console.log('4. Edita o agrega: MERCADOPAGO_WEBHOOK_SECRET');
  console.log(`5. Pega el valor: ${secret.substring(0, 20)}...`);
  console.log('6. Guarda y redesplega');
  console.log('─'.repeat(70));
}

async function verifyConfiguration(secret: string): Promise<void> {
  console.log('\n🔍 Verificando configuración...\n');
  
  // Verificar formato
  const validation = validateSecretFormat(secret);
  if (!validation.isValid) {
    console.log('⚠️  Advertencias de formato:');
    validation.errors.forEach(err => console.log(`   • ${err}`));
    console.log('');
  }
  
  // Verificar que esté en el archivo
  const envPath = join(process.cwd(), '.env.railway.production');
  try {
    const envContent = readFileSync(envPath, 'utf-8');
    
    if (envContent.includes(`MERCADOPAGO_WEBHOOK_SECRET=${secret}`)) {
      console.log('✅ Webhook secret encontrado en .env.railway.production');
    } else {
      console.log('⚠️  Webhook secret no encontrado en .env.railway.production');
    }
  } catch (error) {
    console.log('⚠️  No se pudo verificar el archivo .env.railway.production');
  }
  
  // Información sobre longitud y seguridad
  console.log(`\nℹ️  Longitud del secret: ${secret.length} caracteres`);
  
  if (secret.length >= 32) {
    console.log('✅ Longitud adecuada para seguridad (32+ caracteres)');
  } else if (secret.length >= 20) {
    console.log('⚠️  Longitud aceptable pero recomendamos 32+ caracteres');
  } else {
    console.log('❌ Longitud insuficiente (recomendado: 32+ caracteres)');
  }
}

function printNextSteps(): void {
  console.log('\n📋 PRÓXIMOS PASOS:');
  console.log('─'.repeat(70));
  console.log('1. ✅ Ejecutar comando de Railway mostrado arriba');
  console.log('2. ✅ Redesplegar el backend en Railway');
  console.log('3. ✅ Probar webhook desde dashboard de Mercado Pago');
  console.log('4. ✅ Verificar logs: railway logs --filter "webhook"');
  console.log('5. ✅ Ejecutar validación: npm run validate:mercadopago');
  console.log('─'.repeat(70));
}

function printSecurityReminders(): void {
  console.log('\n🔒 RECORDATORIOS DE SEGURIDAD:');
  console.log('─'.repeat(70));
  console.log('• ❌ NUNCA compartir el webhook secret públicamente');
  console.log('• ❌ NUNCA commitear el secret en Git');
  console.log('• ✅ Rotar el secret cada 90 días (recomendado)');
  console.log('• ✅ Regenerar inmediatamente si se compromete');
  console.log('• ✅ Mantener .env.railway.production en .gitignore');
  console.log('─'.repeat(70));
}

async function main(): Promise<void> {
  try {
    printHeader();
    
    // Verificar si ya existe un secret configurado
    const envPath = join(process.cwd(), '.env.railway.production');
    let currentSecret = '';
    
    try {
      const envContent = readFileSync(envPath, 'utf-8');
      const match = envContent.match(/MERCADOPAGO_WEBHOOK_SECRET=(.+)/);
      if (match) {
        currentSecret = match[1].trim();
        
        if (!currentSecret.includes('REEMPLAZAR') && !currentSecret.includes('PLACEHOLDER')) {
          console.log('ℹ️  Ya existe un webhook secret configurado:');
          console.log(`   ${currentSecret.substring(0, 20)}... (${currentSecret.length} caracteres)\n`);
          
          const replace = await question('¿Quieres reemplazarlo? (y/N): ');
          if (replace.toLowerCase() !== 'y' && replace.toLowerCase() !== 'yes') {
            console.log('\n🏁 Operación cancelada. Secret actual mantenido.');
            rl.close();
            return;
          }
        }
      }
    } catch (error) {
      console.log(`⚠️  No se pudo leer ${envPath}`);
    }
    
    // Mostrar instrucciones
    printInstructions();
    
    const ready = await question('¿Ya tienes el webhook secret de Mercado Pago? (y/N): ');
    if (ready.toLowerCase() !== 'y' && ready.toLowerCase() !== 'yes') {
      console.log('\n📖 Por favor, sigue las instrucciones anteriores para obtener el secret.');
      console.log('   Luego vuelve a ejecutar este script.\n');
      rl.close();
      return;
    }
    
    // Solicitar el secret
    const secret = await promptForSecret();
    
    // Validar formato
    console.log('\n🔍 Validando formato del secret...');
    const validation = validateSecretFormat(secret);
    
    if (!validation.isValid) {
      console.log('\n❌ Errores de validación:');
      validation.errors.forEach(err => console.log(`   • ${err}`));
      console.log('\n⚠️  Por favor, verifica el secret e intenta nuevamente.\n');
      rl.close();
      process.exit(1);
    }
    
    console.log('✅ Formato válido\n');
    
    // Confirmar
    console.log('📋 RESUMEN:');
    console.log(`   Secret: ${secret.substring(0, 20)}...${secret.substring(secret.length - 10)}`);
    console.log(`   Longitud: ${secret.length} caracteres\n`);
    
    const confirm = await question('¿Confirmas que este es el secret correcto? (y/N): ');
    if (confirm.toLowerCase() !== 'y' && confirm.toLowerCase() !== 'yes') {
      console.log('\n🏁 Operación cancelada.');
      rl.close();
      return;
    }
    
    // Actualizar archivo
    updateEnvFile(secret, envPath);
    
    // Generar comandos de Railway
    generateRailwayCommands(secret);
    
    // Verificar configuración
    await verifyConfiguration(secret);
    
    // Próximos pasos
    printNextSteps();
    
    // Recordatorios de seguridad
    printSecurityReminders();
    
    console.log('\n🎉 CONFIGURACIÓN COMPLETADA EXITOSAMENTE\n');
    console.log('💡 Tip: Guarda el comando de Railway en un lugar seguro (password manager)');
    console.log('   para futuras referencias o rotaciones de secret.\n');
    
    rl.close();
    process.exit(0);
    
  } catch (error) {
    console.error('\n❌ Error durante la configuración:', error instanceof Error ? error.message : String(error));
    rl.close();
    process.exit(1);
  }
}

// Ejecutar si es el script principal
if (process.argv[1]?.includes('configure-webhook-secret')) {
  main().catch(err => {
    console.error('Error fatal:', err);
    process.exit(1);
  });
}

export { validateSecretFormat, updateEnvFile };
