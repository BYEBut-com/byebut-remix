# System and method for galaxy-provenance-heading with prior-art differentiation and cryptographic claim synthesis

## Abstract

A computer-implemented system and method directed to galaxy-provenance-heading implemented across 422 source units in 22 file(s) under `components/solar`, evaluated for non-obviousness against a prior-art corpus (novelty delta 0.99) and classified under CPC/IPC (A63F 13/00, G06F 11/30, G06F 11/34, G06F 11/36, G06F 12/08, G06F 16/21, G06F 16/22, G06F 16/245, G06F 16/30, G06F 16/953, G06F 21/55, G06F 30/20, G06F 8/30, G06F 8/70, G06F 8/71, G06F 9/50, G06F 9/54, G06K 9/62, G06N 20/00, G06Q 20/00, G06Q 20/40, G06Q 50/18, G06T 15/00, G06T 9/00, H04L 9/32), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Background

The present disclosure relates generally to automated intellectual-property generation from source code, and more particularly to local-first systems that extract technical invariants, evaluate their non-obviousness against prior art, and synthesize patent claims with cryptographic priority anchoring.

## Summary

The disclosed subject matter comprises the technical units clustered under `components/solar`: 422 public-layer invariants whose aggregate novelty score is 0.36, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Detailed Description

## Detailed Description — Invention Cluster

### `buildGalaxyCloud` (Function, novelty 0.48)

`function buildGalaxyCloud(galaxy: Galaxy) {`

File: `src/components/solar/galaxy-view.tsx`

### `isMobile` (Function, novelty 0.48)

`isMobile = typeof navigator !== "undefined" && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)`

File: `src/components/solar/galaxy-view.tsx`

### `particleCount` (Function, novelty 0.48)

`particleCount = isMobile ? Math.min(galaxy.particles, 8000) : galaxy.particles`

File: `src/components/solar/galaxy-view.tsx`

### `count` (Function, novelty 0.48)

`count = particleCount`

File: `src/components/solar/galaxy-view.tsx`

### `positions` (Function, novelty 0.48)

`positions = new Float32Array(count * 3)`

File: `src/components/solar/galaxy-view.tsx`

### `colors` (Function, novelty 0.48)

`colors = new Float32Array(count * 3)`

File: `src/components/solar/galaxy-view.tsx`

### `sizes` (Function, novelty 0.48)

`sizes = new Float32Array(count)`

File: `src/components/solar/galaxy-view.tsx`

### `core` (Function, novelty 0.48)

`core = new THREE.Color(galaxy.colorCore)`

File: `src/components/solar/galaxy-view.tsx`

### `arm` (Function, novelty 0.48)

`arm = new THREE.Color(galaxy.colorArm)`

File: `src/components/solar/galaxy-view.tsx`

### `dust` (Function, novelty 0.48)

`dust = new THREE.Color(galaxy.colorDust)`

File: `src/components/solar/galaxy-view.tsx`

### `scale` (Function, novelty 0.48)

`scale = 18 * galaxy.scale`

File: `src/components/solar/galaxy-view.tsx`

### `elliptical` (Function, novelty 0.48)

`elliptical = galaxy.arms <= 0`

File: `src/components/solar/galaxy-view.tsx`

### `armDivisor` (Function, novelty 0.48)

`armDivisor = Math.max(galaxy.arms, 1)`

File: `src/components/solar/galaxy-view.tsx`

### `i` (Function, novelty 0.48)

`i = 0`

File: `src/components/solar/galaxy-view.tsx`

### `kind` (Function, novelty 0.48)

`kind = hash(i, 1)`

File: `src/components/solar/galaxy-view.tsx`



## Claims

1. A computer-implemented method for galaxy-provenance-heading (a) performing [screenAngle, setScreenAngle]; (b) performing [gaiaProvenance, setGaiaProvenance]; (c) performing [neoCount, setNeoCount]; (d) performing [cmeProvenance, setCmeProvenance]; (e) performing [marsProvenance, setMarsProvenance]; (f) performing [neoProvenance, setNeoProvenance]; and (g) performing targetGalaxy

2. A system for galaxy-provenance-heading comprising (a) a processing engine

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for galaxy-provenance-heading

4. The method of claim 1, wherein the method further comprises a function `buildGalaxyCloud` implemented in typescript source (`src/components/solar/galaxy-view.tsx`), operative features including build, galaxy, cloud

5. The method of claim 1, wherein the method further comprises a function `isMobile` implemented in typescript source (`src/components/solar/galaxy-view.tsx`), operative features including is, mobile

6. The method of claim 1, wherein the method further comprises a function `particleCount` implemented in typescript source (`src/components/solar/galaxy-view.tsx`), operative features including particle, count

7. The method of claim 1, wherein the method further comprises a function `count` implemented in typescript source (`src/components/solar/galaxy-view.tsx`), operative features including count

8. The method of claim 1, wherein the method further comprises a function `positions` implemented in typescript source (`src/components/solar/galaxy-view.tsx`), operative features including positions

9. The method of claim 1, wherein the method further comprises a function `colors` implemented in typescript source (`src/components/solar/galaxy-view.tsx`), operative features including colors

## Enablement Analysis

Sufficient for PHOSITA implementation: **YES**

- ⚠️ Independent claim body is thin — add more limitations.
- ⚠️ Independent claim body is thin — add more limitations.
- ⚠️ Detailed description does not reference concrete code units.
- ⚠️ No pseudocode/algorithm section — enablement risk under § 112(a).
- ✅ 3 independent claim(s) define the monopoly perimeter.
- ✅ Claim categories cover method, system and computer-readable medium.
- ✅ Independent claim recites a detailed limitation set.
- ✅ 6 dependent claims provide fallback positions.
- ✅ Abstract within 150-word limit (95 words).
- ✅ 422 public-layer units support the claimed subject matter.
