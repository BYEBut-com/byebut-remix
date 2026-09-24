/**
 * REPORT METADATA & VERSIONING MODULE
 * 
 * Solves Audit Issues 1.4, 1.11, 1.12:
 * - Adds timestamp, config hash, git info to all reports
 * - Enables reproducibility
 * - Provides invalidation logic
 * 
 * Created: 2026-09-02
 */

import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';
import { ConfigDEValoración, calcularHashDeConfig } from '../config/schema';

/**
 * Metadata completa de un reporte de valoración
 */
export interface ReportMetadata {
  // Identificación
  reportId: string;                    // UUID único del reporte
  generatedAt: Date;                   // Timestamp exacto de generación
  
  // Configuración
  configHash: string;                  // SHA-256 del YAML de config usado
  configSnapshot: Partial<ConfigDEValoración>; // Snapshot de valores críticos
  
  // Código analizado
  codeSnapshot: {
    commitHash?: string;               // Git commit hash
    branch?: string;                   // Git branch
    isDirty?: boolean;                 // Workspace tiene cambios uncommitted
    totalSLOC: number;                 // Total SLOC en el snapshot
    filesAnalyzed: number;             // Cantidad de archivos analizados
  };
  
  // Tool
  toolVersion: string;                 // Versión del sistema de valoración
  
  // Validación
  isValid: boolean;                    // True si reportage aún es válido
  invalidatedBy?: string[];            // Lista de razones de invalidación
  validatedAt?: Date;                  // Última vez que se validó
}

/**
 * Genera un ID único para el reporte
 */
function generarReportId(): string {
  return `vr-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Obtiene información de Git del workspace
 * Retorna undefined si no es un repo Git o si git no está disponible
 */
function obtenerGitInfo(workspacePath: string): {
  commitHash?: string;
  branch?: string;
  isDirty?: boolean;
} | undefined {
  try {
    const commitHash = execSync('git rev-parse HEAD', {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'ignore'],
    }).trim();
    
    const branch = execSync('git rev-parse --abbrev-ref HEAD', {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'ignore'],
    }).trim();
    
    const status = execSync('git status --porcelain', {
      cwd: workspacePath,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'ignore'],
    }).trim();
    
    const isDirty = status.length > 0;
    
    return { commitHash, branch, isDirty };
  } catch (error) {
    // Git no disponible o no es un repo
    return undefined;
  }
}

/**
 * Obtiene la versión del tool desde package.json
 */
function obtenerToolVersion(): string {
  try {
    const packageJsonPath = path.join(__dirname, '../../package.json');
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
    return packageJson.version || 'unknown';
  } catch (error) {
    return 'unknown';
  }
}

/**
 * Crea un snapshot de valores críticos de configuración
 * Solo guarda los valores que afectan significativamente la valoración
 */
function crearConfigSnapshot(config: ConfigDEValoración): Partial<ConfigDEValoración> {
  return {
    parámetrosDECOCOMO: config.parámetrosDECOCOMO,
    cocomoScaleFactors: config.cocomoScaleFactors,
    cocomoDrivers: config.cocomoDrivers,
    rangoDeWACC: config.rangoDeWACC,
    tasasDEObsolescencia: config.tasasDEObsolescencia,
    technicalDebtRates: config.technicalDebtRates,
    dcfAssumptions: config.dcfAssumptions,
    factoresDEaceleraciónDEIA: config.factoresDEaceleraciónDEIA,
    tasasDEDesarrollador: config.tasasDEDesarrollador,
  };
}

/**
 * Genera metadata completa para un nuevo reporte
 * 
 * @param config Configuración usada para generar el reporte
 * @param workspacePath Path al workspace analizado
 * @param totalSLOC Total de líneas de código analizadas
 * @param filesAnalyzed Cantidad de archivos analizados
 * @returns Metadata completa del reporte
 */
export function generarMetadata(
  config: ConfigDEValoración,
  workspacePath: string,
  totalSLOC: number,
  filesAnalyzed: number
): ReportMetadata {
  const gitInfo = obtenerGitInfo(workspacePath);
  
  return {
    reportId: generarReportId(),
    generatedAt: new Date(),
    configHash: calcularHashDeConfig(config),
    configSnapshot: crearConfigSnapshot(config),
    codeSnapshot: {
      commitHash: gitInfo?.commitHash,
      branch: gitInfo?.branch,
      isDirty: gitInfo?.isDirty,
      totalSLOC,
      filesAnalyzed,
    },
    toolVersion: obtenerToolVersion(),
    isValid: true,
  };
}

/**
 * Serializa metadata a formato JSON legible
 */
export function serializarMetadata(metadata: ReportMetadata): string {
  return JSON.stringify(metadata, null, 2);
}

/**
 * Deserializa metadata desde JSON
 */
export function deserializarMetadata(json: string): ReportMetadata {
  const parsed = JSON.parse(json);
  
  // Convertir strings de fecha a Date objects
  parsed.generatedAt = new Date(parsed.generatedAt);
  if (parsed.validatedAt) {
    parsed.validatedAt = new Date(parsed.validatedAt);
  }
  
  return parsed;
}

/**
 * Genera el header de metadata para incluir en reportes Markdown
 */
export function generarMarkdownHeader(metadata: ReportMetadata): string {
  const gitSection = metadata.codeSnapshot.commitHash
    ? `- **Git Commit**: \`${metadata.codeSnapshot.commitHash.substring(0, 8)}\` (${metadata.codeSnapshot.branch})
- **Workspace Status**: ${metadata.codeSnapshot.isDirty ? '⚠️ Uncommitted changes' : '✅ Clean'}`
    : '- **Git Info**: Not available (not a git repository)';
  
  return `---
**REPORT METADATA**
- **Report ID**: \`${metadata.reportId}\`
- **Generated**: ${metadata.generatedAt.toISOString()}
- **Config Hash**: \`${metadata.configHash.substring(0, 16)}...\`
- **Tool Version**: ${metadata.toolVersion}
${gitSection}
- **Code Analyzed**: ${metadata.codeSnapshot.totalSLOC.toLocaleString()} SLOC across ${metadata.codeSnapshot.filesAnalyzed} files
- **Valid**: ${metadata.isValid ? '✅ Yes' : '❌ No' + (metadata.invalidatedBy ? ` (${metadata.invalidatedBy.join(', ')})` : '')}
---

`;
}

