# System and method for spin-grid-machine with prior-art differentiation and cryptographic claim synthesis

## Abstract

A computer-implemented system and method directed to spin-grid-machine implemented across 170 source units in 5 file(s) under `src/engine`, evaluated for non-obviousness against a prior-art corpus (novelty delta 1.00) and classified under CPC/IPC (G06F 12/08, G06F 16/22, G06F 16/245, G06F 16/953, G06F 18/23, G06F 30/20, G06F 8/30, G06F 8/70, G06F 9/54, G06T 15/00, G10L 19/00, H04L 9/32), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Background

The present disclosure relates generally to automated intellectual-property generation from source code, and more particularly to local-first systems that extract technical invariants, evaluate their non-obviousness against prior art, and synthesize patent claims with cryptographic priority anchoring.

## Summary

The disclosed subject matter comprises the technical units clustered under `src/engine`: 170 public-layer invariants whose aggregate novelty score is 0.44, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Detailed Description

## Detailed Description — Invention Cluster

### `generateGrid` (Function, novelty 0.48)

`function generateGrid(`

File: `src/engine/evaluator.ts`

### `grid` (Function, novelty 0.48)

`grid: string[][] = []`

File: `src/engine/evaluator.ts`

### `c` (Function, novelty 0.48)

`c = 0`

File: `src/engine/evaluator.ts`

### `col` (Function, novelty 0.48)

`col: string[] = []`

File: `src/engine/evaluator.ts`

### `r` (Function, novelty 0.48)

`r = 0`

File: `src/engine/evaluator.ts`

### `cloneGrid` (Function, novelty 0.48)

`function cloneGrid(grid: readonly (readonly string[])[]): string[][] {`

File: `src/engine/evaluator.ts`

### `findClusters4x4` (Function, novelty 0.48)

`function findClusters4x4(`

File: `src/engine/evaluator.ts`

### `cols` (Function, novelty 0.48)

`cols = machine.cols`

File: `src/engine/evaluator.ts`

### `rows` (Function, novelty 0.48)

`rows = machine.rows`

File: `src/engine/evaluator.ts`

### `clusters` (Function, novelty 0.48)

`clusters: {symbolId: string; coords: GridCoord[]}[] = []`

File: `src/engine/evaluator.ts`

### `dirs` (Function, novelty 0.48)

`dirs = [`

File: `src/engine/evaluator.ts`

### `visited` (Function, novelty 0.48)

`visited = Array.from({length: cols}, () =>`

File: `src/engine/evaluator.ts`

### `c` (Function, novelty 0.48)

`c = 0`

File: `src/engine/evaluator.ts`

### `r` (Function, novelty 0.48)

`r = 0`

File: `src/engine/evaluator.ts`

### `queue` (Function, novelty 0.48)

`queue: GridCoord[] = [{col: c, row: r}]`

File: `src/engine/evaluator.ts`



## Claims

1. A computer-implemented method for spin-grid-machine (a) performing {
    machine,
    bet,
    rng,
    clientSeed,
    nonce,
    isFreeSpin = false,
    previousGrid,
    heldCols = Array<boolean>(machine.cols).fill(false),
    currentJackpot = 5000,
    forcedGrid,
  }; (b) performing scatterCount; (c) performing freeSpinBoost; (d) performing scatterPayout; (e) performing toggleAutoSpin; and (f) performing isFreeSpin

2. A system for spin-grid-machine comprising (a) a class `CasinoStore`; (b) a interface `RngSource`; (c) a interface `SymbolDef`; (d) a interface `MachineConfig`; (e) a interface `GridCoord`; (f) a interface `WinHighlight`

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for spin-grid-machine

4. The method of claim 1, wherein the method further comprises a function `generateGrid` implemented in typescript source (`src/engine/evaluator.ts`), operative features including generate, grid

5. The method of claim 1, wherein the method further comprises a function `grid` implemented in typescript source (`src/engine/evaluator.ts`), operative features including grid

6. The method of claim 1, wherein the method further comprises a function `c` implemented in typescript source (`src/engine/evaluator.ts`), operative features including c

7. The method of claim 1, wherein the method further comprises a function `col` implemented in typescript source (`src/engine/evaluator.ts`), operative features including col

8. The method of claim 1, wherein the method further comprises a function `r` implemented in typescript source (`src/engine/evaluator.ts`), operative features including r

9. The method of claim 1, wherein the method further comprises a function `cloneGrid` implemented in typescript source (`src/engine/evaluator.ts`), operative features including clone, grid

10. The system of claim 2, wherein the system further comprises a class `CasinoStore` (`src/engine/casinoStore.ts`)

## Enablement Analysis

Sufficient for PHOSITA implementation: **YES**

- ⚠️ Independent claim body is thin — add more limitations.
- ⚠️ Independent claim body is thin — add more limitations.
- ⚠️ Detailed description does not reference concrete code units.
- ⚠️ No pseudocode/algorithm section — enablement risk under § 112(a).
- ✅ 3 independent claim(s) define the monopoly perimeter.
- ✅ Claim categories cover method, system and computer-readable medium.
- ✅ Independent claim recites a detailed limitation set.
- ✅ 7 dependent claims provide fallback positions.
- ✅ Abstract within 150-word limit (69 words).
- ✅ 667 public-layer units support the claimed subject matter.
