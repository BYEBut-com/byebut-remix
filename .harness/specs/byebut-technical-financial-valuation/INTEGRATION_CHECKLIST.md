# 📋 INTEGRATION CHECKLIST: New Configuration System

**Created**: 2026-09-02  
**Status**: READY FOR INTEGRATION  
**Estimated Time**: 4-6 hours

---

## OVERVIEW

This checklist covers the integration of the new configuration system into the existing codebase. All new modules have been created and are ready to be integrated.

**New Modules Created**:

- ✅ `src/config/schema.ts` (extended with 9 new schemas)
- ✅ `config/valuation_config.yaml.example` (complete template)
- ✅ `src/utils/reportMetadata.ts` (metadata + versioning)
- ✅ `src/utils/auditTrail.ts` (configuration change tracking)
- ✅ `scripts/migrate-to-new-config.ts` (migration helper)
- ✅ `scripts/validate-report.ts` (report validation)
- ✅ `scripts/audit-trail-report.ts` (audit trail reporting)

---

## PHASE 1: ORCHESTRATOR INTEGRATION (2-3 hours)

### [ ] 1.1 Update COCOMO Calculator

**File**: `src/components/COCOMOCalculator.ts`

**Changes Required**:

```typescript
// REMOVE hardcoded values:
// const B = 1.08;  // ← DELETE
// const RELY = 1.10;  // ← DELETE
// ... (all 17 drivers)

// ADD: Accept config as parameter
import { ConfigDEValoración } from '../config/schema';

export function calcularEsfuerzoCOCOMO(
  sloc: number,
  config: ConfigDEValoración // ← NEW parameter
): number {
  // Calculate B from scale factors
  const B =
    0.91 +
    0.01 *
      (config.cocomoScaleFactors!.PREC +
        config.cocomoScaleFactors!.FLEX +
        config.cocomoScaleFactors!.RESL +
        config.cocomoScaleFactors!.TEAM +
        config.cocomoScaleFactors!.PMAT);

  // Calculate EAF from cost drivers
  const drivers = config.cocomoDrivers!;
  const EAF =
    drivers.RELY *
    drivers.DATA *
    drivers.CPLX *
    drivers.RUSE *
    drivers.DOCU *
    drivers.TIME *
    drivers.STOR *
    drivers.PVOL *
    drivers.ACAP *
    drivers.PCAP *
    drivers.PCON *
    drivers.APEX *
    drivers.PLEX *
    drivers.LTEX *
    drivers.TOOL *
    drivers.SITE *
    drivers.SCED;

  // Apply formula
  const { a } = config.parámetrosDECOCOMO!;
  const PM = a * Math.pow(sloc / 1000, B) * EAF;

  return PM;
}
```

**Verification**:

```bash
npm test -- COCOMOCalculator.test.ts
```

---

### [ ] 1.2 Update Technical Debt Quantifier

**File**: `src/components/CuantificadorDeDeudaTécnica.ts`

**Changes Required**:

```typescript
// REMOVE hardcoded:
// const tasaPorKLOC = 1.85;  // ← DELETE

// USE config:
export function cuantificarDeudaTécnica(
  issues: Issue[],
  sloc: number,
  config: ConfigDEValoración // ← NEW parameter
): DeudaTécnicaCuantificada {
  const rates = config.technicalDebtRates!;
  const tasaPorKLOC = rates.horasPorKLOC.medio;

  // Apply severity weights
  const horasPorSeveridad = issues.reduce((acc, issue) => {
    const weight = rates.severityWeights[issue.severity] || 1.0;
    return acc + weight * tasaPorKLOC;
  }, 0);

  // ... rest of calculation
}
```

---

### [ ] 1.3 Update DCF Calculator

**File**: `src/components/DCFCalculator.ts`

**Changes Required**:

```typescript
// REMOVE hardcoded:
// const opexInicial = 300000;  // ← DELETE
// const capexRatio = 0.05;  // ← DELETE

// USE config:
export function calcularDCF(
  arr: number,
  config: ConfigDEValoración // ← NEW parameter
): DCFResult {
  const {
    opexInicial,
    capexRatio,
    crecimientoDEOpex,
    crecimientoDERevenue,
    arrInicial,
    arrObjetivo12Meses,
  } = config.dcfAssumptions!;
  const wacc = config.rangoDeWACC!.latAm.medio;

  // ... use these values in calculations
}
```

---

### [ ] 1.4 Update Orchestrator

**File**: `src/orchestrator.ts`

**Changes Required**:

```typescript
import { generarMetadata, guardarMetadata } from './utils/reportMetadata';
import { registrarCambios } from './utils/auditTrail';

export async function ejecutarValoracion(
  workspace: string,
  config: ConfigDEValoración
): Promise<ValoracionResult> {
  // ... existing code

  // Generate metadata
  const metadata = generarMetadata(
    config,
    workspace,
    resultadoAnalisis.totalSLOC,
    resultadoAnalisis.filesAnalyzed
  );

  // Return with metadata
  return {
    ...valoracion,
    metadata,
  };
}
```

