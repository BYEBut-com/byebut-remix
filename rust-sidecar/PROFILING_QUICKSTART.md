# 🚀 Profiling Quick Start Guide

**Status**: Ready to execute  
**Phase**: Real-world hotspot detection  
**Created**: 2026-10-01

---

## TL;DR - Run Profiling Now

### One-command profiling (All phases):

**Windows/PowerShell**:

```powershell
.\scripts\profile.ps1 -Phase all
```

**Linux/macOS/WSL**:

```bash
bash scripts/profile.sh all
```

### Expected Runtime: 15-20 minutes

---

## What This Profiles

### ✅ Modules Included

1. **PredictionEngine** - Lock contention in HashMap operations
2. **Co2Tracker** - Allocation patterns in batch processing
3. **MarketResearchEngine** - String/vector allocation and filtering
4. **SubagentOrchestrator** - Async task spawn overhead
5. **LLMClient** - Streaming and cost tracking workloads

### ✅ Profiling Types

- **CPU (Flamegraph)**: Where time is spent in call stacks
- **Benchmarking (Criterion)**: Statistical analysis of workload times
- **Memory (Heaptrack)**: Allocation sources and frequency
- **Async (Tokio Console)**: Task scheduling and contention

---

## Individual Phases

### Phase 1: Setup (30 min)

```bash
.\scripts\profile.ps1 -Phase setup
```

Installs tools, builds release binary, creates output directory.

### Phase 2: CPU Profiling (5-10 min)

```bash
.\scripts\profile.ps1 -Phase cpu
```

Generates flamegraph SVG + criterion statistical reports.

**Output**:

- `profiling_results/flamegraph_cpu_*.svg` (open in browser)
- `profiling_results/criterion_report_*.txt`

### Phase 3: Memory Profiling (5 min)

```bash
.\scripts\profile.ps1 -Phase memory
```

Requires WSL/Linux. Windows users can skip or use WSL.

**Output**:

- `profiling_results/heaptrack_*.gz` (view with `heaptrack_gui`)

### Phase 4: Async Profiling (Manual)

```bash
$env:RUSTFLAGS="--cfg tokio_unstable"
cargo build --release
$env:RUSTFLAGS="--cfg tokio_unstable"
cargo run --release
# In another terminal:
tokio-console http://127.0.0.1:6669
```

### Phase 5: Report (Auto)

```bash
.\scripts\profile.ps1 -Phase report
```

Generates markdown template for analysis.

---

## How to Read the Results

### 🔥 Flamegraph (CPU Analysis)

1. **Open** `profiling_results/flamegraph_cpu_YYYYMMDD_HHMMSS.svg` in browser
2. **Look for**:
   - Functions with **width > 5%** of total = potential hotspot
   - Functions called frequently (appear multiple times)
   - Unexpected deep call stacks (height > 15 levels)
3. **Click** to zoom, search for specific function
4. **Right-click** → "Open link in new tab" to drill down

**Example Hotspots to Look For**:

- `RwLock::write()` - lock contention
- `Vec::push()` in loops - allocations
- `String::from()` - string allocations
- `Iterator::collect()` - large collections

### 📊 Criterion Report (Statistics)

1. **Open** `criterion_report_YYYYMMDD_HHMMSS.txt`
2. **Look for**:
   - Workloads > 1ms = significant time consumer
   - High variance (confusing results)
   - Regression vs previous runs (if available)
3. **Interpretation**:
   ```
   prediction_engine_1000_ops    time:   [245.32 ms 248.15 ms 251.30 ms]
                                 ↑                                      ↑
                                 lower bound                      upper bound
   ```
   95% confidence interval shows true time is 245-251ms

### 🧠 Heaptrack (Memory Analysis)

1. **Decompress**: `gunzip profiling_results/heaptrack_*.gz`
2. **View**: `heaptrack_gui profiling_results/heaptrack_*`
3. **Look for**:
   - Large allocations (> 1MB)
   - Frequent allocations (> 10,000x)
   - Growth over time (memory leak indicators)
   - Peak memory usage

### ⚙️ Tokio Console (Async Analysis)

1. **Start instrumented server** with `$env:RUSTFLAGS="--cfg tokio_unstable"`
2. **Navigate to** `http://127.0.0.1:6669` in browser
3. **Monitor**:
   - Active tasks (should stabilize after startup)
   - Task latencies (how long tasks take)
   - Waker contention (multiple wakers on same task)

