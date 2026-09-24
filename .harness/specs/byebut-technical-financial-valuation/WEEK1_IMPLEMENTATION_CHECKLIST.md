# ✅ CHECKLIST: Semana 1 - Solidificación de Base

**Período:** Semana del 2-6 de Septiembre 2026  
**Objetivo:** Eliminar inconsistencias críticas + garantizar reproducibilidad  
**Horas Totales:** 25 horas (1 senior dev)  
**Criterio de Éxito:** Todos los checkboxes ✅ COMPLETADOS  

---

## TAREA 1: Extraer Hardcodes a `valuation_config.yaml` (8 horas)

### 1.1 Crear `valuation_config.yaml.example` con TODA la documentación

**Archivos a Modificar:**
- ✅ Crear: `src/config/valuation_config.yaml.example`

**Contenido Requerido:**

```yaml
# ==========================================
# VALUATION SYSTEM - CONFIGURATION REFERENCE
# ==========================================
# Copy this file to valuation_config.yaml and customize values
# All values are required unless marked as [OPTIONAL]

# ==========================================
# COCOMO II PARAMETERS
# ==========================================
cocomoII:
  # Modo: 'organic' | 'semidetached' | 'embedded'
  # ByeBut es 'organic' (small team, low precedence)
  mode: 'organic'
  
  # Constantes de COCOMO II
  # Default: a=2.94, b=1.05 (modo orgánico)
  constants:
    a: 2.94
    b: 1.05
  
  # COCOMO II COST DRIVERS
  # Escala: 0.50 a 2.00 (0.50=muy favorable, 2.00=muy adverso)
  drivers:
    # Product Factors
    RELY: 1.10      # Confiabilidad requerida (1.10 = high, app de seguridad familiar)
    DATA: 1.00      # Tamaño de base de datos (1.00 = nominal)
    CPLX: 1.15      # Complejidad del producto (1.15 = media-alta, WebSocket + crypto)
    RUSE: 1.00      # Reutilización requerida (1.00 = nominal)
    DOCU: 0.95      # Documentación (0.95 = media-baja, velocidad startup)
    
    # Platform Factors
    TIME: 1.00      # Restricción de tiempo de ejecución (1.00 = nominal)
    STOR: 1.00      # Restricción de almacenamiento (1.00 = nominal)
    PVOL: 0.95      # Volatilidad de plataforma (0.95 = cloud estable)
    
    # Personnel Factors
    ACAP: 0.85      # Capacidad de analista (0.85 = alta, fundador experimentado)
    PCAP: 0.88      # Capacidad de programador (0.88 = alta, asistido por IA)
    PCON: 1.00      # Continuidad de personal (1.00 = nominal)
    APEX: 0.95      # Experiencia en aplicaciones (0.95 = media-alta)
    PLEX: 0.95      # Experiencia en plataforma (0.95 = media-alta)
    LTEX: 0.91      # Experiencia lenguaje/herramientas (0.91 = alta)
    
    # Project Factors
    TOOL: 0.90      # Uso de herramientas software (0.90 = muy alto, asistentes IA)
    SITE: 1.00      # Desarrollo multi-sitio (1.00 = nominal)
    SCED: 1.00      # Cronograma requerido (1.00 = nominal)

  # SCALE FACTORS para cálculo de B
  # SF_total suma de abajo determina exponente
  # B = 0.91 + 0.01 × (PREC + FLEX + RESL + TEAM + PMAT)
  scaleFactors:
    PREC: 4.0       # Precedence (4.0 = bajo, dominio nuevo)
    FLEX: 3.0       # Flexibilidad de desarrollo (3.0 = media)
    RESL: 3.5       # Resolución de arquitectura/riesgo (3.5 = media-alta)
    TEAM: 2.0       # Cohesión del equipo (2.0 = alta)
    PMAT: 4.5       # Madurez del proceso (4.5 = baja, early-stage)

# ==========================================
# FUNCTION POINTS
# ==========================================
functionPoints:
  # Hours per FP (industria SaaS con IA assistance: 6-12h/FP)
  hoursPerFP:
    low: 6.0
    mid: 9.0
    high: 12.0
  
  # [OPTIONAL] Manual FP count override
  # Si dejas comentado, se calcula automáticamente
  # manualFPCount: 551

# ==========================================
# TECHNICAL DEBT PARAMETERS
# ==========================================
technicalDebt:
  # Tasas CAST (días por KLOC para remediación)
  # Benchmark CAST: 1.6-2.1 días/KLOC para deuda moderada
  remediationRatesPerKLOC:
    low: 1.6
    mid: 1.85
    high: 2.1
  
  # Pesos de severidad (multiplicadores)
  severityWeights:
    critical: 1.5   # Bloquea producción, vulnerabilidades
    high: 1.0       # Impacta mantenibilidad, APIs deprecadas
    medium: 0.5     # Cosmética, code smells menores
  
  # Tasa de obsolescencia tecnológica (% de RCN a descontar)
  # Rango: 10% (tech nueva) a 30% (tech vieja)
  obsolescenceRate: 0.20  # 20% por defecto

# ==========================================
# DEVELOPER RATES
# ==========================================
developerRates:
  latam:      # USD/hora (cargado: 1.5x salary base)
    low: 45.0
    mid: 60.0
    high: 75.0
  
  us:         # USD/hora
    low: 120.0
    mid: 150.0
    high: 180.0
  
  eu:         # EUR/hora
    low: 110.0
    mid: 135.0
    high: 160.0

# ==========================================
# AI ACCELERATION FACTORS
# ==========================================
aiAcceleration:
  # Multiplicadores de velocidad según tipo de módulo
  # Rango: 1.2x (mínimo, sistemas embebidos) a 6x (máximo, UI)
  byModuleType:
    ui:         { low: 3.0, mid: 4.5, high: 6.0 }    # React, Next.js
    backend:    { low: 2.0, mid: 3.0, high: 4.0 }    # Express, APIs
    systems:    { low: 1.2, mid: 1.6, high: 2.0 }    # Rust, sistemas
    database:   { low: 2.0, mid: 2.5, high: 3.0 }    # SQL, schemas
    infra:      { low: 2.0, mid: 3.0, high: 4.0 }    # Terraform, Docker

# ==========================================
# DCF ASSUMPTIONS
# ==========================================
dcf:
  # Discounted Cash Flow parameters
  
  # WACC (Weighted Average Cost of Capital) por región
  # Rango LatAm pre-revenue: 35-55%
  wacc:
    latam: 0.45     # 45% (high risk for pre-revenue SaaS)
    us: 0.20
    eu: 0.16
  
  # Terminal growth rate (perpetuity assumption)
  terminalGrowthRate: 0.03  # 3% long-term growth
  
  # Alternative: Exit multiple (if using multiple method instead of perpetuity)
  terminalExitMultiple: 5.0  # 5x revenue multiple
  
  # Initial OpEx estimate (Year 0 - launch)
  initialOpex: 300000        # USD
  
  # CapEx as % of revenue
  capexPercentOfRevenue: 0.05  # 5%
  
  # Year-over-year OpEx growth rates
  opexGrowthRates: [0.15, 0.12, 0.10, 0.08, 0.07]  # Years 1-5

# ==========================================
# MARKET COMPARABLES
# ==========================================
comparables:
  # SaaS multiples by stage (2026 benchmarks)
  # ARR × multiple = valuation
  multiples:
    earlyStage:     { low: 2.0, mid: 4.5, high: 8.0 }   # Pre-revenue to $1M ARR
    growth:         { low: 5.0, mid: 8.0, high: 12.0 }  # $1M-$10M ARR
    mature:         { low: 3.0, mid: 6.0, high: 10.0 }  # $10M+ ARR
  
  # LatAm risk discount (reduce US multiple by this %)
  latamRiskDiscount: 0.30  # 30% discount vs US comparable

# ==========================================
# VC VALUATION METHODS
# ==========================================
vc:
  # Berkus Method point values (5 factors, max $500K each)
  berkusMaxPerFactor: 500000
  berkusMaxTotal: 2500000
  
  # Scorecard Method
  scorecard:
    # Baseline valuation (median pre-seed SaaS LatAm)
    baselineValuation: 2500000  # USD
    
    # Factor weights (sum = 100%)
    factors:
      teamManagement: 0.30
      marketSize: 0.25
      productTechnology: 0.15
      competitiveEnvironment: 0.10
      marketingSales: 0.10
      investmentNeeded: 0.05
      other: 0.05

# ==========================================
# STRATEGIC PREMIUMS
# ==========================================
strategic:
  # M&A scenario: premium range on top of DCF
  premiumRange:
    low: 0.20   # 20% premium
    mid: 0.50   # 50% premium
    high: 1.00  # 100% premium (full doubling)

# ==========================================
# REPORTING
# ==========================================
reporting:
  # Currency for all outputs
  baseCurrency: 'USD'  # Options: 'USD', 'EUR', 'UYU'
  
  # Decimal places for financial figures
  currencyDecimals: 0
  
  # Include sensitivity analysis in reports
  includeSensitivityAnalysis: true
  
  # Sensitivity matrix ranges
  sensivityAnalysis:
    wacc:
      range: [0.30, 0.35, 0.40, 0.45, 0.50, 0.55, 0.60]
    revenue_growth:
      range: [0.7, 0.85, 1.0, 1.15, 1.3]
    exit_multiple:
      range: [3, 4, 5, 6, 7, 8]

# ==========================================
# WORKSPACE ANALYSIS
# ==========================================
workspace:
  # Directorio raíz para análisis
  rootPath: '.'
  
  # Patrones a excluir (glob patterns)
  excludePatterns:
    - '**/node_modules/**'
    - '**/.git/**'
    - '**/dist/**'
    - '**/build/**'
    - '**/vendor/**'
    - '**/.env'
    - '**/*.backup'
  
  # Lenguajes a analizar
  languages:
    - 'typescript'
    - 'javascript'
    - 'rust'
    - 'python'
    - 'sql'
    - 'json'

# ==========================================
# LOGGING & DEBUG
# ==========================================
debug:
  # Log level: 'silent' | 'error' | 'warn' | 'info' | 'debug'
  logLevel: 'info'
  
  # Pretty-print JSON outputs
  prettyPrintJson: true
  
  # Save debug artifacts
  saveDebugArtifacts: false
  debugOutputDir: './debug'
```

