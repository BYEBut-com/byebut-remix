# System and method for unit-total-annual with prior-art differentiation and cryptographic claim synthesis

## Abstract

A computer-implemented system and method directed to unit-total-annual implemented across 711 source units in 3 file(s) under `src/data`, evaluated for non-obviousness against a prior-art corpus (novelty delta 1.00) and classified under CPC/IPC (G06F 11/14, G06F 11/30, G06F 11/34, G06F 11/36, G06F 16/245, G06F 16/953, G06F 17/11, G06F 30/20, G06F 8/30, G06F 8/70, G06F 8/71, G06F 9/50, G06F 9/54, G06N 20/00, G06Q 20/00, G06T 15/00, G06T 9/00, H03M 7/30, H04L 67/00, H04L 67/02, H04L 9/32), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Background

The present disclosure relates generally to automated intellectual-property generation from source code, and more particularly to local-first systems that extract technical invariants, evaluate their non-obviousness against prior art, and synthesize patent claims with cryptographic priority anchoring.

## Summary

The disclosed subject matter comprises the technical units clustered under `src/data`: 711 public-layer invariants whose aggregate novelty score is 0.59, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Detailed Description

## Detailed Description — Invention Cluster

### `ArchitectureId` (TypeAlias, novelty 0.64)

`type ArchitectureId =`

File: `src/data/abisalisModels.ts`

### `MaterialId` (TypeAlias, novelty 0.64)

`type MaterialId = 'UHPC' | 'HY100' | 'TI6AL4V' | 'AL2O3';`

File: `src/data/abisalisModels.ts`

### `ZeroCableMode` (TypeAlias, novelty 0.64)

`type ZeroCableMode = 'H2_PRESURIZADO' | 'DATACENTER_IA' | 'HIBRIDO_50_50';`

File: `src/data/abisalisModels.ts`

### `MaterialSpec` (Interface, novelty 0.64)

`interface MaterialSpec {`

File: `src/data/abisalisModels.ts`

### `MATERIALS` (Function, novelty 0.64)

`MATERIALS: Record<MaterialId, MaterialSpec> = {`

File: `src/data/abisalisModels.ts`

### `ArchitectureMeta` (Interface, novelty 0.64)

`interface ArchitectureMeta {`

File: `src/data/abisalisModels.ts`

### `ARCHITECTURES` (Function, novelty 0.64)

`ARCHITECTURES: ArchitectureMeta[] = [`

File: `src/data/abisalisModels.ts`

### `SitePreset` (Interface, novelty 0.64)

`interface SitePreset {`

File: `src/data/abisalisModels.ts`

### `SITE_PRESETS` (Function, novelty 0.64)

`SITE_PRESETS: SitePreset[] = [`

File: `src/data/abisalisModels.ts`

### `CollectorTopology` (TypeAlias, novelty 0.64)

`type CollectorTopology = 'SHARED_TRUNK' | 'RADIAL';`

File: `src/data/abisalisModels.ts`

### `PhysicalInvariant` (Interface, novelty 0.64)

`interface PhysicalInvariant {`

File: `src/data/abisalisModels.ts`

### `SensitivityParams` (Interface, novelty 0.64)

`interface SensitivityParams {`

File: `src/data/abisalisModels.ts`

### `DEFAULT_SENSITIVITY` (Function, novelty 0.64)

`DEFAULT_SENSITIVITY: SensitivityParams = {`

File: `src/data/abisalisModels.ts`

### `SimulationParams` (Interface, novelty 0.64)

`interface SimulationParams {`

File: `src/data/abisalisModels.ts`

### `StructuralResult` (Interface, novelty 0.64)

`interface StructuralResult {`

File: `src/data/abisalisModels.ts`



## Claims

1. A computer-implemented method for unit-total-annual (a) performing {
    architectureId,
    materialId,
    depthM,
    safetyFactor,
    swarmSize,
    collectorTopology,
    sphereDiameterM,
    flowM3s,
    hotSourceC,
    thermalInputMW,
    salinityDeltaMolL,
    membraneAreaM2,
    currentSpeedMs,
    rotorDiameterM,
    zeroCableMode,
    cableDistanceKm,
    cableLossPct,
    cableCostPerMeterUSD,
    shipDailyRateUSD,
    deploymentDaysPerUnit,
    operatingLifeYears,
    energyPriceUSDkWh,
    chargeArbitragePriceUSDkWh,
    h2PriceUSDkg,
  }; (b) performing annualDischargeMWhPerUnit; (c) performing totalAnnualCostUSD; (d) performing capexUSDPerUnitMetric; and (e) performing capexPerUnit

2. A system for unit-total-annual comprising (a) a interface `MaterialSpec`; (b) a interface `ArchitectureMeta`; (c) a interface `SitePreset`; (d) a interface `PhysicalInvariant`; (e) a interface `SensitivityParams`; (f) a interface `SimulationParams`

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for unit-total-annual

4. The method of claim 1, wherein the method further comprises a typealias `ArchitectureId` implemented in typescript source (`src/data/abisalisModels.ts`), operative features including architecture, id

5. The method of claim 1, wherein the method further comprises a typealias `MaterialId` implemented in typescript source (`src/data/abisalisModels.ts`), operative features including material, id

6. The method of claim 1, wherein the method further comprises a typealias `ZeroCableMode` implemented in typescript source (`src/data/abisalisModels.ts`), operative features including zero, cable, mode

7. The method of claim 1, wherein the method further comprises a interface `MaterialSpec` implemented in typescript source (`src/data/abisalisModels.ts`), operative features including material, spec

8. The method of claim 1, wherein the method further comprises a function `MATERIALS` implemented in typescript source (`src/data/abisalisModels.ts`), operative features including materials

9. The method of claim 1, wherein the method further comprises a interface `ArchitectureMeta` implemented in typescript source (`src/data/abisalisModels.ts`), operative features including architecture, meta

## Enablement Analysis

Sufficient for PHOSITA implementation: **YES**

- ⚠️ Independent claim body is thin — add more limitations.
- ⚠️ Detailed description does not reference concrete code units.
- ⚠️ No pseudocode/algorithm section — enablement risk under § 112(a).
- ✅ 3 independent claim(s) define the monopoly perimeter.
- ✅ Claim categories cover method, system and computer-readable medium.
- ✅ Independent claim recites a detailed limitation set.
- ✅ Independent claim recites a detailed limitation set.
- ✅ 6 dependent claims provide fallback positions.
- ✅ Abstract within 150-word limit (87 words).
- ✅ 1950 public-layer units support the claimed subject matter.
