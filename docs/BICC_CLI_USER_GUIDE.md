# BICC CLI — Standalone Enterprise User Guide

> **ByeBut Intelligent Compression Cache (BICC) CLI**  
> Enterprise Standalone Tooling for High-Performance CI/CD Pipelines  
> **IP Asset Value**: \$4.5M USD (Patent Pending / Trade Secret Registry #15)

---

## 1. Overview & Capabilities

`bicc` is an ultra-fast, cross-platform cache management CLI written in Rust. It decouples the core BICC engine from proprietary sidecars, enabling any repository, team, or CI/CD pipeline to leverage:

- **Adaptive Zstd Compression** (Levels 1–21): 85–90% volume reduction on dependency artifacts, node_modules, Webpack/Next.js assets, Cargo targets, and Python wheels.
- **Merkle DAG Content-Addressed Chunking**: Deconstructs artifacts into 1 MB chunks hashed via **BLAKE3**, guaranteeing deduplication and semantic verification.
- **Zero-Downtime Atomic Restorations**: Restores artifact sets via staging swaps in milliseconds with cryptographic integrity checks.
- **Flexible Storage Backends**: Agnostic operation using local high-speed SSD directories, volume mounts, or remote HTTP / S3 / Supabase object storage.

---

## 2. Command Reference

### `bicc save`

Compresses directory contents using adaptive Zstd, builds a Merkle DAG, hashes all entries, updates deduplication records, and publishes the manifest.

```bash
bicc save --path <DIR> --key <CACHE_KEY> [OPTIONS]
```

**Parameters:**
- `--path, -p <DIR>`: Target directory to scan and archive.
- `--key, -k <CACHE_KEY>`: Semantic identifier for the cache entry.
- `--compression-level, -l <1-21>`: (Optional, default: `19`) Compression strength.
- `--cache-dir, -c <PATH>`: (Optional, default: `.bicc_cache` or `$BICC_CACHE_DIR`) Local storage path.
- `--remote, -r <URL>`: (Optional) Remote cache server or Supabase/S3 endpoint.
- `--token, -t <TOKEN>`: (Optional) Bearer authentication token.
- `--json`: (Optional) Output structured JSON for pipeline logging.

---

### `bicc restore`

Searches local storage (and optional remote backends) for the given cache key. Verifies 100% of chunk hashes via BLAKE3, extracts through staging, and restores artifacts atomically.

```bash
bicc restore --key <CACHE_KEY> --path <DIR> [OPTIONS]
```

**Parameters:**
- `--key, -k <CACHE_KEY>`: Cache key to locate.
- `--path, -p <DIR>`: Destination directory for restored files.
- `--remote, -r <URL>`: (Optional) Remote endpoint fallback on local miss.
- `--cache-dir, -c <PATH>`: (Optional) Local storage path.
- `--json`: (Optional) Output structured JSON.

---

### `bicc stats`

Displays cache volume, compression ratios, deduplication savings in megabytes, hit rates, and tiered storage metrics.

```bash
bicc stats [--cache-dir <PATH>] [--json]
```

**Example Output:**
```text
============================================================
       BICC Intelligent Compression Cache Statistics        
============================================================
 Raw Uncompressed Volume:         512.40 MB
 Stored Compressed Volume:         64.20 MB
 Deduplication Savings:           380.15 MB
 Total Storage Saved:             448.20 MB
------------------------------------------------------------
 Compression Ratio:                7.98x
 Deduplication Ratio:              5.92x
 Total Cached Items:                 142
 Cache Hits:                          34
 Cache Misses:                         3
 Hit Rate:                         91.9%
------------------------------------------------------------
 Storage Tiers:
   Hot Tier (SSD/RAM):             48.00 MB
   Warm Tier (Standard):           16.20 MB
   Cold Tier (Archival):            0.00 MB
============================================================
```

---

## 3. GitHub Actions CI/CD Integration

### Example: Node.js / Next.js CI Workflow

```yaml
name: CI with BICC Cache

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Code
        uses: actions/checkout@v4

      - name: Install BICC CLI
        run: |
          # In standalone release, download binary directly or compile via cargo
          cargo install --path ./rust-intelligent-cache --bin bicc

      - name: Restore Node Modules & Next.js Build
        run: |
          bicc restore --key "node-modules-${{ hashFiles('**/package-lock.json') }}" --path ./node_modules || true
          bicc restore --key "next-cache-${{ github.sha }}" --path ./.next/cache || true

      - name: Install Dependencies
        run: npm ci --prefer-offline

      - name: Build Application
        run: npm run build

      - name: Save BICC Cache
        if: github.ref == 'refs/heads/main'
        run: |
          bicc save --path ./node_modules --key "node-modules-${{ hashFiles('**/package-lock.json') }}"
          bicc save --path ./.next/cache --key "next-cache-${{ github.sha }}" --compression-level 16

      - name: View BICC Optimization Metrics
        run: bicc stats
```

---

### Example: Rust / Cargo Build Cache Workflow

```yaml
name: Rust CI with BICC

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: dtolnay/rust-toolchain@stable

      - name: Install BICC CLI
        run: cargo install --path ./rust-intelligent-cache --bin bicc

      - name: Restore Cargo Target
        run: |
          bicc restore --key "cargo-target-${{ runner.os }}-${{ hashFiles('**/Cargo.lock') }}" --path ./target || true

      - name: Run Tests
        run: cargo test --workspace

      - name: Save Cargo Cache
        if: success()
        run: |
          bicc save --path ./target --key "cargo-target-${{ runner.os }}-${{ hashFiles('**/Cargo.lock') }}"
          bicc stats
```

---

## 4. GitLab CI Integration

```yaml
stages:
  - build

variables:
  BICC_CACHE_DIR: "$CI_PROJECT_DIR/.bicc_cache"

build_job:
  stage: build
  image: rust:latest
  before_script:
    - cargo install --path ./rust-intelligent-cache --bin bicc
  script:
    - bicc restore --key "deps-$CI_COMMIT_REF_SLUG" --path ./node_modules || true
    - npm ci
    - npm run build
    - bicc save --path ./node_modules --key "deps-$CI_COMMIT_REF_SLUG"
    - bicc stats
  cache:
    key: bicc-shared-store
    paths:
      - .bicc_cache/
```

---

## 5. Security & Semantic Integrity

1. **Path Traversal Protection**: Any path containing absolute roots (`/`, `C:\`) or relative escapes (`..`) inside serialized manifests is immediately rejected before touching the filesystem.
2. **Cryptographic Validation**: Every restored file undergoes mandatory BLAKE3 verification against the manifest chunk digest before moving out of the sandbox staging area.
3. **Atomic Operations**: Corrupted downloads or aborted builds never poison existing directories; restoration uses isolated temporary staging directories with atomic filesystem swaps.