**Duración:** 2 horas

### 1.2 Actualizar `src/config/schema.ts` para incluir TODOS los parámetros

**Objetivo:** Pasar de 10 parámetros a 50+ configurables

**Cambios:**

```typescript
// src/config/schema.ts

// ANTES: Schema muy minimal
const ConfigSchema = z.object({
  tasasDEDesarrollador: z.object({...}),
  wacc: z.number()
});

// DESPUÉS: Schema completo
const ConfigSchema = z.object({
  cocomoII: z.object({
    mode: z.enum(['organic', 'semidetached', 'embedded']),
    constants: z.object({
      a: z.number(),
      b: z.number()
    }),
    drivers: z.object({
      RELY: z.number(),
      DATA: z.number(),
      // ... 18 más
    }),
    scaleFactors: z.object({
      PREC: z.number(),
      FLEX: z.number(),
      // ... etc
    })
  }),
  functionPoints: z.object({...}),
  technicalDebt: z.object({...}),
  // ... etc (50+ campos)
});

export function validarConfigDEValoración(data: unknown): ConfigDEValoración {
  return ConfigSchema.parse(data);
}
```

**Duración:** 3 horas

### 1.3 Actualizar `COCOMOCalculator.ts` para usar config

**Cambios:**

```typescript
// ANTES:
export function calcularProductoDeMultiplicadores(m: EsfuerzoMultiplicadores): number {
  const rely = 1.10;  // ← HARDCODED
  const data = 1.00;  // ← HARDCODED
  // ...
}

// DESPUÉS:
export function calcularProductoDeMultiplicadores(
  m: EsfuerzoMultiplicadores,
  config: ConfigDEValoración  // ← Nuevo parámetro
): number {
  const rely = config.cocomoII.drivers.RELY;  // ← Desde config
  const data = config.cocomoII.drivers.DATA;  // ← Desde config
  // ...
}
```

