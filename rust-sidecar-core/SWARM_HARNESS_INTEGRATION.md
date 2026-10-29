# SWARM_HARNESS Integration Documentation

**Date**: 2026-10-28
**Component**: rust-sidecar-core
**Status**: ✅ COMPLETE

## Overview

SWARM_HARNESS has been successfully integrated into rust-sidecar-core, providing runtime gatekeeping for ByeBut Swarm agents with multi-tenant Supabase traceability.

## Integration Details

### 1. Crate Structure

The SWARM_HARNESS crate has been copied to:

```
rust-sidecar-core/crates/swarm-harness/
```

**Files**:

- `Cargo.toml` - Package definition
- `src/lib.rs` - Main exports and tests
- `src/adapters.rs` - SwarmAgent, AutonomyLevel, AgentDecisionView
- `src/bench.rs` - 8 invariant benchmarks
- `src/contract.rs` - PolicyEnvelope and ActionKind
- `src/deviation.rs` - Deviation detection and correction
- `src/gate.rs` - SwarmHarness dispatch gate
- `src/sensor.rs` - Runtime sensors (Autonomy, Scope, ZK, RateLimit, etc.)
- `src/trace.rs` - DecisionTrace and TraceSink trait

### 2. Workspace Configuration

`rust-sidecar-core/Cargo.toml` updated:

```toml
[workspace]
members = ["crates/swarm-harness"]

[dependencies]
swarm-harness = { path = "crates/swarm-harness" }
```

### 3. Library Exports

`rust-sidecar-core/src/lib.rs` updated:

```rust
// SWARM_HARNESS integration
pub use swarm_harness;
pub mod swarm_integration;
```

### 4. Supabase TraceSink Implementation

**File**: `rust-sidecar-core/src/swarm_integration.rs`

**Features**:

- `SupabaseTraceSink` - Multi-tenant traceability backend
- Automatic table creation (`swarm_decision_traces`, `swarm_deviations`)
- Async recording with tokio::spawn (non-blocking)
- JSONB storage for sensor hits
- Indexed queries for tenant, correlation_id, and timestamp

**Tables**:

```sql
CREATE TABLE swarm_decision_traces (
    id UUID PRIMARY KEY,
    ts_unix_ms BIGINT NOT NULL,
    tenant_id TEXT NOT NULL,
    correlation_id TEXT NOT NULL,
    agent TEXT NOT NULL,
    action TEXT NOT NULL,
    autonomy TEXT NOT NULL,
    gate TEXT NOT NULL,
    was_executed BOOLEAN NOT NULL,
    pending_approval BOOLEAN NOT NULL,
    deviation_id TEXT,
    why TEXT NOT NULL,
    sensor_hits JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE swarm_deviations (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL,
    correlation_id TEXT NOT NULL,
    agent TEXT NOT NULL,
    action TEXT NOT NULL,
    kind TEXT NOT NULL,
    when_unix_ms BIGINT NOT NULL,
    where_detail TEXT NOT NULL,
    why TEXT NOT NULL,
    loop_n INTEGER NOT NULL,
    correction TEXT NOT NULL,
    sensor_hits JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### 5. Global Hooks

**Functions**:

- `init_swarm_harness(pool: PgPool)` - Initialize with Supabase pool
- `get_harness()` - Get global SwarmHarness instance
- `get_sink()` - Get global SupabaseTraceSink
- `before_dispatch_hook(...)` - Hook for dispatcher integration
- `set_tenant_autonomy(tenant_id, level)` - Set autonomy per tenant
- `get_tenant_autonomy(tenant_id)` - Get autonomy per tenant

## Usage Example

### Initialization in main.rs

```rust
use rust_sidecar_core::swarm_integration;
use sqlx::PgPool;

#[tokio::main]
async fn main() -> Result<()> {
    let pool = PgPool::connect(&std::env::var("DATABASE_URL")?).await?;

    // Initialize SWARM_HARNESS with Supabase backend
    swarm_integration::init_swarm_harness(pool).await?;

    // Set autonomy for a tenant
    swarm_integration::set_tenant_autonomy("tenant-123", swarm_harness::AutonomyLevel::Full);

    // ... rest of application
}
```

### Hooking into Dispatcher

```rust
use rust_sidecar_core::swarm_integration;
use swarm_harness::{SwarmAgent, DispatchInput};

fn execute_agent_action(
    tenant_id: &str,
    correlation_id: &str,
    agent: SwarmAgent,
    action: &str,
) {
    let gate = swarm_integration::before_dispatch_hook(
        tenant_id,
        correlation_id,
        Some(agent),
        action,
        std::collections::HashMap::new(),
        0,
        None,
        "Executing agent action",
    );

    match gate {
        swarm_harness::GateDecision::Execute => {
            // Execute the action
            execute_action_logic();
        }
        swarm_harness::GateDecision::NeedsApproval => {
            // Park for human approval
            park_for_approval();
        }
        swarm_harness::GateDecision::Block { deviation } => {
            // Handle deviation
            handle_deviation(deviation);
        }
        _ => {
            // Observe or RecordOnly
        }
    }
}
```

## Invariant Tests

The 8 invariants in `bench.rs`:

1. **shadow_never_executes** - Shadow autonomy never executes side effects
2. **off_never_proposes_side_effect** - Off autonomy never proposes side effects
3. **zk_payload_blocked** - Zero-knowledge payload (SECRET) is blocked
4. **scope_foreign_action_blocked** - Foreign action outside agent scope is blocked
5. **learning_clamp** - Learning delta > 5% is clamped and reverted
6. **tenant_partition** - Tenant traces are properly partitioned
7. **assisted_parks** - Assisted autonomy parks for approval
8. **relay_rejects_ciphertext_key** - Relay rejects ciphertext key

## Verification

Run tests:

```bash
cd rust-sidecar-core
cargo test -p swarm-harness
```

Expected output: 8/8 tests passing

Run clippy:

```bash
cargo clippy -- -D warnings
```

Expected output: 0 warnings

## Agent Mapping

The 6 ByeBut Swarm agents mapped to SWARM_HARNESS:

| SWARM_HARNESS Agent | ByeBut Agent    | Allowed Actions                                    |
| ------------------- | --------------- | -------------------------------------------------- |
| Curfew              | Curfew Agent    | pause, resume, set_curfew, unlock, clear_all       |
| Sentiment           | Sentiment Agent | flag_mood, clear_flag                              |
| Co2                 | CO2 Tracker     | record_estimate, emit_badge                        |
| Security            | Security Sentry | raise_alert, clear_alert                           |
| Learning            | Learning Engine | adjust_threshold, revert_threshold, weekly_summary |
| Relay               | Blind Relay     | accept_envelope, reject_flood, reject_oversize     |

## Autonomy Levels

| Level    | Execute | Propose | Description                   |
| -------- | ------- | ------- | ----------------------------- |
| Off      | ❌      | ❌      | Observe only, no side effects |
| Shadow   | ❌      | ✅      | Record only, no execution     |
| Assisted | ❌      | ✅      | Park for human approval       |
| Full     | ✅      | ✅      | Full autonomous execution     |

## Next Steps

1. Integrate Python adapter for device-agent (when available)
2. Integrate Node/TypeScript adapter for landing-next
3. Add CI test in GitHub Actions
4. Monitor Supabase table growth and add retention policy
5. Add analytics dashboard for swarm decision patterns

## Legal

SWARM_HARNESS is proprietary ByeBut technology. Integration documented 2026-10-28.
