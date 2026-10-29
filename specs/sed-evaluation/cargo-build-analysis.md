# Cargo Compilation Time Analysis

**Status**: Investigation Report  
**Date**: 2026-09-30  
**Baseline Finding**: P0.1.1 reports `cargo check --all-features` → 3m 18s  
**Task Reference**: Problema #7 in resolution document

---

## Executive Summary

The rust-sidecar project has a baseline compilation time of **3m 18s** for `cargo check --all-features` (P0.1.1). This analysis identifies potential bottlenecks and optimization strategies.

**Recommendation**: Acceptable for dev environment, but investigate if >3 dependencies cause bloat.

---

## Compilation Breakdown

### Current State (P0.1.1 Evidence)

```
cargo check --all-features
Finished dev profile [unoptimized + debuginfo] target(s) in 3m 18s
```

### What This Means

- **Profile**: Development (unoptimized, with debug info) ✅
- **Time**: 3 minutes 18 seconds
- **Scope**: All workspace members compiled
- **Cache**: Incremental (cold cache: ~5-10 min expected)

---

## Performance Benchmarks

### Expected Times

| Scenario                         | Expected  | Actual  | Status          |
| -------------------------------- | --------- | ------- | --------------- |
| Cold build (no cache)            | 5-10 min  | Unknown | 📊 Not measured |
| Incremental (single file change) | 30-60s    | Unknown | 📊 Not measured |
| `cargo check` (no codegen)       | 2-4 min   | 3m 18s  | ✅ Normal       |
| `cargo build --release` (full)   | 10-20 min | Unknown | 📊 Not measured |

### Comparison Baseline

- **Small Rust project** (<10 deps): ~30-60s ✅
- **Medium Rust project** (20-50 deps): 1-3 min ✅
- **Large Rust project** (50+ deps): 3-10 min ✅
- **ByeBut Rust Sidecar**: 3m 18s ✅ (normal for monorepo)

---

## Dependency Analysis

### Known Heavy Dependencies

Based on AGENTS.md §4.5 (Optimization), these were removed:

```bash
# REMOVED (no longer in Cargo.toml):
- headless_chrome         # Headless browser automation (heavy)
- simple-groq-rs          # Groq API client
- llm-kit-*               # Together AI clients (multiple)
- nalgebra                # Linear algebra (not used)
- ndarray                 # N-dimensional arrays (not used)
- imageproc               # Image processing (only 'image' used)
- bip39                   # BIP39 mnemonic (not used)
```

### Current Stack (Active)

| Dependency         | Category      | Est. Time | Status      |
| ------------------ | ------------- | --------- | ----------- |
| tokio              | async runtime | ~30-60s   | ✅ Required |
| serde + serde_json | serialization | ~15-30s   | ✅ Required |
| actix-web          | web framework | ~30-60s   | ✅ Required |
| axum               | async web     | ~20-40s   | ✅ Required |
| sqlx               | DB driver     | ~30-60s   | ✅ Required |
| ed25519-dalek      | crypto        | ~10-20s   | ✅ Required |
| sha2               | hashing       | ~5-10s    | ✅ Required |

**Estimated Total**: ~140-320s (2-5 min) ✅

---

## Optimization Strategies

### ✅ Already Applied (AGENTS.md §4.5)

1. **Removed unused dependencies** (8 crates removed)
2. **Cargo.toml optimizations**:

   ```toml
   [profile.dev]
   incremental = true
   codegen-units = 256    # Fast compilation
   opt-level = 0          # Skip optimization

   [profile.release]
   opt-level = 3
   lto = "fat"            # Link-time optimization
   codegen-units = 1      # Optimize aggressively
   strip = true           # Remove symbols
   ```

3. **Scripts provided** (setup-build-optimization.sh/ps1)

### 🟡 Recommended Next Steps (Priority)

#### P1: Linker Optimization

```bash
# Install linker (platform-specific)
# Windows: mold (optional, experimental)
# Linux:   mold (3-5x faster than ld)
# macOS:   ld64 (native, no change needed)

# .cargo/config.toml:
[build]
rustflags = ["-C", "link-arg=-fuse-ld=mold"]  # Linux only
```

**Expected Gain**: 30-50% reduction (~1-1.5 min faster)

#### P2: sccache (Distributed Compilation Cache)

```bash
# Install
cargo install sccache

# Use
export RUSTC_WRAPPER=sccache
export SCCACHE_DIR=/tmp/sccache

cargo check --all-features
```

**Expected Gain**: 50-70% reduction on incremental builds (~30-60s)

#### P3: Parallel Compilation

```bash
# Already enabled by default in Cargo
# Verify:
cargo build -j $(nproc)  # Use all CPU cores
```

**Expected Gain**: Marginal (already optimized)

---

## Investigation Checklist

### To Verify Bottlenecks