**Files to Update:**
- ✅ `src/components/COCOMOCalculator.ts`
- ✅ `src/components/CuantificadorDeDeudaTécnica.ts`
- ✅ `src/orchestrator.ts` (propagar config a todos los calculadores)

**Duración:** 2 horas

### 1.4 Extraer hardcodes de `orchestrator.ts`

```typescript
// ANTES:
const opexInicial = 300000;  // Hardcoded
const capexRatio = 0.05;     // Hardcoded

// DESPUÉS:
const opexInicial = config.dcf.initialOpex;
const capexRatio = config.dcf.capexPercentOfRevenue;
```

**Duración:** 1 hora

---

## TAREA 2: Metadata + Versioning en Reportes (6 horas)

### 2.1 Crear interfaz `ReportMetadata`

```typescript
// src/types/reportMetadata.ts

export interface ReportMetadata {
  // Identificadores únicos
  reportId: string;           // UUID
  generatedAt: Date;          // ISO 8601 timestamp
  
  // Configuration tracking
  configVersion: string;      // SHA256 hash del YAML usado
  configSnapshot: {
    cocomoMode: string;
    waccRate: number;
    aiAccelerationFactor: number;
    // ... todos los parámetros críticos
  };
  
  // Code snapshot
  codeSnapshot: {
    commitHash: string;       // git commit si disponible
    branch: string;           // git branch si disponible
    scanDate: Date;
    totalSLOC: number;
  };
  
  // Tool metadata
  toolVersion: string;        // Versión del sistema de valoración
  toolName: string;           // "byebut-technical-financial-valuation"
  
  // Validity tracking
  isValid: boolean;
  validityIssues?: string[];  // ["Outdated config", "Code changed", etc.]
}
```

