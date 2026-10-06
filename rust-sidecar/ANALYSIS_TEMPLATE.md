# 📊 Profiling Analysis Template

**Use this template to document hotspot findings after profiling completes**

---

## Part 1: CPU Hotspots (from Flamegraph)

### Top Hotspot #1

**Function**: [Function name from flamegraph]  
**File**: [File path]  
**Line**: [Line number]  
**CPU Time**: [X%]  
**Call Stack Depth**: [N levels]

**Analysis**:

- [ ] Lock contention (RwLock/Mutex)?
- [ ] Allocations (Vec/String)?
- [ ] Iteration/loops?
- [ ] Unexpected recursion?

**Root Cause Theory**:
[Describe what's causing the high CPU time]

**Optimization Ideas**:

1. [Idea 1]
2. [Idea 2]
3. [Idea 3]

---

### Top Hotspot #2

**Function**: [Function name]  
**File**: [File path]  
**Line**: [Line number]  
**CPU Time**: [X%]

[Repeat analysis format above]

---

### Top Hotspot #3

**Function**: [Function name]  
**File**: [File path]  
**Line**: [Line number]  
**CPU Time**: [X%]

[Repeat analysis format above]

---

## Part 2: Memory Hotspots (from Heaptrack/Criterion)

### Allocation Hotspot #1

**Type**: [Vec/String/HashMap/etc]  
**Frequency**: [# of allocations]  
**Size**: [Total memory allocated]  
**Location**: [Function/file]

**Analysis**:

- Is this allocation necessary?
- Can we reduce frequency?
- Can we pre-allocate?
- Can we reuse instead of clone?

---

## Part 3: Async Overhead (from Tokio Console)

### Task Metrics

- **Max Active Tasks**: [Number]
- **Average Latency**: [Time]
- **Waker Contention**: [Y/N]

### Analysis

- Are tasks spawning efficiently?
- Is there task explosion?
- Any deadlocks?

---

## Part 4: Benchmark Results Summary

| Workload               | Time | Status      | Notes   |
| ---------------------- | ---- | ----------- | ------- |
| prediction_engine_1000 | [ns] | [PASS/SLOW] | [Notes] |
| carbon_tracking_1000   | [ns] | [PASS/SLOW] | [Notes] |
| market_analysis_500    | [ns] | [PASS/SLOW] | [Notes] |
| async_task_spawn_1000  | [ns] | [PASS/SLOW] | [Notes] |
| llm_streaming_1000     | [ns] | [PASS/SLOW] | [Notes] |

---

## Part 5: Optimization Prioritization

### Priority 1: Highest Impact, Lowest Effort

- [ ] **Change**: [Specific optimization]
- [ ] **Expected Benefit**: [X% improvement]
- [ ] **Effort**: [1-10 hours]
- [ ] **Risk**: [Low/Medium/High]

### Priority 2: High Impact, Medium Effort

- [ ] **Change**: [Specific optimization]
- [ ] **Expected Benefit**: [X% improvement]
- [ ] **Effort**: [1-10 hours]
- [ ] **Risk**: [Low/Medium/High]

### Priority 3: Medium Impact, Low Effort

- [ ] **Change**: [Specific optimization]
- [ ] **Expected Benefit**: [X% improvement]
- [ ] **Effort**: [1-10 hours]
- [ ] **Risk**: [Low/Medium/High]

---

## Part 6: Implementation Plan

### Step 1: [Optimization #1]

```
File: [path]
Line: [number]
Change: [Before code]
To: [After code]
Validation: [How to test]
```

### Step 2: [Optimization #2]

[Repeat format above]

### Step 3: [Optimization #3]

[Repeat format above]

---

## Part 7: Expected Improvements

### Pre-Optimization Baseline

```
prediction_engine_1000: [time]
carbon_tracking_1000: [time]
market_analysis_500: [time]
async_task_spawn_1000: [time]
llm_streaming_1000: [time]
AVERAGE: [time]
```

### Expected Post-Optimization

```
prediction_engine_1000: [expected time]
carbon_tracking_1000: [expected time]
market_analysis_500: [expected time]
async_task_spawn_1000: [expected time]
llm_streaming_1000: [expected time]
AVERAGE: [expected improvement %]
```

### Validation Checklist

- [ ] Code compiles without warnings
- [ ] All tests pass
- [ ] Benchmarks show improvement
- [ ] No regressions in other modules
- [ ] Memory usage stable

---

## Part 8: Re-Profiling Results

### Flamegraph Comparison

| Function | Before | After | Improvement |
| -------- | ------ | ----- | ----------- |
| [Func 1] | [%]    | [%]   | [%]         |
| [Func 2] | [%]    | [%]   | [%]         |
| [Func 3] | [%]    | [%]   | [%]         |

### Criterion Comparison

| Workload | Before | After | % Improvement |
| -------- | ------ | ----- | ------------- |
| [Load 1] | [ns]   | [ns]  | [%]           |
| [Load 2] | [ns]   | [ns]  | [%]           |
| [Load 3] | [ns]   | [ns]  | [%]           |

### Memory Comparison

| Metric          | Before | After  | Improvement |
| --------------- | ------ | ------ | ----------- |
| Peak Heap       | [MB]   | [MB]   | [%]         |
| Total Allocs    | [N]    | [N]    | [%]         |
| Allocation Rate | [/sec] | [/sec] | [%]         |

---

## Part 9: Learnings & Documentation

### What We Learned

1. [Learning 1]
2. [Learning 2]
3. [Learning 3]

### Code Changes to Document

- [ ] Update `ARCHITECTURE.md`
- [ ] Add comments to optimized functions
- [ ] Create ticket for follow-up optimizations
- [ ] Update team wiki

### Future Optimization Opportunities

- [Opportunity 1]
- [Opportunity 2]
- [Opportunity 3]

---

## Part 10: Final Summary

**Total Improvement**: [X% across all workloads]  
**Effort Spent**: [Y hours]  
**ROI**: [Benefit / Effort ratio]  
**Recommendation**: [Continue / Plateau / Another cycle]

**Next Steps**:

1. [ ] Document changes
2. [ ] Code review with team
3. [ ] Deploy to staging
4. [ ] Monitor in production
5. [ ] Plan next optimization cycle

---

**Profiling Date**: [Date]  
**Analyzer**: [Name]  
**Review Date**: [TBD]