/**
 * Genera el footer de metadata para incluir en reportes
 */
export function generarMarkdownFooter(metadata: ReportMetadata): string {
  return `

---
**Report Generation Details**
- Generated at: ${metadata.generatedAt.toLocaleString('en-US', { timeZone: 'UTC', dateStyle: 'full', timeStyle: 'long' })}
- Configuration hash: \`${metadata.configHash}\`
- Report ID: \`${metadata.reportId}\`
- Tool version: ${metadata.toolVersion}
${metadata.codeSnapshot.commitHash ? `- Code snapshot: \`${metadata.codeSnapshot.commitHash}\`` : ''}

*This report was generated automatically. To reproduce, use the same configuration file (hash: \`${metadata.configHash.substring(0, 16)}...\`) and codebase snapshot.*
---
`;
}

/**
 * Valida si un reporte sigue siendo válido comparando con configuración actual
 * 
 * @param reportMetadata Metadata del reporte guardado
 * @param currentConfig Configuración actual del sistema
 * @returns Objeto con validación + lista de cambios detectados
 */
export function validarReporte(
  reportMetadata: ReportMetadata,
  currentConfig: ConfigDEValoración
): {
  isValid: boolean;
  changes: string[];
  recommendation: string;
} {
  const changes: string[] = [];
  const currentHash = calcularHashDeConfig(currentConfig);
  
  // Si los hashes coinciden, el reporte es válido
  if (reportMetadata.configHash === currentHash) {
    return {
      isValid: true,
      changes: [],
      recommendation: 'Report is up-to-date with current configuration.',
    };
  }
  
  // Detectar cambios específicos en valores críticos
  const currentSnapshot = crearConfigSnapshot(currentConfig);
  const oldSnapshot = reportMetadata.configSnapshot;
  
  // Comparar WACC
  if (JSON.stringify(oldSnapshot.rangoDeWACC) !== JSON.stringify(currentSnapshot.rangoDeWACC)) {
    changes.push('WACC rates changed');
  }
  
  // Comparar COCOMO parameters
  if (JSON.stringify(oldSnapshot.parámetrosDECOCOMO) !== JSON.stringify(currentSnapshot.parámetrosDECOCOMO)) {
    changes.push('COCOMO parameters changed');
  }
  
  // Comparar Cost Drivers
  if (JSON.stringify(oldSnapshot.cocomoDrivers) !== JSON.stringify(currentSnapshot.cocomoDrivers)) {
    changes.push('COCOMO cost drivers changed');
  }
  
  // Comparar Scale Factors
  if (JSON.stringify(oldSnapshot.cocomoScaleFactors) !== JSON.stringify(currentSnapshot.cocomoScaleFactors)) {
    changes.push('COCOMO scale factors changed');
  }
  
  // Comparar DCF assumptions
  if (JSON.stringify(oldSnapshot.dcfAssumptions) !== JSON.stringify(currentSnapshot.dcfAssumptions)) {
    changes.push('DCF assumptions changed');
  }
  
  // Comparar Technical Debt Rates
  if (JSON.stringify(oldSnapshot.technicalDebtRates) !== JSON.stringify(currentSnapshot.technicalDebtRates)) {
    changes.push('Technical debt rates changed');
  }
  
  // Comparar AI acceleration factors
  if (JSON.stringify(oldSnapshot.factoresDEaceleraciónDEIA) !== JSON.stringify(currentSnapshot.factoresDEaceleraciónDEIA)) {
    changes.push('AI acceleration factors changed');
  }
  
  // Comparar Developer rates
  if (JSON.stringify(oldSnapshot.tasasDEDesarrollador) !== JSON.stringify(currentSnapshot.tasasDEDesarrollador)) {
    changes.push('Developer rates changed');
  }
  
  // Comparar Obsolescence rates
  if (JSON.stringify(oldSnapshot.tasasDEObsolescencia) !== JSON.stringify(currentSnapshot.tasasDEObsolescencia)) {
    changes.push('Obsolescence rates changed');
  }
  
  const recommendation = changes.length > 0
    ? `⚠️ Report is STALE. Configuration has changed: ${changes.join(', ')}. Regenerate report to see updated valuations.`
    : `⚠️ Report configuration differs but critical parameters unchanged. Minor config update detected.`;
  
  return {
    isValid: changes.length === 0,
    changes,
    recommendation,
  };
}