**Duración:** 1 hora

### 2.2 Actualizar `reportExporter.ts` para incluir metadata

```typescript
// src/utils/reportExporter.ts

// Agregar al inicio de generarMarkdown():
function generarMarkdown(data: ValuationData, opts: ExportOptions = {}): string {
  const metadata = crearMetadata(data, opts);
  
  let markdown = `# Valuation Report\n\n`;
  markdown += `## Report Metadata\n\n`;
  markdown += `| Field | Value |\n`;
  markdown += `|-------|-------|\n`;
  markdown += `| Generated | ${metadata.generatedAt.toISOString()} |\n`;
  markdown += `| Report ID | ${metadata.reportId} |\n`;
  markdown += `| Config Hash | \`${metadata.configVersion}\` |\n`;
  markdown += `| Code Commit | ${metadata.codeSnapshot.commitHash || 'N/A'} |\n`;
  markdown += `| Tool Version | ${metadata.toolVersion} |\n`;
  markdown += `| Validity | ${metadata.isValid ? '✅ Valid' : '⚠️ Stale'} |\n\n`;
  
  // ... resto del reporte
  
  return markdown;
}

// Agregar función helper:
function crearMetadata(data: ValuationData, config: ConfigDEValoración): ReportMetadata {
  const configHash = hash(JSON.stringify(config));  // SHA256
  
  return {
    reportId: generateUUID(),
    generatedAt: new Date(),
    configVersion: configHash,
    configSnapshot: {
      cocomoMode: config.cocomoII.mode,
      waccRate: config.dcf.wacc.latam,
      aiAccelerationFactor: config.aiAcceleration.byModuleType.backend.mid,
      // ... más parámetros
    },
    codeSnapshot: {
      commitHash: getGitCommitHash(),
      branch: getGitBranch(),
      scanDate: new Date(),
      totalSLOC: data.totalSLOC
    },
    toolVersion: '1.0.0',  // Leer de package.json
    toolName: 'byebut-technical-financial-valuation',
    isValid: true
  };
}
```

**Duración:** 2 horas

### 2.3 Incluir metadata en Excel también

**Duración:** 1 hora

### 2.4 Crear utilidad para leer metadata de reportes

```typescript
// src/utils/reportMetadataReader.ts

export function leerMetadataDeReporte(rutaMarkdown: string): ReportMetadata {
  const contenido = readFileSync(rutaMarkdown, 'utf-8');
  
  // Parsear tabla de metadata (regex)
  // Extraer: Report ID, Generated, Config Hash, etc.
  
  return metadata;
}

export function reporteEstaActualizado(
  rutaReporte: string,
  configActual: ConfigDEValoración
): boolean {
  const metadata = leerMetadataDeReporte(rutaReporte);
  const hashActual = hash(JSON.stringify(configActual));
  
  return metadata.configVersion === hashActual;
}
```

**Duración:** 1 hora

---

## TAREA 3: Invalidation Check Logic (4 horas)

### 3.1 Crear `ReportValidator`

```typescript
// src/utils/reportValidator.ts

export interface ValidationResult {
  isValid: boolean;
  invalidatedBy: string[];      // QUÉ parámetros cambiaron
  warnings: string[];           // Avisos (no bloquea)
  errors: string[];             // Errores (invalida)
  recommendation: string;
}

export function validarReporte(
  rutaReporte: string,
  configActual: ConfigDEValoración
): ValidationResult {
  const metadata = leerMetadataDeReporte(rutaReporte);
  
  // Detectar cambios parámetro por parámetro
  const cambios = detectarCambios(metadata.configSnapshot, configActual);
  
  if (cambios.length === 0) {
    return {
      isValid: true,
      invalidatedBy: [],
      warnings: [],
      errors: [],
      recommendation: 'This report is valid and up-to-date.'
    };
  }
  
  // Clasificar cambios por impacto
  const cambiosCríticos = cambios.filter(c => c.impact === 'critical');
  const cambiosAltos = cambios.filter(c => c.impact === 'high');
  
  return {
    isValid: cambiosCríticos.length === 0,
    invalidatedBy: cambios.map(c => `${c.parameter}: ${c.oldValue} → ${c.newValue}`),
    warnings: cambiosAltos.map(c => `Parameter "${c.parameter}" changed (${c.deltaPercent}% impact)`),
    errors: cambiosCríticos.map(c => `CRITICAL: "${c.parameter}" changed (${c.deltaPercent}% impact on valuation)`),
    recommendation: cambiosCríticos.length > 0 
      ? 'Please regenerate the report with current parameters.'
      : 'Consider regenerating with current parameters for accuracy.'
  };
}

