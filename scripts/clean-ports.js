// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * clean-ports.js
 * 
 * Intenta liberar los puertos utilizados por el entorno de desarrollo de ByeBut:
 *   - Puerto 3000: landing-next (Next.js dev server)
 *   - Puerto 3002: API backend (Express/Hono)
 *   - Puerto 8080: Rust sidecar
 * 
 * Funciona en Windows, macOS y Linux. En Windows utiliza netstat + taskkill.
 * En entornos UNIX utiliza lsof + kill.
 * 
 * Si un puerto no está en uso simplemente continúa sin error.
 */

import { execSync } from 'child_process';
import { platform } from 'os';

const PORTS = [3000, 3002, 8080, 8081, 8082];
const IS_WINDOWS = platform() === 'win32';

function killPortWindows(port) {
  try {
    // Obtener los PIDs que escuchan en el puerto
    const result = execSync(
      `netstat -ano | findstr :${port}`,
      { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }
    );

    const lines = result.split('\n').filter(Boolean);
    const pids = new Set();

    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      // La última columna en netstat -ano es el PID
      const pid = parts[parts.length - 1];
      if (pid && /^\d+$/.test(pid) && pid !== '0') {
        pids.add(pid);
      }
    }

    if (pids.size === 0) {
      console.log(`✓ Puerto ${port} ya estaba libre.`);
      return;
    }

    for (const pid of pids) {
      try {
        execSync(`taskkill /F /PID ${pid}`, { stdio: 'pipe' });
        console.log(`✓ Proceso PID ${pid} en puerto ${port} finalizado.`);
      } catch {
        // Ignorar si el proceso ya no existe
      }
    }
  } catch {
    // El puerto no estaba siendo utilizado
    console.log(`✓ Puerto ${port} ya estaba libre.`);
  }
}

function killPortUnix(port) {
  try {
    const result = execSync(
      `lsof -ti tcp:${port}`,
      { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }
    );

    const pids = result.split('\n').filter(Boolean);

    if (pids.length === 0) {
      console.log(`✓ Puerto ${port} ya estaba libre.`);
      return;
    }

    for (const pid of pids) {
      try {
        execSync(`kill -9 ${pid.trim()}`, { stdio: 'pipe' });
        console.log(`✓ Proceso PID ${pid.trim()} en puerto ${port} finalizado.`);
      } catch {
        // Ignorar si el proceso ya no existe
      }
    }
  } catch {
    console.log(`✓ Puerto ${port} ya estaba libre.`);
  }
}

console.log('🧹 Limpiando puertos del entorno de desarrollo ByeBut...\n');

for (const port of PORTS) {
  if (IS_WINDOWS) {
    killPortWindows(port);
  } else {
    killPortUnix(port);
  }
}

console.log('\n✅ Puertos liberados. Iniciando servidores de desarrollo...\n');
