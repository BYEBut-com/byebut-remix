# Rust Module Ownership Matrix

Generated 2026-11-06 (Ola 2.8). **Canonical** = crate in the Cargo workspace that compiles and receives fixes. **Legacy** = `rust-sidecar` monolith (excluded from workspace, does not compile in CI).

| Module | Copies found | Canonical owner | Action |
|---|---|---|---|
| `auth` | `rust-sidecar/src/modules/auth.rs` `rust-sidecar-core/src/modules/auth.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `blind_relay` | `rust-sidecar/src/modules/blind_relay.rs` `rust-sidecar-core/src/modules/blind_relay.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `common` | `rust-sidecar/src/modules/common.rs` `rust-sidecar-core/src/modules/common.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `drp_orchestrator` | `rust-sidecar/src/modules/drp_orchestrator.rs` `rust-sidecar-core/src/modules/drp_orchestrator.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `energy_discovery_v2` | `rust-sidecar/src/modules/energy_discovery_v2.rs` `rust-sidecar-core/src/modules/energy_discovery_v2.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `esg_reporting_engine` | `rust-sidecar/src/modules/esg_reporting_engine.rs` `rust-sidecar-core/src/modules/esg_reporting_engine.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `iaea_data_client` | `rust-sidecar/src/modules/iaea_data_client.rs` `rust-sidecar-core/src/modules/iaea_data_client.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `iaea_knowledge_scraper` | `rust-sidecar/src/modules/iaea_knowledge_scraper.rs` `rust-sidecar-core/src/modules/iaea_knowledge_scraper.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `investigation` | `rust-sidecar/src/modules/investigation.rs`| rust-sidecar (only copy) | Single copy - no action |
| `logging_engine` | `rust-sidecar/src/modules/logging_engine.rs` `rust-sidecar-core/src/modules/logging_engine.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `nuclear_common` | `rust-sidecar/src/modules/nuclear_common.rs` `rust-sidecar-core/src/modules/nuclear_common.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `nuclear_enhanced_climate_tracker` | `rust-sidecar/src/modules/nuclear_enhanced_climate_tracker.rs` `rust-sidecar-core/src/modules/nuclear_enhanced_climate_tracker.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `nuclear_material_science` | `rust-sidecar/src/modules/nuclear_material_science.rs` `rust-sidecar-core/src/modules/nuclear_material_science.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `nuclear_security_integration` | `rust-sidecar/src/modules/nuclear_security_integration.rs` `rust-sidecar-core/src/modules/nuclear_security_integration.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `nuclear_water_intelligence` | `rust-sidecar/src/modules/nuclear_water_intelligence.rs` `rust-sidecar-core/src/modules/nuclear_water_intelligence.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `orchestrator` | `rust-sidecar/src/modules/orchestrator.rs`| rust-sidecar (only copy) | Single copy - no action |
| `policy_validator` | `rust-sidecar/src/modules/policy_validator.rs` `rust-sidecar-core/src/modules/policy_validator.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `security_sentry` | `rust-sidecar/src/modules/security_sentry.rs` `rust-sidecar-core/src/modules/security_sentry.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `system_bridge` | `rust-sidecar/src/modules/system_bridge.rs` `rust-sidecar-core/src/modules/system_bridge.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `task_executor` | `rust-sidecar/src/modules/task_executor.rs`| rust-sidecar (only copy) | Single copy - no action |
| `telemetry` | `rust-sidecar/src/modules/telemetry.rs` `rust-sidecar-core/src/telemetry.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `test_generator` | `rust-sidecar/src/modules/test_generator.rs`| rust-sidecar (only copy) | Single copy - no action |
| `wellness_engine` | `rust-sidecar/src/modules/wellness_engine.rs` `rust-sidecar-core/src/modules/wellness_engine.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `xp_calculator` | `rust-sidecar/src/modules/xp_calculator.rs` `rust-sidecar-core/src/modules/xp_calculator.rs`| rust-sidecar-core | Deduplicate: keep rust-sidecar-core, mark legacy copy stale |
| `executor` | `rust-sidecar/src/modules/executor.rs`| rust-sidecar (only copy) | Single copy - no action |

## Dedup strategy

- **Do NOT delete the `rust-sidecar` copies yet**: the monolith's `mod.rs` files reference them internally, and the crate is legacy/excluded — deletion now adds churn without build benefit. The copies are stale by definition (core versions received the unwrap-eradication fixes; spot-check showed core copies are equal or larger).
- **Rule going forward**: fixes go to the canonical crate only. When `rust-sidecar` is finally decomposed/archived, its `src/modules/` duplicates get deleted wholesale.
- `investigation`, `orchestrator`, `task_executor`, `test_generator`, `executor` exist only in legacy form (+ autonomous-sidecar variants for investigation/orchestrator) — candidates for extraction into `rust-shared-modules` if still needed.