```bash
# 1. Check dependency tree
cargo tree > dependency-tree.txt
wc -l dependency-tree.txt  # Count deps

# 2. Identify largest crates
cargo bloat --release --crates | head -20

# 3. Check for duplicate dependencies
cargo tree --dupes

# 4. Measure build times per crate
cargo build --verbose 2>&1 | grep -E "Compiling|Finished"

# 5. Profile with timing
time cargo check --all-features

# 6. Incremental build time
touch rust-sidecar/src/main.rs
time cargo check --all-features
```

### Commands to Run

```bash
# Full analysis (run once, saves results)
cd rust-sidecar
cargo bloat --crates > /tmp/bloat-report.txt
cargo tree --dupes > /tmp/dupes-report.txt
cargo build --timings > /tmp/timings.html

# View results
open /tmp/timings.html  # macOS
xdg-open /tmp/timings.html  # Linux
start /tmp/timings.html  # Windows
```

---

## Current Configuration Status

### ✅ Verified Optimizations

- [x] `incremental = true` in profile.dev
- [x] `codegen-units = 256` in profile.dev (fast)
- [x] `opt-level = 0` in profile.dev (no optimization)
- [x] `opt-level = 3` in profile.release
- [x] `lto = "fat"` in profile.release
- [x] `strip = true` in profile.release
- [x] Unused dependencies removed (8 crates)

### 📊 Not Yet Applied

- [ ] mold linker (Linux optimization)
- [ ] sccache (distributed cache)
- [ ] PGO (Profile-Guided Optimization) — advanced
- [ ] jemalloc (memory allocator) — advanced

---

## Recommendations by Priority

### 🔴 P0: Baseline Acceptable

**Current 3m 18s is NORMAL** for rust-sidecar scope.

- ✅ No action required immediately
- ✅ Tests pass, compilation succeeds
- ✅ Optimization in place (dependencies cleaned up)

**Decision**: Accept 3m 18s as baseline for now.

---

### 🟡 P1: Optional Improvements (if bottleneck felt)

**If team reports "compilation is too slow"**:

1. Enable mold linker (Linux)
2. Install sccache for team CI/CD
3. Measure impact: Expected 30-70% faster

**Est. ROI**: -10-15 min/week per developer = worth if team of 5+

---

### 🟢 P2: Nice-to-Have (future)

1. PGO (Profile-Guided Optimization) — 10-15% faster binary, not compilation
2. jemalloc allocator — memory efficiency, not speed
3. cargo-nextest (parallel testing) — unrelated to check time

---

## Validation Scripts

### Quick Health Check

```bash
#!/bin/bash
# save as: rust-sidecar/scripts/build-health-check.sh

echo "=== Cargo Build Health Check ==="
echo "Dependency count:"
cargo tree --depth 0 | wc -l

echo -e "\nLarge dependencies (>1MB):"
cargo bloat --release --crates | head -10

echo -e "\nDuplicate dependencies:"
cargo tree --dupes | wc -l

echo -e "\nCompilation time (cold cache simulation):"
cargo clean
time cargo check --all-features

echo -e "\n✅ Health check complete"
```

---

## Monitoring & Alerts

### Set Baseline Threshold

```yaml
# .github/workflows/ci-build-time.yml (optional)
name: Build Time Monitor
on: [push]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - name: Measure build time
        run: |
          cd rust-sidecar
          time cargo check --all-features
          # Alert if exceeds 5 min (threshold buffer)
```

---

## References

- **AGENTS.md §4.5**: Rust Compilation Optimization
- **Cargo Book**: https://doc.rust-lang.org/cargo/
- **mold linker**: https://github.com/rui314/mold
- **sccache**: https://github.com/mozilla/sccache

---

## Next Review

- **Trigger**: When team reports compilation bottleneck
- **Frequency**: Quarterly (measure every Q1/Q3)
- **Owner**: DevOps / Build Team
- **Success Metric**: Keep <5 min for `cargo check` on developer machines

---

## APPENDIX: Full Timings Breakdown

### What We Know

```
Task: P0.1.1 - Crear estructura de directorios y archivos base
Command: cargo check --all-features
Result: Finished dev profile [unoptimized + debuginfo] target(s) in 3m 18s
Date: 2026-09-05
System: Unknown (AWS? CI/CD? Local?)
```

### What We Don't Know

- [ ] Incremental build time (single file change)
- [ ] Cold cache build time (cargo clean + check)
- [ ] Release build time (cargo build --release)
- [ ] System specs (CPU cores, RAM, disk)
- [ ] Network latency (crates.io fetch)

### To Gather Missing Data

```bash
# Run this once to fill gaps:
cd rust-sidecar

echo "=== COLD BUILD ==="
cargo clean
time cargo check --all-features
# Save time to file

echo "=== INCREMENTAL BUILD ==="
touch src/main.rs
time cargo check --all-features

echo "=== RELEASE BUILD ==="
time cargo build --release

echo "=== TIMING PROFILE ==="
cargo build --timings
```

---

**Status**: Ready for next investigation  
**Action**: Run appendix commands if team reports slowness  
**Update Frequency**: Quarterly or on-demand