---

## PHASE 2: REPORT EXPORTER INTEGRATION (1-2 hours)

### [ ] 2.1 Update Markdown Exporter

**File**: `src/utils/reportExporter.ts`

**Changes Required**:

```typescript
import {
  generarMarkdownHeader,
  generarMarkdownFooter,
  guardarMetadata,
  ReportMetadata,
} from './reportMetadata';

export function exportarReporteMarkdown(
  valoracion: Valoración,
  metadata: ReportMetadata, // ← NEW parameter
  outputPath: string
): void {
  let reporte = '';

  // Add metadata header
  reporte += generarMarkdownHeader(metadata);

  // ... existing report content

  // Add metadata footer
  reporte += generarMarkdownFooter(metadata);

  // Save report
  fs.writeFileSync(outputPath, reporte, 'utf-8');

  // Save metadata
  guardarMetadata(metadata, outputPath);

  console.log(`✅ Report saved: ${outputPath}`);
  console.log(`📋 Metadata saved: ${outputPath.replace(/\.md$/, '.metadata.json')}`);
}
```

---

### [ ] 2.2 Update Excel Exporter

**File**: `src/utils/reportExporter.ts`

**Changes Required**:

```typescript
export function exportarReporteExcel(
  valoracion: Valoración,
  metadata: ReportMetadata, // ← NEW parameter
  outputPath: string
): void {
  // ... existing Excel generation

  // Add metadata sheet
  const metadataSheet = workbook.addWorksheet('Metadata');
  metadataSheet.addRow(['Report ID', metadata.reportId]);
  metadataSheet.addRow(['Generated At', metadata.generatedAt.toISOString()]);
  metadataSheet.addRow(['Config Hash', metadata.configHash]);
  metadataSheet.addRow(['Tool Version', metadata.toolVersion]);
  metadataSheet.addRow(['Git Commit', metadata.codeSnapshot.commitHash || 'N/A']);
  metadataSheet.addRow(['Git Branch', metadata.codeSnapshot.branch || 'N/A']);
  metadataSheet.addRow(['Total SLOC', metadata.codeSnapshot.totalSLOC]);
  metadataSheet.addRow(['Files Analyzed', metadata.codeSnapshot.filesAnalyzed]);

  // Save
  await workbook.xlsx.writeFile(outputPath);
  guardarMetadata(metadata, outputPath);
}
```

---

## PHASE 3: CLI INTEGRATION (1 hour)

### [ ] 3.1 Update Main CLI

**File**: `src/main.ts`

**Changes Required**:

```typescript
import { registrarCambios } from './utils/auditTrail';

async function runAnalyze(args: CliArgs): Promise<void> {
  const configPath = args.config || 'config/valuation_config.yaml';

  // Load current config
  const config = cargarConfiguración(configPath);

  // Track config changes (if previous config exists)
  if (fs.existsSync('config/.last_config_hash')) {
    const lastHash = fs.readFileSync('config/.last_config_hash', 'utf-8');
    const currentHash = calcularHashDeConfig(config);

    if (lastHash !== currentHash) {
      console.log('⚠️  Configuration has changed since last run');
      // Audit trail will be automatically tracked when config is saved
    }
  }

  // ... rest of analysis

  // Save current config hash
  const currentHash = calcularHashDeConfig(config);
  fs.writeFileSync('config/.last_config_hash', currentHash, 'utf-8');
}
```

---

### [ ] 3.2 Add New CLI Commands

**File**: `package.json`

**Add Scripts**:

```json
{
  "scripts": {
    "valorate": "ts-node src/main.ts analyze",
    "migrate-config": "ts-node scripts/migrate-to-new-config.ts",
    "validate-report": "ts-node scripts/validate-report.ts",
    "audit-report": "ts-node scripts/audit-trail-report.ts"
  }
}
```

---

## PHASE 4: TESTING (1-2 hours)

### [ ] 4.1 Unit Tests

Create/update tests for:

- [ ] `src/config/schema.test.ts` — Test all new schemas
- [ ] `src/utils/reportMetadata.test.ts` — Test metadata generation
- [ ] `src/utils/auditTrail.test.ts` — Test audit trail recording
- [ ] `src/components/COCOMOCalculator.test.ts` — Test with config parameter

**Example Test**:

```typescript
import { generarMetadata, validarReporte } from '../src/utils/reportMetadata';
import { obtenerConfigPredeterminada } from '../src/config/schema';

describe('reportMetadata', () => {
  it('should generate metadata with git info', () => {
    const config = obtenerConfigPredeterminada();
    const metadata = generarMetadata(config, process.cwd(), 23000, 150);

    expect(metadata.reportId).toBeDefined();
    expect(metadata.generatedAt).toBeInstanceOf(Date);
    expect(metadata.configHash).toHaveLength(64); // SHA-256
    expect(metadata.codeSnapshot.totalSLOC).toBe(23000);
  });

  it('should detect stale reports', () => {
    const oldConfig = obtenerConfigPredeterminada();
    const oldMetadata = generarMetadata(oldConfig, process.cwd(), 23000, 150);

    // Change config
    const newConfig = { ...oldConfig };
    newConfig.rangoDeWACC!.latAm.medio = 0.5; // Changed from 0.45

    const validation = validarReporte(oldMetadata, newConfig);

    expect(validation.isValid).toBe(false);
    expect(validation.changes).toContain('WACC rates changed');
  });
});
```

---

### [ ] 4.2 Integration Tests

Test end-to-end flow:

```bash
# 1. Migrate config
npm run migrate-config

# 2. Run valuation with new config
npm run valorate -- --workspace . --config config/valuation_config.yaml

# 3. Validate generated report
npm run validate-report -- reports/valuation_report.md

# 4. Generate audit trail report
npm run audit-report
```

Expected output:

- ✅ Report includes metadata header
- ✅ `.metadata.json` file created
- ✅ Audit trail logged in `logs/config_audit_trail.jsonl`
- ✅ Report validation shows "VALID"

---

## PHASE 5: DOCUMENTATION (30 minutes)

### [ ] 5.1 Update README

**File**: `README.md`

Add section:

````markdown
## Configuration

All valuation parameters are now configurable via YAML:

1. Copy the example config:
   ```bash
   npm run migrate-config
   ```
````

2. Edit `config/valuation_config.yaml` to adjust parameters

3. Run valuation:
   ```bash
   npm run valorate -- --config config/valuation_config.yaml
   ```

### Configuration Sections

- **COCOMO II Parameters**: Scale factors, cost drivers
- **WACC Rates**: By region (LatAm, US, EU)
- **Technical Debt Rates**: Hours per KLOC, severity weights
- **DCF Assumptions**: OpEx, CapEx, revenue growth
- **AI Acceleration Factors**: By module type
- **Market Data**: Comparables, multiples

See `config/valuation_config.yaml.example` for full documentation.

## Report Validation

Check if a report is still current:

```bash
npm run validate-report -- reports/valuation_report.md
```

## Audit Trail

View configuration change history:

```bash
npm run audit-report
npm run audit-report -- --since 2026-09-01
npm run audit-report -- --methodology DCF
```

````

---

### [ ] 5.2 Create Configuration Guide

**File**: `docs/CONFIGURATION_GUIDE.md`

Cover:
- How to modify YAML values
- Impact of each parameter on valuation
- Scenario examples (optimistic, base, pessimistic)
- Sensitivity analysis setup
- Best practices

---

## PHASE 6: VERIFICATION (30 minutes)

### [ ] 6.1 Pre-Integration Checklist

- [ ] All hardcoded values removed from code
- [ ] All new modules compile without errors
- [ ] Config YAML validates successfully
- [ ] Metadata module tested with mock data
- [ ] Audit trail module tested with mock config changes

### [ ] 6.2 Post-Integration Checklist

- [ ] Full valuation run completes successfully
- [ ] Report includes metadata header and footer
- [ ] `.metadata.json` file created alongside report
- [ ] Audit trail JSONL file created in `logs/`
- [ ] Report validation detects changes correctly
- [ ] All existing tests still pass
- [ ] New tests added and passing

---

## ROLLBACK PLAN

If integration causes issues:

1. **Immediate Rollback**:
   ```bash
   git revert <integration-commit>
````

2. **Config Fallback**:
   - System still works without YAML (uses defaults)
   - Set `config` parameter to `undefined` in tests

3. **Metadata Optional**:
   - Metadata is additive, not required
   - Old reports without metadata still work

---

## KNOWN ISSUES / EDGE CASES

1. **Git Not Available**: Metadata gracefully handles missing git (returns undefined for git fields)
2. **Config File Missing**: Loader falls back to defaults with warning
3. **Invalid YAML**: Zod validation provides clear error messages
4. **Audit Trail Size**: JSONL grows indefinitely (consider rotation strategy for production)

---

## SUCCESS CRITERIA

Integration is complete when:

- ✅ No hardcoded values remain in codebase
- ✅ `npm run valorate` generates report with metadata
- ✅ `npm run validate-report` correctly detects stale reports
- ✅ `npm run audit-report` shows configuration changes
- ✅ All tests pass (unit + integration)
- ✅ Documentation updated

---

**Next Step**: Start with Phase 1.1 (COCOMO Calculator)

**Estimated Total Time**: 4-6 hours

**Point of Contact**: Refer to `RESOLUTION_SUMMARY_2026-09-02.md` for context
