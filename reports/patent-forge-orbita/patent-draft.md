# System and method for open-active-focused with prior-art differentiation and cryptographic claim synthesis

## Abstract

A computer-implemented system and method directed to open-active-focused implemented across 324 source units in 16 file(s) under `components/overlay`, evaluated for non-obviousness against a prior-art corpus (novelty delta 0.99) and classified under CPC/IPC (A63F 13/00, G06F 11/30, G06F 11/34, G06F 11/36, G06F 12/08, G06F 16/21, G06F 16/22, G06F 16/245, G06F 16/30, G06F 16/953, G06F 21/55, G06F 30/20, G06F 8/30, G06F 8/70, G06F 8/71, G06F 9/50, G06F 9/54, G06K 9/62, G06N 20/00, G06Q 20/00, G06Q 20/40, G06Q 50/18, G06T 15/00, G06T 9/00, H04L 9/32), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Background

The present disclosure relates generally to automated intellectual-property generation from source code, and more particularly to local-first systems that extract technical invariants, evaluate their non-obviousness against prior art, and synthesize patent claims with cryptographic priority anchoring.

## Summary

The disclosed subject matter comprises the technical units clustered under `components/overlay`: 324 public-layer invariants whose aggregate novelty score is 0.43, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Detailed Description

## Detailed Description — Invention Cluster

### `ShareViewButton` (Function, novelty 0.58)

`function ShareViewButton({ onOpenRecordModal }: { onOpenRecordModal?: () => void }) {`

File: `src/components/overlay/hud.tsx`

### `catalog` (Function, novelty 0.58)

`catalog = useSolarStore((s) => s.catalog)`

File: `src/components/overlay/hud.tsx`

### `systemId` (Function, novelty 0.58)

`systemId = useSolarStore((s) => s.systemId)`

File: `src/components/overlay/hud.tsx`

### `galaxyId` (Function, novelty 0.58)

`galaxyId = useSolarStore((s) => s.galaxyId)`

File: `src/components/overlay/hud.tsx`

### `jwstId` (Function, novelty 0.58)

`jwstId = useSolarStore((s) => s.jwstId)`

File: `src/components/overlay/hud.tsx`

### `focusedId` (Function, novelty 0.58)

`focusedId = useSolarStore((s) => s.focusedId)`

File: `src/components/overlay/hud.tsx`

### `[shareStatus, setShareStatus]` (Function, novelty 0.58)

`[shareStatus, setShareStatus] = useState<"idle" | "copied" | "shared" | "error">("idle")`

File: `src/components/overlay/hud.tsx`

### `share` (Function, novelty 0.58)

`share = async () => {`

File: `src/components/overlay/hud.tsx`

### `params` (Function, novelty 0.58)

`params = new URLSearchParams()`

File: `src/components/overlay/hud.tsx`

### `qs` (Function, novelty 0.58)

`qs = params.toString()`

File: `src/components/overlay/hud.tsx`

### `url` (Function, novelty 0.58)

`url = `${window.location.origin}/${qs ? `?${qs}` : ""}``

File: `src/components/overlay/hud.tsx`

### `statusLabel` (Function, novelty 0.58)

`statusLabel =`

File: `src/components/overlay/hud.tsx`

### `buttonLabel` (Function, novelty 0.58)

`buttonLabel =`

File: `src/components/overlay/hud.tsx`

### `Hud` (Function, novelty 0.58)

`function Hud() {`

File: `src/components/overlay/hud.tsx`

### `paused` (Function, novelty 0.58)

`paused = useSolarStore((s) => s.paused)`

File: `src/components/overlay/hud.tsx`



## Claims

1. A computer-implemented method for open-active-focused (a) performing [tourActive, setTourActive]; (b) performing cosmicEventsOpen; (c) performing setCosmicEventsOpen; (d) performing [shareRecordModalOpen, setShareRecordModalOpen]; (e) performing hudMenuOpen; (f) performing setHudMenuOpen; and (g) performing [shortcutsOpen, setShortcutsOpen]

2. A system for open-active-focused comprising (a) a interface `PeripheralFlashEvent`; (b) a interface `CustomFlashInput`; (c) a interface `Shortcut`

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for open-active-focused

4. The method of claim 1, wherein the method further comprises a function `ShareViewButton` implemented in typescript source (`src/components/overlay/hud.tsx`), operative features including share, view, button

5. The method of claim 1, wherein the method further comprises a function `catalog` implemented in typescript source (`src/components/overlay/hud.tsx`), operative features including catalog

6. The method of claim 1, wherein the method further comprises a function `systemId` implemented in typescript source (`src/components/overlay/hud.tsx`), operative features including system, id

7. The method of claim 1, wherein the method further comprises a function `galaxyId` implemented in typescript source (`src/components/overlay/hud.tsx`), operative features including galaxy, id

8. The method of claim 1, wherein the method further comprises a function `jwstId` implemented in typescript source (`src/components/overlay/hud.tsx`), operative features including jwst, id

9. The method of claim 1, wherein the method further comprises a function `focusedId` implemented in typescript source (`src/components/overlay/hud.tsx`), operative features including focused, id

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
- ✅ 3364 public-layer units support the claimed subject matter.