---

## Typical Workflow

### Step 1: Establish Baseline

```bash
.\scripts\profile.ps1 -Phase all
# Analyze results
# Document findings in PROFILING_RESULTS_*.md
```

### Step 2: Identify Top Hotspots

1. Find functions consuming > 5% CPU
2. Find allocations > 1MB
3. Find lock contention patterns

### Step 3: Create Optimization Plan

- Rank hotspots by impact × effort
- Design refactor (don't code yet)
- Get code review of plan

### Step 4: Implement Optimization

- Make changes
- Verify compilation
- Run unit tests

### Step 5: Re-profile to Validate

```bash
.\scripts\profile.ps1 -Phase cpu
# Compare new flamegraph with baseline
```

### Step 6: Measure Improvement

```bash
cargo criterion --bench hotspot_detection
# Compare benchmark times (pre vs post)
```

---

## Common Hotspots & Patterns

### 🔴 Pattern: Lock Contention

**Symptom**: `RwLock::write()`, `Mutex::lock()` high in flamegraph

**Root Causes**:

- HashMap with many reads/writes
- Shallow scopes holding locks too long
- Spawning many tasks that all need same lock

**Fix Strategy**:

- Use `DashMap` for concurrent access
- Shrink lock scope (release before await)
- Use channels instead of shared locks

---

### 🔴 Pattern: Allocations in Loops

**Symptom**: `Vec::push()`, `String::from()` in loop frames

**Root Causes**:

- Pre-allocating with wrong capacity
- Creating new Strings instead of reusing
- Cloning large structures

**Fix Strategy**:

- `Vec::with_capacity(expected_size)`
- String interning / borrowing
- `clone_from()` for reuse

---

### 🔴 Pattern: Task Explosion

**Symptom**: Thousands of tasks in Tokio console, high latency

**Root Causes**:

- Spawning 1 task per item (should batch)
- Not joining/waiting on tasks
- Task pool too small

**Fix Strategy**:

- Batch operations (100-1000 items per task)
- Use `tokio::task::JoinSet`
- Increase worker thread pool

---

## Files in This Directory

```
rust-sidecar/
├── PROFILING_STRATEGY.md         ← Detailed explanation of all tools
├── PROFILING_QUICKSTART.md       ← This file
├── scripts/
│   ├── profile.sh                ← Linux/macOS profiling script
│   └── profile.ps1               ← Windows PowerShell script
├── benches/
│   └── hotspot_detection.rs      ← Benchmark workloads for profiling
└── profiling_results/            ← Output directory (created by script)
    ├── flamegraph_cpu_*.svg      ← CPU time distribution
    ├── criterion_report_*.txt    ← Statistical benchmarks
    ├── heaptrack_*.gz            ← Memory profiling (if available)
    └── PROFILING_REPORT_*.md     ← Summary report
```

---

## Troubleshooting

### ❌ "cargo flamegraph not found"

```bash
cargo install flamegraph
```

### ❌ "heaptrack not found"

**Windows**: Use WSL2, then:

```bash
sudo apt install heaptrack
```

### ❌ "flamegraph.svg is empty/blank"

- Benchmark might be too fast (< 1ms)
- Flamegraph requires > 100ms to generate useful output
- Try longer running benchmarks

### ❌ "Criterion says 'no changes'"

- First run establishes baseline
- Second run compares against baseline
- Make changes between runs to see comparison

---

## Next Steps

1. ✅ Run profiling: `.\scripts\profile.ps1 -Phase all`
2. ⏭️ Open flamegraph in browser
3. ⏭️ Identify top 3 hotspots
4. ⏭️ Document findings
5. ⏭️ Create optimization plan
6. ⏭️ Implement & re-profile

---

## Resources

- [Flamegraph Guide](https://www.brendangregg.com/flamegraphs.html)
- [Criterion.rs Docs](https://bheisler.github.io/criterion.rs/book/)
- [Heaptrack Wiki](https://github.com/KDE/heaptrack/wiki)
- [Tokio Console Docs](https://tokio.rs/tokio/tutorial/select#time-out)

---

**Ready to profile? Run**: `.\scripts\profile.ps1 -Phase all`

**Questions?** See `PROFILING_STRATEGY.md` for detailed explanations.

**Last Updated**: 2026-10-01
