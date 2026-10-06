# 🔥 Flamegraph Reading Guide - Quick Reference

**What You'll See When It Opens**: An interactive SVG showing where your CPU time is spent.

---

## Visual Elements

### Width = Time Spent

```
[                    Function A (30%)                    ]
 [      Function B (10%)      ] [Function C (20%)]
  [Func D (5%)]
```

- **Wide box** = Function consumed a lot of CPU
- **Narrow box** = Function was quick
- **Very small** = Negligible time

### Height = Call Stack Depth

```
User-facing UI
    ↓
Web Handler
    ↓
Business Logic
    ↓
Database Query  ← Height = 4 levels
```

- **Deep stacks** (>10 levels) = Potential call overhead
- **Shallow stacks** (2-3 levels) = Direct computation

---

## What to Look For (Hotspots)

### 🔴 RED FLAGS - HIGH PRIORITY

#### 1. Functions > 5% Width

```
If you see a box taking up >5% of the flamegraph width,
it's a hotspot. Example: RwLock::write() taking 12% → OPTIMIZE THIS
```

**Action**: Click on it, note the function name + file + line number.

#### 2. Lock Contention Patterns

Look for these in the flamegraph:

- `RwLock::write()`
- `RwLock::read()`
- `Mutex::lock()`
- `parking_lot::Mutex`

**If seen > 5%**: This is likely your biggest bottleneck.

**Example**:

```
prediction_engine [████████████████] 12% ← TOO HIGH
  → RwLock::write() [██] 8% ← MAIN CAUSE
    → insert() [█] 2%
    → calculation() [████] 4%
```

#### 3. Allocation Patterns

Look for:

- `alloc::vec::Vec::push()`
- `alloc::string::String::from()`
- `alloc::collections::HashMap::insert()`

**If seen > 3%**: You're allocating too much.

#### 4. Iteration Chains

Look for repeated patterns:

- `.filter()`
- `.map()`
- `.collect()`

**If a chain > 5%**: Consider optimizing the chain.

---

## How to Interact

### Click to Zoom

```
[Entire Flamegraph]
    ↓ Click on a function
[That Function + Children Only]
    ↓ Click again to drill deeper
[More Details]
```

### Search

- **Ctrl+F** (browser search) to find specific function
- Example: Search "RwLock" to find all lock operations

### Reset View

- **Double-click** to zoom out
- Or click "Reset zoom" button

### Copy Function Name

- **Right-click** → Copy link
- Gives you exact function signature

---

## Top Hotspots to Expect (Rust Sidecar)

Based on our simulation workloads, expect to see:

### 1. PredictionEngine

**Expected**: `RwLock::write()` high (8-15%)

```
prediction_engine_1000_ops
  ├─ RwLock::write() [████████] 12%  ← HOTSPOT
  ├─ insert() [██] 3%
  └─ calculation() [████] 5%
```

**Analysis**: Lock held during calculations = contention.

### 2. Co2Tracker

**Expected**: `Vec::push()` moderate (3-8%)

```
carbon_tracking_1000_events
  ├─ Vec::push() [█████] 5%  ← ALLOCATIONS
  ├─ calculate_carbon() [██████] 8%
  └─ loop iteration [██] 2%
```

**Analysis**: Vec growing in loop = reallocation overhead.

### 3. MarketResearchEngine

**Expected**: `String::from()` visible (2-6%)

```
market_analysis_500
  ├─ filter() [████] 4%
  ├─ map() [█████] 5%  ← STRING ALLOCATION
  │   └─ String::from() [███] 3%
  └─ collect() [████] 4%
```

**Analysis**: Chain creating too many strings.

### 4. SubagentOrchestrator

**Expected**: `spawn()` overhead (2-5%)

```
async_task_spawn_1000
  ├─ tokio::spawn() [███] 3%  ← SPAWN OVERHEAD
  ├─ context_switch [██] 2%
  └─ work() [██████] 6%
```

**Analysis**: Task spawn itself is small, but counts.

### 5. LLMClient

**Expected**: `Vec::from_iter()` for chunking (2-4%)

```
llm_streaming_1000
  ├─ chars() [████] 4%  ← CHAR COLLECTION
  ├─ chunks() [██] 2%
  └─ collect() [███] 3%
```

**Analysis**: Converting string to char Vec is expensive.

---

## Decision Tree: Is It a Real Hotspot?

