# System and method for unit-sector-total with prior-art differentiation and cryptographic claim synthesis

## Abstract

A computer-implemented system and method directed to unit-sector-total implemented across 1950 source units in 44 file(s) under `lib/billing`, evaluated for non-obviousness against a prior-art corpus (novelty delta 1.00) and classified under CPC/IPC (G06F 11/14, G06F 11/30, G06F 11/34, G06F 11/36, G06F 16/245, G06F 16/953, G06F 17/11, G06F 30/20, G06F 8/30, G06F 8/70, G06F 8/71, G06F 9/50, G06F 9/54, G06N 20/00, G06Q 20/00, G06T 15/00, G06T 9/00, H03M 7/30, H04L 67/00, H04L 67/02, H04L 9/32), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Background

The present disclosure relates generally to automated intellectual-property generation from source code, and more particularly to local-first systems that extract technical invariants, evaluate their non-obviousness against prior art, and synthesize patent claims with cryptographic priority anchoring.

## Summary

The disclosed subject matter comprises the technical units clustered under `lib/billing`: 1950 public-layer invariants whose aggregate novelty score is 0.45, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Detailed Description

## Detailed Description — Invention Cluster

### `SESSION_COOKIE_NAME` (Function, novelty 0.71)

`SESSION_COOKIE_NAME = 'abisalis_session'`

File: `server/auth.ts`

### `AuthenticatedUser` (Interface, novelty 0.71)

`interface AuthenticatedUser {`

File: `server/auth.ts`

### `AuthedRequest` (Interface, novelty 0.71)

`interface AuthedRequest extends Request {`

File: `server/auth.ts`

### `existing` (Function, novelty 0.71)

`existing = db`

File: `server/auth.ts`

### `parts` (Function, novelty 0.71)

`parts = storedHash.split(':')`

File: `server/auth.ts`

### `expectedBuf` (Function, novelty 0.71)

`expectedBuf = Buffer.from(expectedHex, 'hex')`

File: `server/auth.ts`

### `parseCookies` (Function, novelty 0.71)

`function parseCookies(cookieHeader: string | undefined): Record<string, string> {`

File: `server/auth.ts`

### `result` (Function, novelty 0.71)

`result: Record<string, string> = {}`

File: `server/auth.ts`

### `eqIdx` (Function, novelty 0.71)

`eqIdx = part.indexOf('=')`

File: `server/auth.ts`

### `key` (Function, novelty 0.71)

`key = part.slice(0, eqIdx).trim()`

File: `server/auth.ts`

### `val` (Function, novelty 0.71)

`val = part.slice(eqIdx + 1).trim()`

File: `server/auth.ts`

### `authHeader` (Function, novelty 0.71)

`authHeader = req.header('authorization')`

File: `server/auth.ts`

### `bearer` (Function, novelty 0.71)

`bearer = authHeader.slice(7).trim()`

File: `server/auth.ts`

### `cookies` (Function, novelty 0.71)

`cookies = parseCookies(req.header('cookie'))`

File: `server/auth.ts`

### `issueSession` (Function, novelty 0.71)

`issueSession = (res: Response, user: AuthenticatedUser): string => {`

File: `server/auth.ts`



## Claims

1. A computer-implemented method for unit-sector-total (a) performing {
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
  }; (b) performing totalAnnualEnergyMWh; (c) performing cycleEnergyMWhPerUnit; (d) performing annualDischargeMWhPerUnit; (e) performing annualEnergyCostForArbitrageUSD; (f) performing totalAnnualCostUSD; and (g) performing capexUSDPerUnitMetric

2. A system for unit-sector-total comprising (a) a interface `AuthenticatedUser`; (b) a interface `AuthedRequest`; (c) a interface `MaterialSpec`; (d) a interface `ArchitectureMeta`; (e) a interface `SitePreset`; (f) a interface `PhysicalInvariant`

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for unit-sector-total

4. The method of claim 1, wherein the method further comprises a function `SESSION_COOKIE_NAME` implemented in typescript source (`server/auth.ts`), operative features including session, cookie, name

5. The method of claim 1, wherein the method further comprises a interface `AuthenticatedUser` implemented in typescript source (`server/auth.ts`), operative features including authenticated, user

6. The method of claim 1, wherein the method further comprises a interface `AuthedRequest` implemented in typescript source (`server/auth.ts`), operative features including authed, request

7. The method of claim 1, wherein the method further comprises a function `existing` implemented in typescript source (`server/auth.ts`), operative features including existing

8. The method of claim 1, wherein the method further comprises a function `parts` implemented in typescript source (`server/auth.ts`), operative features including parts

9. The method of claim 1, wherein the method further comprises a function `expectedBuf` implemented in typescript source (`server/auth.ts`), operative features including expected, buf

10. The system of claim 2, wherein the system further comprises a class `ApiClientError` (`src/utils/publicApi.ts`)

11. The system of claim 2, wherein the system further comprises a class `ApiError` (`server/errors.ts`)

## Enablement Analysis

Sufficient for PHOSITA implementation: **YES**

- ⚠️ Independent claim body is thin — add more limitations.
- ⚠️ Detailed description does not reference concrete code units.
- ⚠️ No pseudocode/algorithm section — enablement risk under § 112(a).
- ✅ 3 independent claim(s) define the monopoly perimeter.
- ✅ Claim categories cover method, system and computer-readable medium.
- ✅ Independent claim recites a detailed limitation set.
- ✅ Independent claim recites a detailed limitation set.
- ✅ 8 dependent claims provide fallback positions.
- ✅ Abstract within 150-word limit (87 words).
- ✅ 1950 public-layer units support the claimed subject matter.
