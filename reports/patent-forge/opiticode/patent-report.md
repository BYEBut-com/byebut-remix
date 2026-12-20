# Patent Forge — Scan Report

- **Repo**: `\\?\C:\Users\byebu\Downloads\opiticode`
- **Generated**: 2026-12-20T00:54:55.986030700+00:00
- **Files ingested**: 83
- **Invariants extracted**: 1013 (987 patent-public, 26 trade-secret)

## Cryptographic Seal

- **Merkle root (SHA-256)**: `497c4ca23a05a0ef2569593a591af9e4d81d41092de337ad458f0caa28609c21`
- **Sealed at**: 2026-12-20T00:54:55.536668800+00:00
- **Files covered**: 83 (923755 bytes)

## Prior Art Analysis

- **Novelty delta (lexical)**: 0.990
- **Novelty delta (semantic, hashing-tfidf): 0.869
- **FTO risk (preliminary)**: Low
- **CPC codes**: G06F 11/30, G06F 11/34, G06F 11/36, G06F 16/22, G06F 16/245, G06F 16/30, G06F 16/953, G06F 18/2433, G06F 21/60, G06F 30/20, G06F 8/30, G06F 8/70, G06F 8/71, G06F 9/00, G06F 9/54, G06N 20/00, G06Q 20/00, G06Q 20/40, G06Q 50/18, G06T 15/00, G06T 9/00, G10L 19/00, H04L 67/00, H04L 9/00, H04L 9/32
- **Top prior-art matches**: 0

## Module Clusters (novelty por módulo)

| Cluster | Units | Mean novelty | Novelty delta | Top unit |
|---|---|---|---|---|
| `src/components` | 374 | 0.362 | 0.993 | `text` |
| `server/schemas` | 38 | 0.422 | 0.995 | `REWRITE_COPY_JSON_SCHEMA` |
| `src/hooks` | 110 | 0.475 | 0.994 | `newVariant` |
| `server/services` | 171 | 0.510 | 0.987 | `constructor` |
| `src` | 77 | 0.447 | 0.986 | `CopyVariant` |
| `src/contexts` | 10 | 0.716 | 1.000 | `useAuth` |
| `src/utils` | 44 | 0.493 | 0.973 | `csv` |
| `src/services` | 88 | 0.330 | 0.987 | `payload` |

## Patent Draft

- **Title**: System and method for hash-selected-copy with prior-art differentiation and cryptographic claim synthesis
- **Claims**: 10
- **Enablement (PHOSITA)**: SUFFICIENT
- **Trade-secret units excluded**: 26

See `patent-draft.md` for the full specification draft.