interface ChangeDetected {
  parameter: string;
  oldValue: unknown;
  newValue: unknown;
  impact: 'low' | 'high' | 'critical';
  deltaPercent: number;
}

function detectarCambios(
  snap: ConfigSnapshot,
  config: ConfigDEValoración
): ChangeDetected[] {
  const cambios: ChangeDetected[] = [];
  
  // Comparar cada parámetro crítico
  const CRITICAL_PARAMS = [
    'wacc',
    'cocomoMode',
    'aiAccelerationFactor',
    'technicalDebtRate'
  ];
  
  for (const param of CRITICAL_PARAMS) {
    if (snap[param] !== config[param]) {
      cambios.push({
        parameter: param,
        oldValue: snap[param],
        newValue: config[param],
        impact: 'critical',
        deltaPercent: calcularDeltaPorcentaje(snap[param], config[param])
      });
    }
  }
  
  return cambios;
}
```

**Duración:** 2 horas

### 3.2 Agregar validación al CLI

```typescript
// src/main.ts

async function runAnalyze(args: CliArgs): Promise<void> {
  // ... existing code ...
  
  // NUEVO: Validar reportes existentes antes de usar
  if (fs.existsSync('valuation_report.md')) {
    const validationResult = validarReporte('valuation_report.md', config);
    
    if (!validationResult.isValid) {
      console.warn('⚠️  WARNING: Existing report is STALE');
      validationResult.invalidatedBy.forEach(change => {
        console.warn(`   - ${change}`);
      });
      console.warn(`\n${validationResult.recommendation}\n`);
      
      // Ofrecer regenerar automáticamente
      if (args.autoRefresh) {
        console.log('📊 Regenerating report with current config...');
        // regenerate
      }
    }
  }
}
```

**Duración:** 2 horas

---

## TAREA 4: Config Schema + Documentation (3 horas)

### 4.1 Crear `src/config/CONFIG_REFERENCE.md`

**Contenido:**

```markdown
# Configuration Reference

## Overview
Este archivo documenta TODOS los parámetros configurables del sistema de valoración.

## Quick Start
```bash
cp src/config/valuation_config.yaml.example valuation_config.yaml
npm run valorate --config valuation_config.yaml --workspace .
```

## Parameters Guide

### COCOMO II
- `cocomoII.mode`: 'organic' | 'semidetached' | 'embedded'
- `cocomoII.drivers.*`: Multiplicadores (0.5-2.0 scale)
- `cocomoII.scaleFactors.*`: Factores de escala para exponente B

### Function Points
- `functionPoints.hoursPerFP`: Horas por FP (6-12 range)
- `functionPoints.manualFPCount`: [OPTIONAL] Override automático

### Technical Debt
- `technicalDebt.remediationRatesPerKLOC`: Días/KLOC (CAST benchmark)
- `technicalDebt.severityWeights`: Multiplicadores por severidad
- `technicalDebt.obsolescenceRate`: % RCN descuento

## Impact Matrix

| Parameter | Affects | Sensitivity |
|-----------|---------|------------|
| WACC | DCF valuation | HIGH (±5% WACC = ±15% value) |
| Factor IA | All cost estimates | HIGH (3-6x multiplier) |
| RELY | COCOMO multiplier | LOW (±10%) |
| opexInicial | DCF Year 1 | MEDIUM (affects margin) |

## Migration Guide

If you're upgrading from old version:
- Old YAML format will auto-upgrade to new schema
- Manual checks required: new AI acceleration factors
```

**Duración:** 1 hora

### 4.2 Generar matriz de "parameter sensitivity"

```typescript
// src/utils/sensitivityMatrixGenerator.ts

export function generarMatrizSensibilidad(
  config: ConfigDEValoración,
  data: ValuationData
): SensitivityMatrix {
  // Calcular valuación con parámetros ±10%, ±20%, ±30%
  // Retornar matriz de delta %
}
```

**Duración:** 2 horas

---

## TAREA 5: Workspace Snapshot (4 horas)

### 5.1 Crear `WorkspaceSnapshot` interface

```typescript
// src/types/workspaceSnapshot.ts

export interface FileInfo {
  path: string;
  sha256: string;
  sloc: number;
  language: string;
  lastModified: Date;
}

export interface WorkspaceSnapshot {
  timestamp: Date;
  snapshotId: string;
  files: FileInfo[];
  totalSLOC: number;
  fileCount: number;
  configHash: string;
  gitCommit?: string;
}
```

**Duración:** 1 hora

### 5.2 Crear `WorkspaceSnapshotGenerator`

```typescript
// src/utils/workspaceSnapshotGenerator.ts

