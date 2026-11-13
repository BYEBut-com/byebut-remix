# Patent Forge — Autonomous IP & Patent Forge

Local-first pipeline that transforms a source-code repository into patent-ready
documents and cryptographic priority anchors. **No source code ever leaves the
machine.**

Patent Pending — Trade Secret / Priority Date 2026-10-27
(`docs/IP_REGISTRATION_AUTONOMOUS_PATENT_FORGE_2026-10-27.md`).

## The four nuclei

| #   | Engine                                      | Module       | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --- | ------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Source Code Heuristic & Invariant Extractor | `extractor/` | Tree-sitter AST parsing for **Rust, TypeScript/TSX, Go, Python, Java, C, C++ and Solidity** + regex fallback for other languages; singularity vectors, non-obviousness scores, dual-track disclosure classifier (patent vs trade secret).                                                                                                                                                                                                                                    |
| 2   | Prior Art Differential Engine               | `prior_art/` | CPC/IPC keyword classification + Novelty Delta + preliminary FTO risk vs a local corpus. `--corpus` accepts a JSON file, JSONL, **or a directory** of both (merged). Seed corpus bundled; **real patents via `corpus-fetch`** (Google Patents XHR — indexes USPTO/EPO/WIPO). Semantic similarity via **Ollama embeddings when the server is up** (`PATENT_FORGE_OLLAMA_URL`, auto-detected) or a deterministic hashing embedder offline (`PATENT_FORGE_EMBED=off` disables). |
| 3   | Claim Synthesis & Enablement Compiler       | `claims/`    | Generates USPTO/EPO-formatted claims. Independent claims are template-based; the top-3 most-novel public invariants become **concrete dependent claims** citing kind, language, file and operative keywords. Includes abstract, description with "Distinction Over Prior Art" and a PHOSITA enablement check.                                                                                                                                                                |
| 4   | Cryptographic Anchor & Timestamping Vault   | `vault/`     | SHA-256 Merkle tree over exact repo state, append-only JSONL ledger, optional RFC 3161 TSA anchoring (`--tsa-url`) with **parsed `genTime`/status** stored alongside the raw token.                                                                                                                                                                                                                                                                                          |

Plus **Code IP Sentinel** (`forensic.rs`): fingerprint-based derivation
analysis comparing a protected codebase against a suspect one — normalized
signature hashes, keyword shingles, **control-flow shape shingles**
(rename-proof: only event classes like CALL/BRANCH/LOOP/CRYPTO survive, no
identifiers) and structural histograms produce a confidence score and
verdict (HIGH / MODERATE / LOW).

## Usage

```bash
# Full pipeline → .patent-forge/{patent-report.md,patent-draft.md,patent-report.json}
patent-forge scan /path/to/repo

# With a real patent corpus (file, .jsonl, or directory of both)
patent-forge scan /path/to/repo --corpus rust-patent-forge/data

# Build/extend a real corpus from Google Patents (USPTO/EPO/WIPO indexed)
patent-forge corpus-fetch \
  --query "source code analysis" \
  --query "cryptographic timestamping" \
  --out data/prior_art_google.json --merge

# Cryptographic seal only (merkle root + ledger entry + optional TSA)
patent-forge vault /path/to/repo --tsa-url https://freetsa.org/tsr

# Claims draft only
patent-forge claims /path/to/repo --jurisdiction epo --out draft.md

# List recorded seals
patent-forge ledger /path/to/repo

# Forensic derivation analysis (Claim 5)
patent-forge forensic /path/to/protected /path/to/suspect --out report.md
```

Or via cargo:

```bash
cargo run -p patent-forge -- scan .
```

## Automation

- **Git pre-push hook**: `rust-patent-forge/git-hooks/pre-push` seals the repo
  state into the ledger on every push. Install:
  `cp rust-patent-forge/git-hooks/pre-push .git/hooks/pre-push`
  (`PATENT_FORGE_BIN` overrides the binary path; `PATENT_FORGE_TSA_URL`
  enables TSA anchoring).
- **Git pre-commit hook**: `rust-patent-forge/git-hooks/pre-commit` runs
  `cargo test -p patent-forge` only when the commit touches the crate.
- **GitHub Action**: `.github/workflows/patent-forge.yml` runs the test suite
  and a smoke scan on changes under `rust-patent-forge/`.

## Remaining limitations

- `corpus-fetch` pulls the first results page per query from Google Patents
  (`--deep` adds 3 historical slices ≈ 40/query). It is **rate-limit
  conscious**: sequential requests, 3–7s jitter, rotating browser
  User-Agents, and exponential backoff (60s→120s→240s) that aborts on
  persistent 429/503 to protect the client IP.
- **EPO OPS provider** (`--provider epo`): official EPO Open Patent Services
  API — no scraping, no IP bans, free registration at developers.epo.org.
  Set `PATENT_FORGE_EPO_KEY` + `PATENT_FORGE_EPO_SECRET` (never committed),
  then queries are sent as CQL (`ti="machine learning"`, `pn=US11620389`,
  `pa=ibm`; bare terms default to title search) and up to 25 records per
  query are returned as `PriorArtEntry`s. Example:
  `patent-forge corpus-fetch --provider epo --merge --out data/epo.json --query "ti=\"zero knowledge proof\""`.
  For bulk volumes prefer **Google BigQuery `patents-public-data`** (millions
  of patents, requires GCP).
- Flow shingles capture control-flow _shape_ (event-class 4-grams), not a
  full CFG graph isomorphism — good derivation signal, not a legal proof.
- Ollama embeddings upgrade prior-art scoring automatically when the server
  is reachable (`ollama serve` + `ollama pull nomic-embed-text`); without it
  the deterministic hashing embedder keeps results reproducible offline.
- Output is an **attorney-review draft**, not a filing-ready application.
