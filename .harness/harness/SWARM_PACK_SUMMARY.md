# SWARM_HARNESS Pack — Resumen ejecutivo

**Conclusión**: ✅ Production-ready. Arquitectura sólida, listo para integrar.

---

## Lo que hace

**Gatekeep para agentes de decisión** (opuesto a Kiro que gatekeep coding):

```
event → before_dispatch() → sensors check (8 invariantes)
      → GateDecision (Observe|RecordOnly|NeedsApproval|Execute|Block)
      → si Block: Deviation + Correction (max 3 loops)
      → Trace cifrado per-tenant
```

Mismo contrato que Kiro: CONTRACT → IMPLEMENTER → REVIEWER → BENCH → DECISION.

Pero acá:

- Contract = `PolicyEnvelope` (runtime, en Rust)
- Implementer = los 6 agentes (Curfew, Sentiment, CO₂, Security, Learning, Relay)
- Reviewer = sensores + bench
- Bench = invariantes (cargo test)
- Decision = DecisionTrace

---

## Componentes principales

| Componente             | Ubicación      | Qué hace                                                                        | Estado             |
| ---------------------- | -------------- | ------------------------------------------------------------------------------- | ------------------ |
| **SwarmHarness**       | crate          | Orquesta before_dispatch() por tenant                                           | ✅ Completo        |
| **PolicyEnvelope**     | contract.rs    | Define qué cada agente puede hacer (actions, meta keys, forbiddens)             | ✅ Per-agent       |
| **run_sensors()**      | sensor.rs      | Chequea 8 invariantes (scope, ZK, rate, learning, PII, claims)                  | ✅ Determinísticos |
| **Deviation**          | deviation.rs   | Registra FAIL + Correction (Drop, RevertLearning, RejectEnvelope, StopAskHuman) | ✅ Max 3 loops     |
| **TraceSink**          | trace.rs       | Trait para guardar DecisionTrace (abstracto, multi-tenant)                      | ✅ Listo           |
| **DeviceAgentHarness** | Python adapter | Gate local: sin correlation_id + gate=execute → no aplica                       | ✅ Fail-safe       |
| **beforeProxy**        | Node adapter   | Bridge pre-flight: valida action + autonomy                                     | ✅ Lightweight     |

---

## Invariantes (benches cargo test)

```
✅ shadow_never_executes         — Shadow mode no toca nada (was_executed=false)
✅ off_never_proposes_side_effect— Off mode no permite side-effect
✅ zk_payload_blocked           — Meta "payload" → BLOCK (Relay ZK crítico)
✅ scope_foreign_action_blocked — Action fuera de allowed → BLOCK
✅ learning_clamp              — Delta > ±5% → BLOCK + RevertLearning
✅ tenant_partition             — Tenant A no ve traces de B
✅ assisted_parks               — Assisted → NeedsApproval (pending_approval)
✅ relay_rejects_ciphertext_key— Meta "ciphertext"/"plaintext" → BLOCK + RejectEnvelope
```

Cuando un invariante se rompe, el producto está mintiendo. No bajes el bench.

---

## Defaults (sensatos)

- **Autonomía para familias (GTM actual)**: `Shadow` (registra, no ejecuta)
- **Full**: Solo opt-in (requiere contrato explícito)
- **Rate limit**: 60 dispatches/min por tenant
- **Learning clamp**: ±5% delta máximo
- **Correction loops**: 3 (igual que Kiro)
- **Default autonomy default**: Shadow (fail-safe)

---

## Policies por agente (embutidas)

Cada agente tiene `allowed_actions` + `allowed_meta_keys` + `forbidden_meta_keys`:

| Agente        | Allowed actions                                    | Forbids                                        |
| ------------- | -------------------------------------------------- | ---------------------------------------------- |
| **Curfew**    | pause, resume, set_curfew, unlock, clear_all       | payload, child_name, raw_screen_time           |
| **Sentiment** | flag_mood, clear_flag                              | payload, child_name, raw_text                  |
| **CO₂**       | record_estimate, emit_badge                        | payload, child_name                            |
| **Security**  | raise_alert, clear_alert                           | payload, child_name, raw_url                   |
| **Learning**  | adjust_threshold, revert_threshold, weekly_summary | payload, child_name                            |
| **Relay**     | accept_envelope, reject_flood, reject_oversize     | payload, **ciphertext**, plaintext, child_name |

(Relay es el más estricto: NO meta con payload en absoluto. Blind relay = ZK.)

---

## Cableado esperado

### SwarmOrchestrator

```rust
// Antes: agent.decide().execute()
// Después:
match self.harness.before_dispatch(input, &mut sink) {
    GateDecision::Execute => { agent.decide().execute(); }
    GateDecision::RecordOnly => { /* shadow: registra pero no ejecuta */ }
    GateDecision::NeedsApproval => { /* pending_approval = true */ }
    GateDecision::Block { deviation } => { /* corrección */ }
    GateDecision::Observe => { /* log only */ }
}
```

### Python Device Agent

```python
harness = DeviceAgentHarness(trace_path)
ok, why = harness.before_apply(cmd)  # chequea correlation_id + gate
if ok:
    apply_command(cmd)  # side-effect
harness._write(trace)  # log siempre
```

### Node Bridge

```typescript
const decision = beforeProxy(cmd); // valida action + autonomy
if (decision.allowProxy) {
  proxyToSidecar(cmd); // ok, envía
} else {
  reject(decision.why); // bloqueado
}
```

---

## Archivos a copiar

```
SWARM_HARNESS/
├── crates/swarm-harness/          → rust-sidecar/crates/swarm-harness/
├── adapters/python/               → device-agent/adapters/python/
└── adapters/node/                 → rust-sidecar/adapters/node/ (o landing-next)

INTEGRATION.md, README.md           → .kiro/harness/ (referencia + docs)
```

---

## Cambios en archivos existentes

1. **rust-sidecar/Cargo.toml**:

   ```toml
   members = ["crates/swarm", "crates/swarm-harness"]
   ```

2. **rust-sidecar/crates/swarm/Cargo.toml**:

   ```toml
   swarm-harness = { path = "../swarm-harness" }
   ```

3. **rust-sidecar/crates/swarm/src/orchestrator.rs**:
   - Importar `swarm_harness::*`
   - En dispatch: `before_dispatch()` antes de execute

4. **device-agent/** (cuando exista):
   - Usar `DeviceAgentHarness` en apply-loop

---

## Verificación pre-integración

- [ ] `cargo test -p swarm-harness` pasa (8/8 invariantes)
- [ ] Clippy limpio
- [ ] PolicyEnvelope coverage: 6 agentes
- [ ] Python syntax válida
- [ ] Node TypeScript compila
- [ ] Docs (README + INTEGRATION.md) son claras

---

## Próximos pasos

1. **Copiar crate a rust-sidecar/crates/**
2. **Updatear Cargo.toml** (workspace + dependencies)
3. **Hookear en SwarmOrchestrator.dispatch()**
4. **Implementar TraceSink** para tu store (multi-tenant)
5. **Adaptar Device Agent Python** cuando exista
6. **CI test** en GitHub Actions (futura)

---

_Pack es solid. Integration es straightforward. Ningún blocker técnico._
