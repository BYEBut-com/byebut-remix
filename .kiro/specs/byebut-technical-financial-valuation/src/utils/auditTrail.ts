/**
 * CONFIGURATION AUDIT TRAIL MODULE
 * 
 * Solves Audit Issue 1.9:
 * - Tracks all configuration changes
 * - Records who changed what and when
 * - Calculates impact of changes on valuation
 * - Stores changes in newline-delimited JSON (JSONL) format
 * 
 * Created: 2026-09-02
 */

import * as fs from 'fs';
import * as path from 'path';
import { ConfigDEValoración, calcularHashDeConfig } from '../config/schema';

/**
 * Evento de cambio de configuración
 */
export interface ConfigChangeEvent {
  // Identificación
  timestamp: Date;                   // Cuándo ocurrió el cambio
  user?: string;                     // Quién hizo el cambio (opcional)
  
  // Cambio
  parameter: string;                 // Qué parámetro cambió (path en dot notation)
  oldValue: unknown;                 // Valor anterior
  newValue: unknown;                 // Valor nuevo
  
  // Config completa
  configHashBefore: string;          // Hash de config antes del cambio
  configHashAfter: string;           // Hash de config después del cambio
  
  // Impacto (estimado)
  impactAnalysis?: {
    affectedMethodologies: string[]; // Qué metodologías se ven afectadas
    estimatedDeltaPercent?: number;  // Cambio estimado en valoración (%)
    severity: 'low' | 'medium' | 'high'; // Severidad del cambio
    description: string;             // Descripción del impacto
  };
}

/**
 * Path al archivo de audit trail
 * Por defecto: logs/config_audit_trail.jsonl
 */
function obtenerAuditTrailPath(customPath?: string): string {
  if (customPath) {
    return customPath;
  }
  
  const logsDir = path.join(process.cwd(), 'logs');
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
  }
  
  return path.join(logsDir, 'config_audit_trail.jsonl');
}

/**
 * Detecta cambios entre dos configuraciones
 * Retorna array de paths de parámetros que cambiaron
 */
function detectarCambios(
  oldConfig: ConfigDEValoración,
  newConfig: ConfigDEValoración,
  prefix: string = ''
): Array<{ path: string; oldValue: unknown; newValue: unknown }> {
  const changes: Array<{ path: string; oldValue: unknown; newValue: unknown }> = [];
  
  function comparar(oldVal: unknown, newVal: unknown, currentPath: string) {
    // Si son iguales, no hay cambio
    if (JSON.stringify(oldVal) === JSON.stringify(newVal)) {
      return;
    }
    
    // Si uno es undefined, el otro no
    if (oldVal === undefined || newVal === undefined) {
      changes.push({ path: currentPath, oldValue: oldVal, newValue: newVal });
      return;
    }
    
    // Si ambos son objetos, comparar recursivamente
    if (typeof oldVal === 'object' && typeof newVal === 'object' && oldVal !== null && newVal !== null) {
      const allKeys = new Set([...Object.keys(oldVal), ...Object.keys(newVal)]);
      allKeys.forEach(key => {
        const newPath = currentPath ? `${currentPath}.${key}` : key;
        comparar((oldVal as any)[key], (newVal as any)[key], newPath);
      });
    } else {
      // Valores primitivos diferentes
      changes.push({ path: currentPath, oldValue: oldVal, newValue: newVal });
    }
  }
  
  comparar(oldConfig, newConfig, prefix);
  return changes;
}

/**
 * Analiza el impacto de un cambio de parámetro en la valoración
 */