/**
 * Guarda metadata en archivo JSON junto al reporte
 * 
 * @param metadata Metadata del reporte
 * @param reportPath Path al archivo de reporte (e.g., "report.md")
 * @returns Path al archivo de metadata guardado
 */
export function guardarMetadata(metadata: ReportMetadata, reportPath: string): string {
  const metadataPath = reportPath.replace(/\.(md|xlsx|pdf|html)$/, '.metadata.json');
  fs.writeFileSync(metadataPath, serializarMetadata(metadata), 'utf-8');
  return metadataPath;
}

/**
 * Carga metadata desde archivo
 * 
 * @param reportPath Path al archivo de reporte
 * @returns Metadata deserializada o undefined si no existe
 */
export function cargarMetadata(reportPath: string): ReportMetadata | undefined {
  const metadataPath = reportPath.replace(/\.(md|xlsx|pdf|html)$/, '.metadata.json');
  
  if (!fs.existsSync(metadataPath)) {
    return undefined;
  }
  
  try {
    const json = fs.readFileSync(metadataPath, 'utf-8');
    return deserializarMetadata(json);
  } catch (error) {
    console.warn(`Failed to load metadata from ${metadataPath}:`, error);
    return undefined;
  }
}

/**
 * Compara dos reportes y genera un delta summary
 * 
 * @param oldMetadata Metadata del reporte antiguo
 * @param newMetadata Metadata del reporte nuevo
 * @returns String con resumen de cambios
 */
export function compararReportes(
  oldMetadata: ReportMetadata,
  newMetadata: ReportMetadata
): string {
  const lines: string[] = [];
  
  lines.push('# REPORT COMPARISON\n');
  lines.push(`**Old Report**: ${oldMetadata.reportId} (generated ${oldMetadata.generatedAt.toLocaleString()})`);
  lines.push(`**New Report**: ${newMetadata.reportId} (generated ${newMetadata.generatedAt.toLocaleString()})`);
  lines.push('');
  
  // Config changes
  if (oldMetadata.configHash !== newMetadata.configHash) {
    lines.push('## Configuration Changes');
    const validation = validarReporte(oldMetadata, newMetadata.configSnapshot as ConfigDEValoración);
    validation.changes.forEach(change => lines.push(`- ${change}`));
    lines.push('');
  } else {
    lines.push('## Configuration');
    lines.push('✅ No changes detected');
    lines.push('');
  }
  
  // Code changes
  if (oldMetadata.codeSnapshot.commitHash !== newMetadata.codeSnapshot.commitHash) {
    lines.push('## Codebase Changes');
    lines.push(`- Old commit: \`${oldMetadata.codeSnapshot.commitHash?.substring(0, 8) || 'N/A'}\``);
    lines.push(`- New commit: \`${newMetadata.codeSnapshot.commitHash?.substring(0, 8) || 'N/A'}\``);
    const slocDelta = newMetadata.codeSnapshot.totalSLOC - oldMetadata.codeSnapshot.totalSLOC;
    const slocDeltaPercent = ((slocDelta / oldMetadata.codeSnapshot.totalSLOC) * 100).toFixed(1);
    lines.push(`- SLOC delta: ${slocDelta > 0 ? '+' : ''}${slocDelta} (${slocDeltaPercent}%)`);
    lines.push('');
  } else {
    lines.push('## Codebase');
    lines.push('✅ No changes detected');
    lines.push('');
  }
  
  return lines.join('\n');
}