```
Does function take > 5% width?
├─ YES → Is it system/stdlib? (malloc, memcpy, etc.)
│   ├─ YES → Probably not optimizable, ignore
│   └─ NO → HOTSPOT FOUND! ← Optimize this
└─ NO → Skip (< 5% = not worth optimizing)

Does function take > 2% width AND is frequent?
├─ YES → Small but called many times
│   └─ Consider batch operations or caching
└─ NO → Probably fine
```

---

## Common False Positives

### These are OK (Don't Optimize):

- `libc::malloc()` - Memory allocator (outside your control)
- `libc::memcpy()` - Memory copying (necessary)
- `core::fmt::write()` - String formatting (usually necessary)
- `pthread_mutex_lock()` - OS scheduler (outside your control)

### These ARE Optimizable:

- `alloc::vec::Vec::push()` in YOUR code
- `RwLock::write()` in YOUR code
- `String::from()` in YOUR code
- `HashMap::insert()` in YOUR code

---

## Quick Analysis Checklist

When you open the flamegraph:

- [ ] Is there a function > 10%? → Investigate immediately
- [ ] Are there 2-3 functions > 5%? → These are your targets
- [ ] Is there deep recursion (>15 levels)? → Consider flattening
- [ ] Are strings being created in loops? → Pre-compute or cache
- [ ] Are locks held during work? → Move work outside lock
- [ ] Is Vec growing in a loop? → Use `with_capacity()`
- [ ] Is memory spike visible? → Look for spike location

---

## Example Analysis (What To Write)

```markdown
### Top Hotspot #1: RwLock::write() in PredictionEngine

**Location**: rust-sidecar/src/modules/prediction_engine.rs:150
**CPU Time**: 12% of total
**Call Stack**:
prediction_engine_1000_ops
→ RwLock::write()
→ insert()
→ expensive_calculation()

**Analysis**:
Lock is held during expensive_calculation(), causing contention.
Only 20% of time is in insert(), 80% is in expensive_calculation().

**Optimization Idea**:
Move calculation OUTSIDE the lock:

1. Calculate result without lock
2. Lock only for insert()

**Expected Improvement**: 10-15% (because expensive_calculation will run in parallel)
```

---

## After You Identify Hotspots

1. **Document** in `ANALYSIS_TEMPLATE.md`
2. **Locate** exact line in source code
3. **Read** the code to understand what it's doing
4. **Hypothesize** why it's slow
5. **Design** the fix (don't code yet, just plan)
6. **Estimate** the improvement
7. **Implement** (small, focused changes)
8. **Re-profile** to validate

---

## Pro Tips

### Tip 1: Look for Patterns

```
If you see:
prediction_engine → RwLock → insert
prediction_engine → RwLock → insert
prediction_engine → RwLock → insert  ← Repeated pattern

This suggests: Lock contention from repeated operations.
```

### Tip 2: Call Graph Depth Matters

```
Short path: prediction_engine → insert (2 levels) = Good
Long path: prediction_engine → utility → helper → lock → insert (5+ levels) = Bad
```

### Tip 3: Function Names Are Clues

```
"expensive_calculation" in a hotspot = Name suggests it's slow
"acquire_lock" in a hotspot = Lock overhead is real
"allocate" in a hotspot = Memory pressure
```

---

## When Stuck

**"I can't find any clear hotspot"**:

- Total time might be distributed (no single culprit)
- Look for functions > 2% that appear multiple times
- Check if it's I/O bound (disk/network) not CPU bound

**"Everything looks fine but it's slow"**:

- Flamegraph might be showing a different bottleneck
- Run `heaptrack` for memory analysis
- Run `tokio-console` for async analysis
- The true bottleneck might not be in the CPU

**"Hotspot is in stdlib/third-party library"**:

- Can't optimize it directly
- Look for how YOU'RE using it
- Example: If `Vec::push` is high, pre-allocate instead

---

## Quick Reference: What to Click

When you open flamegraph, click on:

1. **Widest box** → Usually main workload
2. **Unexpected deep stacks** → Click to see what's happening
3. **Function you recognize as "slow"** → Search with Ctrl+F
4. **Repeated patterns** → Click to zoom in
5. **Anything in RwLock/Mutex** → Check if it's contention

---

**Ready to analyze? Open the flamegraph and look for width > 5%! 🔥**