function analizarImpacto(parameter: string, oldValue: unknown, newValue: unknown): ConfigChangeEvent['impactAnalysis'] {
  // Mapeo de parámetros a metodologías afectadas
  const impactMap: Record<string, { methodologies: string[]; severity: 'low' | 'medium' | 'high' }> = {
    'rangoDeWACC': { methodologies: ['DCF'], severity: 'high' },
    'parámetrosDECOCOMO': { methodologies: ['RCN', 'RCNLD'], severity: 'high' },
    'cocomoDrivers': { methodologies: ['RCN', 'RCNLD'], severity: 'medium' },
    'cocomoScaleFactors': { methodologies: ['RCN', 'RCNLD'], severity: 'medium' },
    'dcfAssumptions': { methodologies: ['DCF'], severity: 'high' },
    'factoresDEaceleraciónDEIA': { methodologies: ['RCN', 'RCNLD'], severity: 'medium' },
    'tasasDEDesarrollador': { methodologies: ['RCN', 'RCNLD'], severity: 'medium' },
    'tasasDEObsolescencia': { methodologies: ['RCNLD'], severity: 'medium' },
    'technicalDebtRates': { methodologies: ['Technical Debt Quantification'], severity: 'low' },
    'datosDelMercado': { methodologies: ['Comparables', 'Berkus'], severity: 'low' },
    'methodologyWeights': { methodologies: ['Blended Valuation'], severity: 'high' },
  };
  
  // Buscar el prefijo del parámetro en el mapa
  let matchedKey: string | undefined;
  for (const key of Object.keys(impactMap)) {
    if (parameter.startsWith(key)) {
      matchedKey = key;
      break;
    }
  }
  
  if (!matchedKey) {
    return {
      affectedMethodologies: ['Unknown'],
      severity: 'low',
      description: `Parameter "${parameter}" changed, but impact is not well-defined.`,
    };
  }
  
  const impact = impactMap[matchedKey];
  
  // Calcular delta estimado (heurística simple)
  let estimatedDeltaPercent: number | undefined;
  
  if (parameter.includes('WACC')) {
    // WACC tiene impacto directo en DCF
    const oldWacc = typeof oldValue === 'number' ? oldValue : 0.45;
    const newWacc = typeof newValue === 'number' ? newValue : 0.45;
    estimatedDeltaPercent = ((oldWacc - newWacc) / oldWacc) * 100;
  } else if (parameter.includes('factoresDEaceleraciónDEIA')) {
    // Aceleración IA afecta esfuerzo
    const oldFactor = typeof oldValue === 'number' ? oldValue : 3.0;
    const newFactor = typeof newValue === 'number' ? newValue : 3.0;
    estimatedDeltaPercent = ((newFactor - oldFactor) / oldFactor) * 100;
  }
  
  const description = estimatedDeltaPercent !== undefined
    ? `${impact.methodologies.join(', ')} valuation will change by approximately ${estimatedDeltaPercent > 0 ? '+' : ''}${estimatedDeltaPercent.toFixed(1)}%`
    : `${impact.methodologies.join(', ')} valuation will be affected.`;
  
  return {
    affectedMethodologies: impact.methodologies,
    estimatedDeltaPercent,
    severity: impact.severity,
    description,
  };
}

/**
 * Registra un cambio de configuración en el audit trail
 * 
 * @param oldConfig Configuración anterior
 * @param newConfig Configuración nueva
 * @param user Usuario que hizo el cambio (opcional)
 * @param auditTrailPath Path personalizado al archivo de audit trail (opcional)
 */
export function registrarCambios(
  oldConfig: ConfigDEValoración,
  newConfig: ConfigDEValoración,
  user?: string,
  auditTrailPath?: string
): void {
  const cambios = detectarCambios(oldConfig, newConfig);
  
  if (cambios.length === 0) {
    // No hay cambios, no registrar
    return;
  }
  
  const configHashBefore = calcularHashDeConfig(oldConfig);
  const configHashAfter = calcularHashDeConfig(newConfig);
  const timestamp = new Date();
  
  const trailPath = obtenerAuditTrailPath(auditTrailPath);
  const stream = fs.createWriteStream(trailPath, { flags: 'a' });
  
  cambios.forEach(({ path: parameter, oldValue, newValue }) => {
    const event: ConfigChangeEvent = {
      timestamp,
      user,
      parameter,
      oldValue,
      newValue,
      configHashBefore,
      configHashAfter,
      impactAnalysis: analizarImpacto(parameter, oldValue, newValue),
    };
    
    // Escribir como JSON newline-delimited
    stream.write(JSON.stringify(event) + '\n');
  });
  
  stream.end();
}

/**
 * Lee todo el audit trail desde el archivo
 * 
 * @param auditTrailPath Path personalizado (opcional)
 * @returns Array de eventos ordenados cronológicamente
 */