export async function crearSnapshot(
  workspace: string,
  config: ConfigDEValoración
): Promise<WorkspaceSnapshot> {
  const files: FileInfo[] = [];
  
  // Escanear workspace
  for await (const file of scanWorkspace(workspace)) {
    const sha256 = await hashFile(file.path);
    files.push({
      path: file.path,
      sha256,
      sloc: file.sloc,
      language: file.language,
      lastModified: new Date()
    });
  }
  
  const totalSLOC = files.reduce((sum, f) => sum + f.sloc, 0);
  
  return {
    timestamp: new Date(),
    snapshotId: generateUUID(),
    files,
    totalSLOC,
    fileCount: files.length,
    configHash: hash(JSON.stringify(config)),
    gitCommit: getGitCommitHash()
  };
}

// Guardar snapshot
await saveSnapshot(snapshot, 'workspace_snapshot.json');

// Validar reproducibilidad
export function validarReproducibilidad(
  snapshotAnterior: WorkspaceSnapshot,
  snapshotActual: WorkspaceSnapshot
): boolean {
  if (snapshotAnterior.totalSLOC !== snapshotActual.totalSLOC) {
    return false;  // Código cambió
  }
  
  // Comparar SHA256 de cada archivo
  for (const file of snapshotAnterior.files) {
    const fileActual = snapshotActual.files.find(f => f.path === file.path);
    if (!fileActual || fileActual.sha256 !== file.sha256) {
      return false;  // Archivo cambió
    }
  }
  
  return true;  // Idéntico
}
```

**Duración:** 3 horas

---

## TAREA 6: Audit Trail de Cambios (4 horas)

### 6.1 Crear `ChangeLog` interface + JSONL logger

```typescript
// src/types/changeLog.ts

export interface ChangeEvent {
  timestamp: Date;
  eventId: string;  // UUID
  eventType: 'parameter_changed' | 'report_generated' | 'config_loaded';
  parameter?: string;
  oldValue?: unknown;
  newValue?: unknown;
  impactAnalysis?: {
    affectedMethodologies: string[];
    estimatedDeltaValue: number;
    estimatedDeltaPercent: number;
  };
  metadata?: {
    user?: string;
    source?: string;  // 'cli' | 'api' | 'ui'
    configVersion?: string;
  };
}

// src/utils/changeLogger.ts

export class ChangeLogger {
  private filePath: string;
  
  constructor(filePath = 'valuation_audit_trail.jsonl') {
    this.filePath = filePath;
  }
  
  log(event: ChangeEvent): void {
    const line = JSON.stringify(event) + '\n';
    fs.appendFileSync(this.filePath, line);
  }
  
  readAll(): ChangeEvent[] {
    const content = fs.readFileSync(this.filePath, 'utf-8');
    return content
      .split('\n')
      .filter(line => line.length > 0)
      .map(line => JSON.parse(line));
  }
  
  getChangesSince(date: Date): ChangeEvent[] {
    return this.readAll().filter(e => new Date(e.timestamp) > date);
  }
}

export const changeLog = new ChangeLogger();
```

**Duración:** 1.5 horas

### 6.2 Integrar logging en orchestrator

```typescript
// src/orchestrator.ts

export async function ejecutarValoración(
  opciones: OpcionesDeOrquestador
): Promise<ResultadosOrquestador> {
  const configAnterior = cargarConfigAnterior();
  const configActual = cargarConfiguración(opciones.configPath);
  
  // Log cambios de configuración
  for (const [key, value] of Object.entries(configActual)) {
    if (configAnterior[key] !== value) {
      changeLog.log({
        timestamp: new Date(),
        eventId: generateUUID(),
        eventType: 'parameter_changed',
        parameter: key,
        oldValue: configAnterior[key],
        newValue: value,
        impactAnalysis: {
          affectedMethodologies: ['RCN', 'DCF'],  // Simplificado
          estimatedDeltaValue: 0,  // Se calcula después
          estimatedDeltaPercent: 0
        }
      });
    }
  }
  
  // ... resto de la valoración
  
  // Log reporte generado
  changeLog.log({
    timestamp: new Date(),
    eventId: generateUUID(),
    eventType: 'report_generated',
    metadata: {
      source: 'cli'
    }
  });
}
```

**Duración:** 2.5 horas

---

## TAREA 7: Invariantes a Property-Based Tests (4 horas)

### 7.1 Agregar invariantes financieras

```typescript
// src/tests/financialInvariants.test.ts

import { property } from 'fast-check';

