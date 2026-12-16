# System and method for moon-j2000-path with prior-art differentiation and cryptographic claim synthesis

## Abstract

A computer-implemented system and method directed to moon-j2000-path implemented across 489 source units in 17 file(s) under `lib/astro`, evaluated for non-obviousness against a prior-art corpus (novelty delta 0.99) and classified under CPC/IPC (A63F 13/00, G06F 11/30, G06F 11/34, G06F 11/36, G06F 12/08, G06F 16/21, G06F 16/22, G06F 16/245, G06F 16/30, G06F 16/953, G06F 21/55, G06F 30/20, G06F 8/30, G06F 8/70, G06F 8/71, G06F 9/50, G06F 9/54, G06K 9/62, G06N 20/00, G06Q 20/00, G06Q 20/40, G06Q 50/18, G06T 15/00, G06T 9/00, H04L 9/32), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Background

The present disclosure relates generally to automated intellectual-property generation from source code, and more particularly to local-first systems that extract technical invariants, evaluate their non-obviousness against prior art, and synthesize patent claims with cryptographic priority anchoring.

## Summary

The disclosed subject matter comprises the technical units clustered under `lib/astro`: 489 public-layer invariants whose aggregate novelty score is 0.43, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Detailed Description

## Detailed Description — Invention Cluster

### `AuroraStatus` (TypeAlias, novelty 0.63)

`type AuroraStatus = {`

File: `src/lib/astro/live.server.ts`

### `getIssPassFeed` (Function, novelty 0.63)

`async function getIssPassFeed(lat: number, lon: number, n = 5): Promise<IssPassFeed> {`

File: `src/lib/astro/live.server.ts`

### `key` (Function, novelty 0.63)

`key = `iss:passes:v2:${lat.toFixed(2)}:${lon.toFixed(2)}``

File: `src/lib/astro/live.server.ts`

### `getIssPasses` (Function, novelty 0.63)

`async function getIssPasses(lat: number, lon: number, n = 5): Promise<IssPass[]> {`

File: `src/lib/astro/live.server.ts`

### `getKpIndex` (Function, novelty 0.63)

`async function getKpIndex(): Promise<KpIndex> {`

File: `src/lib/astro/live.server.ts`

### `raw` (Function, novelty 0.63)

`raw = await fetchJson<unknown>(SWPC_KP)`

File: `src/lib/astro/live.server.ts`

### `parsed` (Function, novelty 0.63)

`parsed = parseKpPayload(raw)`

File: `src/lib/astro/live.server.ts`

### `retrievedAt` (Function, novelty 0.63)

`retrievedAt = new Date().toISOString()`

File: `src/lib/astro/live.server.ts`

### `recent` (Function, novelty 0.63)

`recent = parsed.slice(-8)`

File: `src/lib/astro/live.server.ts`

### `SolarWind` (TypeAlias, novelty 0.63)

`type SolarWind = {`

File: `src/lib/astro/live.server.ts`

### `getSolarWind` (Function, novelty 0.63)

`async function getSolarWind(): Promise<SolarWind | null> {`

File: `src/lib/astro/live.server.ts`

### `[speedRows, fieldRows]` (Function, novelty 0.63)

`[speedRows, fieldRows] = await Promise.all([`

File: `src/lib/astro/live.server.ts`

### `speed` (Function, novelty 0.63)

`speed = speedRows?.at(-1)`

File: `src/lib/astro/live.server.ts`

### `field` (Function, novelty 0.63)

`field = fieldRows?.at(-1)`

File: `src/lib/astro/live.server.ts`

### `getIssPosition` (Function, novelty 0.63)

`async function getIssPosition(): Promise<IssPosition> {`

File: `src/lib/astro/live.server.ts`



## Claims

1. A computer-implemented method for moon-j2000-path (a) performing calculateSolarEclipsePath; (b) performing moonDist; (c) performing calculateLunarEclipsePath; (d) performing generateEclipseMapData; (e) performing getSolarWind; (f) performing bestDist; and (g) performing scanCelestialEvents

2. A system for moon-j2000-path comprising (a) a interface `AncestralCultureObservation`

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for moon-j2000-path

4. The method of claim 1, wherein the method further comprises a typealias `AuroraStatus` implemented in typescript source (`src/lib/astro/live.server.ts`), operative features including aurora, status

5. The method of claim 1, wherein the method further comprises a function `getIssPassFeed` implemented in typescript source (`src/lib/astro/live.server.ts`), operative features including get, iss, pass

6. The method of claim 1, wherein the method further comprises a function `getIssPasses` implemented in typescript source (`src/lib/astro/live.server.ts`), operative features including get, iss, passes

7. The method of claim 1, wherein the method further comprises a function `getKpIndex` implemented in typescript source (`src/lib/astro/live.server.ts`), operative features including get, kp, index

8. The method of claim 1, wherein the method further comprises a function `raw` implemented in typescript source (`src/lib/astro/live.server.ts`), operative features including raw

9. The method of claim 1, wherein the method further comprises a function `parsed` implemented in typescript source (`src/lib/astro/live.server.ts`), operative features including parsed

## Enablement Analysis

Sufficient for PHOSITA implementation: **YES**

- ⚠️ Independent claim body is thin — add more limitations.
- ⚠️ Independent claim body is thin — add more limitations.
- ⚠️ No pseudocode/algorithm section — enablement risk under § 112(a).
- ✅ 3 independent claim(s) define the monopoly perimeter.
- ✅ Claim categories cover method, system and computer-readable medium.
- ✅ Independent claim recites a detailed limitation set.
- ✅ 6 dependent claims provide fallback positions.
- ✅ Detailed description anchors 2 extracted code units.
- ✅ Abstract within 150-word limit (95 words).
- ✅ 489 public-layer units support the claimed subject matter.
