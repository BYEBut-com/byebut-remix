# Phase 1 Mitigation Status — 2026-12-28 07:30 UYT

## ✅ Completed

### Step 1: Kill Non-Critical Sidecars
**Result**: Freed ~35% RAM (93.4% → 57.7%)

Sidecars killed:
- byebut-env-signals
- byebut-canonical-rotate  
- byebut-debate-gen
- byebut-debate-dispatch
- byebut-debt-triage
- byebut-etl-swarm
- byebut-improvement-auto-apply
- byebut-knowledge-harvest
- byebut-kaggle-token-refresh
- byebut-prediction-calibrate
- byebut-swarm-bench
- byebut-duo-loop
- byebut-capability-loop
- byebut-sidecar-l1 (monolito Blockchain L1)

**Critical services still online** ✅
- byebut-landing (58.5 MB)
- byebut-api (138 MB)
- byebut-autonomous-sidecar (104.9 MB)
- byebut-prediction-sidecar (179.3 MB)
- byebut-media-sidecar (3.8 MB)
- byebut-llm-sidecar (9.4 MB)
- byebut-sidecar-core (8.9 MB)
- byebut-game-dev-sidecar (6.1 MB)
- byebut-dev-gateway (29.8 MB)
- byebut-ws-server (2.2 MB)

### Step 2: Optimize Prediction Sidecar
**Result**: Applied memory-optimization settings

Settings applied:
- `BYEBUT_BATTERY_BATCH_SIZE` = 32 (from ~100)
- `BYEBUT_BATTERY_CACHE_TTL_SECS` = 600 (from 300)
- `BYEBUT_REPORT_CACHE_TTL_SECS` = 900 (from 300)
- `BYEBUT_PREDICTION_MAX_PARALLEL` = 2 (reduce embeddings parallelism)
- `BYEBUT_EMBED_BATCH_SIZE` = 8 (from 16)
- `BYEBUT_PROCESS_PRIORITY` = below_normal (confirmed)

Sidecar restarted successfully ✅

### Step 3: Node.js Version
**Status**: Already v24.18.0 (LTS modern) ✅

### Step 4: Regenerate Facts
**Result**: Fixed docs:verify gate

```
facts.json escrito: 47 dashboards, 40 admin, 0 services, 81 agents, 850 env vars, 154 missions
updated: docs/MANUALES/ARQUITECTURA.md
updated: docs/SOURCE_OF_TRUTH.md
updated: .harness/steering/tech-stack.md
```

---

## 🔄 In Progress / Pending

### E2E Tests
**Status**: Initial run timed out after 120s

Likely causes:
1. Playwright setup/compilation (first run is slow)
2. Landing compilation latency (1.7s responses observed)
3. Browser pool initialization

**Next action**: Run with `--debug` to see which test times out

---

## 📊 Current System State

| Metric | Value | Target |
|--------|-------|--------|
| Host RAM | 57.7% | <70% |
| Host CPU | 75% | <80% |
| Landing HTTP | ✅ 200 | 200 |
| API HTTP | ✅ 200 | 200 |
| Critical sidecars | 10/10 ✅ | 10/10 |
| Landing latency | 348-1706ms | <2000ms |
| Sidecars health | 10 up / 1 down | 11/11 up |

---

## ⚠️ Known Issues (Phase 1)

1. **byebut-sidecar-l1 is down** — monolito Blockchain L1 (27 reinicios, 85 MB)
   - Impact: Low for E2E (not critical path)
   - Mitigation: Can restart after E2E passes

2. **E2E suite timeout** — initial run slow
   - Likely: First-run compilation overhead
   - Action: Retry with `--debug`

3. **Wiring-gate: deuda de conexiones empeor** — session:check exit 1
   - Impact: Not blocking Phase 1 validation
   - Action: Run `npm run build-contract.mjs` if needed

---

## 🎯 Next Steps

### Immediate (Day 1)
1. ✅ Sidecars killed
2. ✅ Memory optimized
3. ✅ Docs regenerated
4. ⏳ **Retry E2E tests** with timeout increased (180s)

### Short-term (Day 2-3)
1. Load test critical verticales (Casino, ESG, Video)
2. Validate performance SLOs:
   - Landing p95: <1000ms
   - API p95: <500ms
   - Media uploads: <5s
3. Run dogfooding on Phase 1 verticales

### After E2E Passes
1. `./scripts/phase1-restore.ps1` to restart non-critical sidecars
2. Validate full stack health
3. Begin Phase 2 (integrations: LMS, SSO, BCU)

---

## 📝 Mitigation Scripts

| Script | Purpose |
|--------|---------|
| `scripts/phase1-mitigation.ps1` | Kill non-critical sidecars, free RAM |
| `scripts/phase1-reduce-memory.ps1` | Optimize prediction-sidecar settings |
| `scripts/phase1-restore.ps1` | Restart all sidecars (TODO: create) |

---

## ✅ Verification Checklist

- [x] RAM freed (93.4% → 57.7%)
- [x] Critical services online
- [x] Memory optimized
- [x] Facts regenerated
- [ ] E2E tests passing (p95 latency <2s)
- [ ] Load tests passing (k6, 10 concurrent users)
- [ ] Dogfooding report (Phase 1 verticales)

---

## 🔗 Related Docs

- `docs/PENDIENTES.md` — Full backlog
- `roadmap.md` — Phase 1-4 timeline
- `ecosystem.config.cjs` — PM2 configuration (sidecars)
- `.harness/facts.json` — System topology (auto-generated)