describe('Financial Invariants', () => {
  
  // INVARIANTE: RCN >= RCNLD siempre
  it('should always have RCN >= RCNLD', () => {
    property(arbValuationData(), (data) => {
      const rcn = calcularRCN(data);
      const rcnld = calcularRCNLD(rcn, data.deuda);
      
      expect(rcnld.medio).toBeLessThanOrEqual(rcn.medio);
      expect(rcnld.bajo).toBeLessThanOrEqual(rcn.bajo);
      expect(rcnld.alto).toBeLessThanOrEqual(rcn.alto);
    }).check();
  });
  
  // INVARIANTE: VPN > 0 en escenario optimista
  it('DCF NPV should be positive in optimistic scenario', () => {
    property(arbOptimisticDCFAssumptions(), (assumptions) => {
      const dcf = calcularDCF(assumptions);
      
      // En escenario optimista (bajo WACC + alto crecimiento)
      expect(dcf.vpn).toBeGreaterThan(0);
    }).check();
  });
  
  // INVARIANTE: Comparables no deben ser outliers extremos
  it('Comparables should be within reasonable range of RCN', () => {
    property(arbValuationData(), (data) => {
      const rcn = calcularRCN(data);
      const comparables = calcularComparables(data);
      
      // Comparables no debe ser >10x ni <0.1x RCN
      expect(comparables.medio).toBeGreaterThan(rcn.medio * 0.1);
      expect(comparables.medio).toBeLessThan(rcn.medio * 10);
    }).check();
  });
  
  // INVARIANTE: Berkus total no debe exceder máximo
  it('Berkus total should not exceed maximum ($2.5M)', () => {
    property(arbBerkusScores(), (scores) => {
      const total = calcularBerkus(scores);
      
      expect(total).toBeLessThanOrEqual(2500000);
    }).check();
  });
  
  // INVARIANTE: Scorecard dentro de rangos de mercado
  it('Scorecard should be within market range for stage/region', () => {
    property(arbScorecardFactors(), (factors) => {
      const scorecard = calcularScorecard(factors);
      
      // LatAm seed: $1M - $8M range
      expect(scorecard).toBeGreaterThan(1000000);
      expect(scorecard).toBeLessThan(8000000);
    }).check();
  });
  
  // INVARIANTE: Sensibilidad matrix debe ser monotónica
  it('Sensitivity matrix should be monotonic (higher WACC = lower value)', () => {
    property(arbSensitivityMatrix(), (matrix) => {
      // Si WACC sube, NPV debe bajar
      const valueAtLowWACC = matrix.gridDeVPN[0][0];
      const valueAtHighWACC = matrix.gridDeVPN[matrix.gridDeVPN.length - 1][0];
      
      expect(valueAtLowWACC).toBeGreaterThan(valueAtHighWACC);
    }).check();
  });
});
```

**Duración:** 2 horas

### 7.2 Crear arbitrarios (generators) para fast-check

```typescript
// src/tests/arbitraries.ts

export function arbValuationData() {
  return fc.object({
    sloc: fc.integer({ min: 5000, max: 50000 }),
    cocomoMode: fc.constantFrom('organic', 'semidetached'),
    aiAcceleration: fc.float({ min: 0.3, max: 1.0 }),
    technicalDebtPercent: fc.integer({ min: 5, max: 40 })
  });
}

export function arbOptimisticDCFAssumptions() {
  return fc.object({
    wacc: fc.float({ min: 0.20, max: 0.35 }),  // Bajo WACC
    revenueGrowth: fc.float({ min: 1.5, max: 3.0 }),  // Alto crecimiento
    arpu: fc.integer({ min: 5000, max: 50000 }),
    churnRate: fc.float({ min: 0.01, max: 0.05 })  // Bajo churn
  });
}

// ... más arbitrarios
```

**Duración:** 2 horas

---

## TAREA 8: Sensibilidad Heatmap en Reportes (5 horas)

### 8.1 Generar heatmap ASCII para Markdown

```typescript
// src/utils/sensitivityVisualization.ts

export function generarHeatmapASCII(
  matrix: MatrizDESensibilidad
): string {
  // Generar visualización ASCII
  // Usar caracteres Unicode para gradiente
  
  let output = '\n\n## Sensitivity Analysis Heatmap\n\n';
  output += 'WACC (rows) vs Revenue Growth (columns)\n';
  output += '```\n';
  
  // Header
  output += '       ';
  for (const growth of matrix.rangoDECrecimiento) {
    output += ` ${(growth * 100).toFixed(0)}% `.padEnd(6);
  }
  output += '\n';
  
  // Rows
  for (let i = 0; i < matrix.rangoDeWACC.length; i++) {
    output += `${(matrix.rangoDeWACC[i] * 100).toFixed(0)}%  `;
    for (let j = 0; j < matrix.gridDeVPN[i].length; j++) {
      const value = matrix.gridDeVPN[i][j];
      const normalized = normalizeToHeatmap(value, matrix.gridDeVPN);
      output += heatmapCharacter(normalized).padEnd(6);
    }
    output += '\n';
  }
  
  output += '```\n';
  return output;
}

