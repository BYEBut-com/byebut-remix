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

# Focused invention scan: claims describe the selected modules, not the repo.
# Comma-separated path substrings define the invention boundary.
patent-forge scan rust-autonomous-sidecar \
  --focus "repair_policy,service_guardian,observability_agent,event_hub"

# Optional extras (all opt-in, all local-first):
#   --llm               polish abstract/summary via local Ollama
#                       (PATENT_FORGE_OLLAMA_URL / PATENT_FORGE_LLM_MODEL)
#   --registration-doc  write docs/IP_REGISTRATION_<FOCUS>_<date>.md
#   --battery           record the scan in the learning battery (patent:scan)
#   --expand-corpus     query Google Patents with top repo keywords first
patent-forge scan /path/to/repo --focus "src/vault" --llm --registration-doc --battery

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
- **Non-patent prior art** (`--provider s2` / `--provider arxiv`): pulls
  papers from Semantic Scholar and arXiv (both free, no API key) into the
  same `PriorArtEntry` format — literature, standards-adjacent work and
  products destroy novelty just like patents do. Providers are
  comma-separable: `--provider google,s2,arxiv`. S2 rate-limits to ~1 req/s
  unauthenticated; failures are logged per query and skipped.
- **Trust layer / egress audit**: every outbound call (Ollama probe +
  embeddings + LLM polish, Google/EPO/S2/arXiv searches, RFC 3161 TSA)
  appends one line to `egress-log.jsonl` in the output dir — timestamp,
  destination, purpose and the **SHA-256 of the exact payload** (never the
  payload). An empty ledger is proof nothing left the machine. No source
  code is ever transmitted; at most invariant signatures/doc-comments go to
  the configured (default localhost) Ollama endpoint.
- **Offline / air-gap mode**: `--offline` flag or `PATENT_FORGE_OFFLINE=1`
  disables all ambient egress — hashing embedder (no Ollama probe),
  `--expand-corpus` ignored, LLM polish skipped. Explicit requests
  (`--tsa-url`, `corpus-fetch`) still run but are always logged. Non-localhost
  Ollama endpoints trigger a loud warning since signatures/doc-comments
  would leave the machine.
- **Analysis manifest**: `patent-report.json` includes
  `analysis_manifest` = `{repo_merkle_root, corpus_sha256, corpus_entries,
  forge_version, offline_mode}` — a chain-of-custody binding the report to
  the exact repo state, corpus and tool version.
- **HTTP API** (`patent-forge serve [--host 127.0.0.1] [--port 8095]`):
  `GET /health`, `POST /api/v1/scan` (JSON body: `path`, optional
  `focus`/`jurisdiction`/`corpus`/`llm`/`registration_doc`/`battery`/
  `expand_corpus`/`offline`), `GET /api/v1/report?dir=<path>` reads a previously
  written `patent-report.json`. Scans run on the blocking pool. Rate limit:
  10 requests/min per IP on `/api/v1/*` (shared across workers). No auth by
  default — bind to localhost or set `PATENT_FORGE_SERVE_KEY` to require
  the `X-Forge-Key` header on `/api/v1/*`. For exposure beyond localhost,
  terminate TLS at a reverse proxy (the server itself speaks plain HTTP).
- Flow shingles capture control-flow _shape_ (event-class 4-grams), not a
  full CFG graph isomorphism — good derivation signal, not a legal proof.
- Ollama embeddings upgrade prior-art scoring automatically when the server
  is reachable (`ollama serve` + `ollama pull nomic-embed-text`); without it
  the deterministic hashing embedder keeps results reproducible offline.
- Output is an **attorney-review draft**, not a filing-ready application.
