/**
 * Script para limpiar puertos ocupados antes de iniciar los servicios
 * Este script mata cualquier proceso que esté usando los puertos configurados
 */

import { execSync } from 'child_process';

const ports = [3000, 3001, 3002, 8080];

function killProcessOnPort(port) {
  try {
    // Windows: matar proceso en puerto específico
    const result = execSync(`netstat -ano | findstr :${port}`, { encoding: 'utf-8' });
    
    if (result.trim()) {
      const lines = result.split('\n').filter(line => line.includes('LISTENING'));
      
      lines.forEach(line => {
        const parts = line.trim().split(/\s+/);
        const pid = parts[parts.length - 1];
        
        if (pid && !isNaN(pid)) {
          try {
            execSync(`taskkill /F /PID ${pid}`, { encoding: 'utf-8' });
            console.log(`✅ Port ${port}: Process ${pid} killed`);
          } catch (error) {
            console.log(`⚠️  Port ${port}: Could not kill process ${pid}`);
          }
        }
      });
    } else {
      console.log(`✅ Port ${port}: Available`);
    }
  } catch (error) {
    // El puerto está libre (netstat retorna error si no encuentra nada)
    console.log(`✅ Port ${port}: Available`);
  }
}

console.log('🧹 Cleaning ports...');
ports.forEach(killProcessOnPort);
console.log('✨ Port cleanup complete');