function heatmapCharacter(normalized: number): string {
  // 0.0 = dark (❌), 1.0 = light (✅)
  const chars = ['█', '▓', '▒', '░', ' '];
  const index = Math.floor(normalized * (chars.length - 1));
  return chars[index];
}
```

**Duración:** 2 horas

### 8.2 Integrar heatmap en reportExporter

```typescript
// src/utils/reportExporter.ts

function generarMarkdown(data: ValuationData, opts: ExportOptions = {}): string {
  // ... existing sections ...
  
  // NUEVO: Agregar heatmap
  if (opts.includeSensitivityAnalysis) {
    markdown += '\n\n## Sensitivity Analysis\n\n';
    markdown += generarHeatmapASCII(data.sensibilidad);
    markdown += '\n\n### Interpretation\n\n';
    markdown += `- **High WACC impact**: Value is sensitive to discount rate changes\n`;
    markdown += `- **Revenue growth dominates**: Consider de-risking revenue assumptions\n`;
    // ... más interpretación
  }
  
  return markdown;
}
```

**Duración:** 3 horas

---

## CRITERIO DE ÉXITO SEMANA 1

### ✅ Todos los siguientes DEBEN estar en verde:

```
TASK 1: Hardcodes → Config ✅
├─ valuation_config.yaml.example creado
├─ schema.ts tiene 50+ parámetros
├─ COCOMOCalculator lee desde config
├─ orchestrator.ts propaga config
└─ npm run test → todos pasan

TASK 2: Metadata en Reportes ✅
├─ ReportMetadata interface implementada
├─ Metadata visible en reporte Markdown
├─ reportId + timestamp en cada reporte
├─ Config hash guardado
└─ npm run valorate → reporte tiene metadata

TASK 3: Invalidation Check ✅
├─ ReportValidator funciona
├─ reporteEstaActualizado() implementado
├─ CLI valida reports al iniciar
└─ npm run analyze → avisa si reporte stale

TASK 4: Config Documentation ✅
├─ CONFIG_REFERENCE.md completo
├─ Parameter sensitivity matrix
└─ Migration guide incluido

TASK 5: Workspace Snapshot ✅
├─ WorkspaceSnapshot interface
├─ crearSnapshot() funciona
├─ validarReproducibilidad() implementado
└─ Snapshot guardado en JSON

TASK 6: Audit Trail ✅
├─ ChangeLogger implementado
├─ valuation_audit_trail.jsonl creado
├─ Cambios logeados con impact analysis
└─ npm run audit-trail → muestra cambios

TASK 7: Financial Invariants ✅
├─ 6+ property-based tests agregados
├─ RCN >= RCNLD siempre validado
├─ npm run test → pasan nuevos tests
└─ Coverage sube a 85%+

TASK 8: Sensitivity Heatmap ✅
├─ Heatmap ASCII generado
├─ Incluido en Markdown report
├─ Interpretación de sensibilidad
└─ npm run valorate → genera heatmap
```

---

## TIMELINE Y HORAS

```
Lunes:     TASK 1 (Hardcodes) = 8h
Martes:    TASK 2 (Metadata) + TASK 3 (Invalidation) = 6h + 4h = 10h
Miércoles: TASK 4 (Docs) + TASK 5 (Snapshot) = 3h + 4h = 7h
Jueves:    TASK 6 (Audit Trail) + TASK 7 (Tests) = 4h + 4h = 8h
Viernes:   TASK 8 (Heatmap) + Integración + Testing = 5h + 2h = 7h

TOTAL: 45 horas → 1 senior dev, 5 dias completos
```

---

## DEFINICIÓN DE "DONE"

Marque todas estas casillas antes de considerar Semana 1 completa:

- [ ] `npm run test` → 450+ tests, todos PASSED
- [ ] `npm run type-check` → 0 errors, 0 warnings
- [ ] `npm run lint` → 0 violations
- [ ] `npm run valorate --config config.yaml` → genera reporte con metadata
- [ ] `valuation_audit_trail.jsonl` existe y tiene ≥5 eventos
- [ ] `valuation_config.yaml.example` tiene documentación completa
- [ ] 1 report marcado como "stale" después de cambiar YAML
- [ ] Heatmap visible en reporte Markdown
- [ ] Workspace snapshot reproducible (segundo escaneo = mismo SLOC)
- [ ] Nuevo dev puede hacer `npm install && npm run valorate` sin cambios

---

**Si TODO está ✅ al viernes 6 de septiembre → PROCEEDER A SEMANA 2**

**Si hay bloqueos → ESCALAR A EQUIPO ARQUITECTURA**

