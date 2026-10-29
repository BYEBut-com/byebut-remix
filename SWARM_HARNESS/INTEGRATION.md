# Integración — Swarm Harness dentro del sidecar

No agregues un 7º agente de producto. Envolvé el dispatch de los 6 que ya existen.

## Dónde vive

Copiá el crate a:

```
rust-sidecar/crates/swarm-harness/
```

En el `Cargo.toml` del workspace:

```toml
members = [
    # ... existentes
    "crates/swarm-harness",
]
```

En el crate del orchestrator:

```toml
swarm-harness = { path = "../swarm-harness" }
```

## Cambio mínimo en `SwarmOrchestrator`

Antes (concepto):

```rust
let decision = agent.decide(event);
if autonomy == Full { decision.execute(); }
store.push(decision);
```

Después:

```rust
use swarm_harness::{
    DispatchInput, GateDecision, SwarmAgent, SwarmHarness, TraceSink,
};

// campo del orchestrator
pub harness: SwarmHarness,

pub fn dispatch(&mut self, tenant: &str, agent: SwarmAgent, action: &str, meta: HashMap<String, Value>, corr: &str) {
    let input = DispatchInput {
        tenant_id: tenant.into(),
        correlation_id: corr.into(),
        agent: Some(agent),
        action: action.into(),
        meta,
        payload_bytes_len: 0,
        learning_delta: None,
        explanation: String::new(),
    };

    match self.harness.before_dispatch(input, &mut self.trace_sink) {
        GateDecision::Observe => { /* log only */ }
        GateDecision::RecordOnly => { /* AgentDecision { was_executed: false } */ }
        GateDecision::NeedsApproval => { /* pending_approval = true, TTL 60m */ }
        GateDecision::Execute => { /* acá sí llamás al agent + device command */ }
        GateDecision::Block { deviation } => {
            match swarm_harness::SwarmHarness::apply_correction(&deviation) {
                swarm_harness::Correction::RevertLearning => { /* LearningAgent.rollback() */ }
                swarm_harness::Correction::RejectEnvelope => { /* Relay reject */ }
                swarm_harness::Correction::StopAskHuman => { /* emit event to UI */ }
                _ => { /* drop */ }
            }
        }
    }
}
```

Default de autonomía para familias: **Shadow**. Full solo opt-in. El harness ya defaultéa Shadow si no seteaste nada.

## Sensores que ya corren (no los reimplementes en cada agent)

| Sensor        | Block cuando                                                     |
| ------------- | ---------------------------------------------------------------- |
| Autonomy      | Off intenta proponer/ejecutar                                    |
| Scope         | Sentiment quiere `pause`, Curfew quiere `adjust_threshold`, etc. |
| ZeroKnowledge | meta trae `payload` / `ciphertext` / `plaintext` / `child_name`  |
| EnvelopeSize  | bytes > max del agent (Relay max = 0 en meta de payload)         |
| RateLimit     | ≥ 60 dispatches/min por tenant                                   |
| LearningBound | delta > ±5%                                                      |
| PII           | explanation menciona raw fields                                  |
| Claim         | explanation dice “E2E completo” y similares                      |

Cada hit trae **cuándo** (unix ms), **dónde** (agent.action), **por qué** (string).

## Trace sink

`MemorySink` es para tests. En prod implementá `TraceSink` sobre lo que ya tenés:

`$SWARM_DATA_DIR/tenants/<tenant_id>/swarm_state.enc`

Partición por `tenant_id` obligatoria. El harness no mezcla tenants; tu sink tampoco.

## Benches (corrés en CI del sidecar)

```bash
cd crates/swarm-harness
cargo test
```

Invariantes:

- shadow nunca ejecuta
- off no tiene side-effect
- payload/ciphertext en Relay = block + RejectEnvelope
- action de otro agent = block
- learning ±20% = RevertLearning
- tenant A no ve traces de B
- assisted deja `pending_approval` y `was_executed=false`
- 3 loops del mismo correlation_id = StopAskHuman

Cuando estes invariantes se rompan, el producto está mintiendo. No bajes el bench.

## Device Agent (Python, production) y Node bridge

Ver `adapters/python/agent_harness.py` y `adapters/node/swarmHarness.ts`.

Mismo vocabulario (`gate`, `was_executed`, `correlation_id`). El device agent **no decide política**; ejecuta comandos que el swarm ya gateó. El adapter Python solo se niega a aplicar un comando sin `correlation_id` + `gate=execute`.

## Qué no hacer

- Un agent nuevo “HarnessAgent”. El harness no es un peer.
- Reintentar en automático una acción `Block`. Eso es el anti-loop.
- Subir a Full porque el LearningAgent “está confiado”.
- Loguear payload del Blind Relay “para debug”.
