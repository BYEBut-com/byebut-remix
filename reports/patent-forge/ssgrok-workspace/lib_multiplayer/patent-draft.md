# System and method for signal-poll-candidate with prior-art differentiation and cryptographic claim synthesis

## Abstract

A computer-implemented system and method directed to signal-poll-candidate implemented across 69 source units in 1 file(s) under `lib/multiplayer`, evaluated for non-obviousness against a prior-art corpus (novelty delta 0.99) and classified under CPC/IPC (A63F 13/00, G06F 11/30, G06F 11/34, G06F 11/36, G06F 12/08, G06F 16/21, G06F 16/22, G06F 16/245, G06F 16/30, G06F 16/953, G06F 21/55, G06F 30/20, G06F 8/30, G06F 8/70, G06F 8/71, G06F 9/50, G06F 9/54, G06K 9/62, G06N 20/00, G06Q 20/00, G06Q 20/40, G06Q 50/18, G06T 15/00, G06T 9/00, H04L 9/32), with claims synthesized under USPTO/EPO conventions and sealed by a SHA-256 repository-state anchor.

## Background

The present disclosure relates generally to automated intellectual-property generation from source code, and more particularly to local-first systems that extract technical invariants, evaluate their non-obviousness against prior art, and synthesize patent claims with cryptographic priority anchoring.

## Summary

The disclosed subject matter comprises the technical units clustered under `lib/multiplayer`: 69 public-layer invariants whose aggregate novelty score is 0.88, including the most novel functions, data structures and interfaces driving the claimed method and system.

## Detailed Description

## Detailed Description — Invention Cluster

### `SignalKind` (TypeAlias, novelty 0.88)

`type SignalKind = "offer" | "answer" | "ice";`

File: `src/lib/multiplayer/p2p.ts`

### `PeerRow` (Interface, novelty 0.88)

`interface PeerRow {`

File: `src/lib/multiplayer/p2p.ts`

### `SignalRow` (Interface, novelty 0.88)

`interface SignalRow {`

File: `src/lib/multiplayer/p2p.ts`

### `RtcPollResponse` (Interface, novelty 0.88)

`interface RtcPollResponse {`

File: `src/lib/multiplayer/p2p.ts`

### `PeerInfo` (Interface, novelty 0.88)

`interface PeerInfo {`

File: `src/lib/multiplayer/p2p.ts`

### `P2PRoomOptions` (Interface, novelty 0.88)

`interface P2PRoomOptions {`

File: `src/lib/multiplayer/p2p.ts`

### `defaultIceServers` (Function, novelty 0.88)

`function defaultIceServers(): RTCIceServer[] {`

File: `src/lib/multiplayer/p2p.ts`

### `urls` (Function, novelty 0.88)

`urls = (import.meta.env.VITE_STUN_URLS as string | undefined)`

File: `src/lib/multiplayer/p2p.ts`

### `P2PRoom` (Class, novelty 0.88)

`class P2PRoom {`

File: `src/lib/multiplayer/p2p.ts`

### `constructor` (Method, novelty 0.88)

`constructor(opts: P2PRoomOptions) {`

File: `src/lib/multiplayer/p2p.ts`

### `join` (Method, novelty 0.88)

`async join(): Promise<void> {`

File: `src/lib/multiplayer/p2p.ts`

Documentation: The first poll IS the join: it registers this peer and returns the roster. A failed first poll (cold DB, offline tab) must not strand the room: the loop and timers start regardless and the next poll retries. /

### `close` (Method, novelty 0.88)

`close(): void {`

File: `src/lib/multiplayer/p2p.ts`

### `broadcast` (Method, novelty 0.88)

`broadcast(data: unknown): void {`

File: `src/lib/multiplayer/p2p.ts`

Documentation:  Send on the unreliable game-state channel (drops stale packets). 

### `wire` (Function, novelty 0.88)

`wire = JSON.stringify({ t: "d", d: data })`

File: `src/lib/multiplayer/p2p.ts`

### `send` (Method, novelty 0.88)

`send(data: unknown, peerId?: string): void {`

File: `src/lib/multiplayer/p2p.ts`

Documentation:  Send reliably (ordered) to one peer, or to all when peerId is omitted. 



## Claims

1. A computer-implemented method for signal-poll-candidate (a) performing peerList; (b) performing wire; (c) performing schedulePoll; (d) performing pollOnce; (e) performing poll; and (f) performing candidate

2. A system for signal-poll-candidate comprising (a) a interface `PeerRow`; (b) a interface `SignalRow`; (c) a interface `RtcPollResponse`; (d) a interface `PeerInfo`; (e) a interface `P2PRoomOptions`; (f) a class `P2PRoom`

3. A non-transitory computer-readable medium storing instructions that, when executed by one or more processors, cause the one or more processors to perform operations comprising the method of claim 1 for signal-poll-candidate

4. The method of claim 1, wherein the method further comprises a typealias `SignalKind` implemented in typescript source (`src/lib/multiplayer/p2p.ts`), operative features including signal, kind

5. The method of claim 1, wherein the method further comprises a interface `PeerRow` implemented in typescript source (`src/lib/multiplayer/p2p.ts`), operative features including peer, row

6. The method of claim 1, wherein the method further comprises a interface `SignalRow` implemented in typescript source (`src/lib/multiplayer/p2p.ts`), operative features including signal, row

7. The method of claim 1, wherein the method further comprises a interface `RtcPollResponse` implemented in typescript source (`src/lib/multiplayer/p2p.ts`), operative features including rtc, poll, response

8. The method of claim 1, wherein the method further comprises a interface `PeerInfo` implemented in typescript source (`src/lib/multiplayer/p2p.ts`), operative features including peer, info

9. The method of claim 1, wherein the method further comprises a interface `P2PRoomOptions` implemented in typescript source (`src/lib/multiplayer/p2p.ts`), operative features including p2, p, room

10. The system of claim 2, wherein the system further comprises a class `P2PRoom` (`src/lib/multiplayer/p2p.ts`)

## Enablement Analysis

Sufficient for PHOSITA implementation: **YES**

- ⚠️ Independent claim body is thin — add more limitations.
- ⚠️ Independent claim body is thin — add more limitations.
- ⚠️ Independent claim body is thin — add more limitations.
- ⚠️ Detailed description does not reference concrete code units.
- ⚠️ No pseudocode/algorithm section — enablement risk under § 112(a).
- ✅ 3 independent claim(s) define the monopoly perimeter.
- ✅ Claim categories cover method, system and computer-readable medium.
- ✅ 7 dependent claims provide fallback positions.
- ✅ Abstract within 150-word limit (95 words).
- ✅ 69 public-layer units support the claimed subject matter.