export function leerAuditTrail(auditTrailPath?: string): ConfigChangeEvent[] {
  const trailPath = obtenerAuditTrailPath(auditTrailPath);
  
  if (!fs.existsSync(trailPath)) {
    return [];
  }
  
  const content = fs.readFileSync(trailPath, 'utf-8');
  const lines = content.split('\n').filter(line => line.trim().length > 0);
  
  return lines.map(line => {
    const event = JSON.parse(line);
    event.timestamp = new Date(event.timestamp);
    return event;
  });
}

/**
 * Lee eventos del audit trail dentro de un rango de fechas
 */
export function leerAuditTrailPorRango(
  desde: Date,
  hasta: Date,
  auditTrailPath?: string
): ConfigChangeEvent[] {
  const allEvents = leerAuditTrail(auditTrailPath);
  
  return allEvents.filter(event => {
    return event.timestamp >= desde && event.timestamp <= hasta;
  });
}

/**
 * Lee eventos que afectan a una metodología específica
 */
export function leerCambiosPorMetodología(
  metodología: string,
  auditTrailPath?: string
): ConfigChangeEvent[] {
  const allEvents = leerAuditTrail(auditTrailPath);
  
  return allEvents.filter(event => {
    return event.impactAnalysis?.affectedMethodologies.includes(metodología);
  });
}

/**
 * Genera un reporte markdown del audit trail
 * 
 * @param eventos Lista de eventos a reportar
 * @returns String con reporte en Markdown
 */
export function generarReporteAuditTrail(eventos: ConfigChangeEvent[]): string {
  if (eventos.length === 0) {
    return '# Configuration Audit Trail\n\n*No changes recorded.*\n';
  }
  
  const lines: string[] = [];
  
  lines.push('# Configuration Audit Trail\n');
  lines.push(`**Total Changes**: ${eventos.length}\n`);
  lines.push(`**Period**: ${eventos[0].timestamp.toLocaleString()} - ${eventos[eventos.length - 1].timestamp.toLocaleString()}\n`);
  lines.push('---\n');
  
  // Agrupar por fecha
  const eventosPorDia = new Map<string, ConfigChangeEvent[]>();
  eventos.forEach(evento => {
    const dia = evento.timestamp.toISOString().split('T')[0];
    if (!eventosPorDia.has(dia)) {
      eventosPorDia.set(dia, []);
    }
    eventosPorDia.get(dia)!.push(evento);
  });
  
  eventosPorDia.forEach((eventosDelDia, dia) => {
    lines.push(`## ${dia} (${eventosDelDia.length} changes)\n`);
    
    eventosDelDia.forEach(evento => {
      const severityEmoji = evento.impactAnalysis?.severity === 'high' ? '🔴' : evento.impactAnalysis?.severity === 'medium' ? '🟡' : '🟢';
      const userInfo = evento.user ? ` by **${evento.user}**` : '';
      
      lines.push(`### ${severityEmoji} ${evento.timestamp.toLocaleTimeString()}${userInfo}\n`);
      lines.push(`**Parameter**: \`${evento.parameter}\`\n`);
      lines.push(`**Change**: \`${JSON.stringify(evento.oldValue)}\` → \`${JSON.stringify(evento.newValue)}\`\n`);
      
      if (evento.impactAnalysis) {
        lines.push(`**Impact**: ${evento.impactAnalysis.description}\n`);
        lines.push(`**Affected Methodologies**: ${evento.impactAnalysis.affectedMethodologies.join(', ')}\n`);
      }
      
      lines.push('');
    });
  });
  
  return lines.join('\n');
}

/**
 * Limpia el audit trail (cuidado: destructivo)
 * 
 * @param confirmação String "YES" para confirmar
 * @param auditTrailPath Path personalizado (opcional)
 */
export function limpiarAuditTrail(confirmación: string, auditTrailPath?: string): void {
  if (confirmación !== 'YES') {
    throw new Error('Audit trail cleanup requires explicit confirmation: pass "YES" as first argument');
  }
  
  const trailPath = obtenerAuditTrailPath(auditTrailPath);
  
  if (fs.existsSync(trailPath)) {
    fs.unlinkSync(trailPath);
  }
}

/**
 * Exporta el audit trail a formato JSON (no JSONL)
 */
export function exportarAuditTrailJSON(auditTrailPath?: string): string {
  const eventos = leerAuditTrail(auditTrailPath);
  return JSON.stringify(eventos, null, 2);
}
