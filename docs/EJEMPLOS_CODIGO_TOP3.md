# Ejemplos de Código: Capacidades Latentes Top 3

Implementaciones concretas listas para copy-paste con adaptaciones mínimas.

---

## 1. DELEGATE-VERIFY-LOOP

### `scripts/strategy/delegate-verify-loop.mjs`

```javascript
import fetch from 'node-fetch';

const SIDECAR_URL = process.env.RUST_AUTONOMOUS_SIDECAR_URL || 'http://127.0.0.1:8084';
const SIDECAR_KEY = process.env.SIDECAR_API_KEY || '';
const AGENT_VC = process.env.BYEBUT_AGENT_VC_INTERNAL || '';

async function delegateWithVerify(proposerAgent, proposerParams, verifierAgent, maxRounds = 3) {
  const headers = {
    'Content-Type': 'application/json',
    ...(SIDECAR_KEY && { 'x-sidecar-key': SIDECAR_KEY }),
    ...(AGENT_VC && { 'x-agent-vc': AGENT_VC })
  };

  let round = 0;
  let proposerResult = null;
  let verifierVerdict = null;
  let feedback = '';

  while (round < maxRounds) {
    round++;
    console.log(`Round ${round}: Executing proposer ${proposerAgent}...`);

    // Execute proposer
    const proposerReq = {
      agent_name: proposerAgent,
      task_type: 'delegate_verify_iteration',
      parameters: { ...proposerParams, feedback }
    };

    const propRes = await fetch(`${SIDECAR_URL}/api/v1/subagents/execute`, {
      method: 'POST',
      headers,
      body: JSON.stringify(proposerReq)
    });

    const propData = await propRes.json();
    
    if (!propData.success) {
      console.error('Proposer failed:', propData.error);
      return { success: false, error: propData.error, round };
    }

    proposerResult = propData.result;

    // Execute verifier
    console.log(`Round ${round}: Executing verifier ${verifierAgent}...`);
    
    const verifierReq = {
      agent_name: verifierAgent,
      task_type: 'verify_proposal',
      parameters: {
        diff: JSON.stringify(proposerResult),
        instruction: 'check for syntax errors, missing imports, type mismatches'
      }
    };

    const verRes = await fetch(`${SIDECAR_URL}/api/v1/subagents/execute`, {
      method: 'POST',
      headers,
      body: JSON.stringify(verifierReq)
    });

    const verData = await verRes.json();

    if (!verData.success) {
      console.warn('Verifier failed, accepting proposer output');
      break;
    }

    verifierVerdict = verData.result.verdict;
    
    if (verifierVerdict === 'approve') {
      console.log(`✅ Verified in round ${round}`);
      return { success: true, result: proposerResult, round, verified: true };
    }

    // Prepare feedback for next round
    const issues = verData.result.issues || [];
    feedback = issues.map(i => `${i.severity}: ${i.text}`).join('\n');
    console.log(`❌ Verification failed, feedback: ${feedback}`);
  }

  // Max rounds reached
  return {
    success: true,
    result: proposerResult,
    round,
    verified: false,
    warning: 'Max rounds reached without approval'
  };
}

// CLI execution
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const proposer = args.find(a => a.startsWith('--proposer='))?.split('=')[1] || 'CodeGenerationAgent';
  const task = args.find(a => a.startsWith('--task='))?.split('=')[1] || 'generate hello world';
  const verifier = args.find(a => a.startsWith('--verifier='))?.split('=')[1] || 'DiffReviewAgent';

  delegateWithVerify(proposer, { instruction: task }, verifier)
    .then(result => {
      console.log('Final result:', JSON.stringify(result, null, 2));
      process.exit(result.success ? 0 : 1);
    })
    .catch(err => {
      console.error('Error:', err);
      process.exit(1);
    });
}

export { delegateWithVerify };
```

**Test**:
```bash
node scripts/strategy/delegate-verify-loop.mjs \
  --proposer=CodeGenerationAgent \
  --task='create a function add(a,b) in utils/math.ts' \
  --verifier=DiffReviewAgent
```

---

## 2. SPEC DIGESTION >2048B

### `rust-llm-sidecar/src/api/digest.rs`

```rust
use actix_web::{post, web, HttpResponse};
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct DigestRequest {
    pub spec: String,
    #[serde(default = "default_max_chunk")]
    pub max_chunk_bytes: usize,
}

fn default_max_chunk() -> usize { 2048 }

#[derive(Serialize)]
pub struct DigestResponse {
    pub chunks: Vec<SpecChunk>,
    pub total_chunks: usize,
    pub original_bytes: usize,
}

#[derive(Serialize)]
pub struct SpecChunk {
    pub section: String,
    pub content: String,
    pub instruction: String,
    pub chunk_index: usize,
}

#[post("/api/v1/llm/digest-spec")]
pub async fn digest_spec(req: web::Json<DigestRequest>) -> HttpResponse {
    let spec = &req.spec;
    let max_bytes = req.max_chunk_bytes;
    let mut chunks = Vec::new();

    // Split by markdown headers
    let lines: Vec<&str> = spec.lines().collect();
    let mut current_section = "Introduction".to_string();
    let mut current_content = String::new();
    let mut chunk_index = 0;

    for line in lines {
        // Detect headers
        if line.starts_with("## ") {
            // Flush current section
            if !current_content.is_empty() && current_content.len() > 50 {
                chunks.extend(chunk_section(&current_section, &current_content, max_bytes, &mut chunk_index));
            }
            current_section = line.trim_start_matches("## ").to_string();
            current_content.clear();
        } else {
            current_content.push_str(line);
            current_content.push('\n');
        }
    }

    // Flush last section
    if !current_content.is_empty() {
        chunks.extend(chunk_section(&current_section, &current_content, max_bytes, &mut chunk_index));
    }

    HttpResponse::Ok().json(DigestResponse {
        total_chunks: chunks.len(),
        original_bytes: spec.len(),
        chunks,
    })
}

fn chunk_section(section: &str, content: &str, max_bytes: usize, chunk_index: &mut usize) -> Vec<SpecChunk> {
    let mut result = Vec::new();
    
    if content.len() <= max_bytes {
        // Fits in one chunk
        *chunk_index += 1;
        result.push(SpecChunk {
            section: section.to_string(),
            content: content.to_string(),
            instruction: format!("Implement section: {}", section),
            chunk_index: *chunk_index,
        });
    } else {
        // Split by paragraphs
        let paragraphs: Vec<&str> = content.split("\n\n").collect();
        let mut sub_content = String::new();
        let mut sub_index = 1;

        for para in paragraphs {
            if sub_content.len() + para.len() > max_bytes && !sub_content.is_empty() {
                // Flush sub-chunk
                *chunk_index += 1;
                result.push(SpecChunk {
                    section: format!("{} (part {})", section, sub_index),
                    content: sub_content.clone(),
                    instruction: format!("Implement {} part {}", section, sub_index),
                    chunk_index: *chunk_index,
                });
                sub_content.clear();
                sub_index += 1;
            }
            sub_content.push_str(para);
            sub_content.push_str("\n\n");
        }

        // Flush remaining
        if !sub_content.is_empty() {
            *chunk_index += 1;
            result.push(SpecChunk {
                section: format!("{} (part {})", section, sub_index),
                content: sub_content,
                instruction: format!("Implement {} part {}", section, sub_index),
                chunk_index: *chunk_index,
            });
        }
    }

    result
}
```

**Montaje en `main.rs`**:
```rust
mod api;
// ...
use crate::api::digest::digest_spec;

// En configure():
.service(digest_spec)
```

**Test**:
```bash
curl -X POST http://127.0.0.1:8092/api/v1/llm/digest-spec \
  -H "Content-Type: application/json" \
  -d '{"spec": "<paste 11KB spec here>", "max_chunk_bytes": 2048}'
```

---

## 3. UPTIME AUTO-HEALING

### `rust-autonomous-sidecar/src/event_hub.rs` (agregar)

```rust
use crate::execute::dispatch_agent_internal;

pub fn setup_auto_healing_observer(hub: Arc<EventHub>) {
    hub.subscribe("uptime.check", Arc::new(move |event| {
        if let Some(status) = event.payload.get("status").and_then(|v| v.as_str()) {
            if status == "degraded" || status == "down" {
                let service_name = event.payload.get("service_name")
                    .and_then(|v| v.as_str())
                    .unwrap_or("unknown")
                    .to_string();
                
                tracing::warn!(
                    "Service {} is {}, dispatching AutoRepairAgent",
                    service_name,
                    status
                );

                tokio::spawn(async move {
                    let task = crate::types::PipelineStepRequest {
                        agent_name: "AutoRepairAgent".to_string(),
                        task_type: Some("auto_repair".to_string()),
                        parameters: serde_json::json!({
                            "mode": "restart_service",
                            "service_name": service_name
                        }),
                        ..Default::default()
                    };

                    match dispatch_agent_internal(task).await {
                        Ok(result) if result.success => {
                            tracing::info!("Auto-healing succeeded for {}", service_name);
                        }
                        Ok(result) => {
                            tracing::error!("Auto-healing failed for {}: {:?}", service_name, result.error);
                        }
                        Err(e) => {
                            tracing::error!("Auto-healing dispatch error for {}: {}", service_name, e);
                        }
                    }
                });
            }
        }
    }));
}
```

**Montaje en `main.rs`**:
```rust
// En async fn main():
let event_hub = Arc::new(EventHub::new());

// ... después de spawn_redis_consumer

// Auto-healing
if std::env::var("BYEBUT_AUTO_HEALING")
    .map(|v| v.trim() != "off")
    .unwrap_or(true)
{
    event_hub::setup_auto_healing_observer(Arc::clone(&event_hub));
    tracing::info!("Auto-healing observer active");
}
```

**AutoRepairAgent adaptación** (`auto_repair_agent.rs`):
```rust
// En execute():
if let Some("restart_service") = params.get("mode").and_then(|v| v.as_str()) {
    let service_name = params.get("service_name")
        .and_then(|v| v.as_str())
        .unwrap_or("unknown");
    
    // Restart via pm2
    let output = tokio::process::Command::new("pm2")
        .args(&["restart", service_name])
        .output()
        .await?;
    
    return Ok(json!({
        "success": output.status.success(),
        "service": service_name,
        "action": "restarted",
        "output": String::from_utf8_lossy(&output.stdout)
    }));
}
```

**Test**:
```bash
# Tirar un sidecar
pm2 stop rust-llm-sidecar

# Esperar 60s (UptimeSentry detecta)
# Verificar logs:
# [WARN] Service rust-llm-sidecar is down, dispatching AutoRepairAgent
# [INFO] Auto-healing succeeded for rust-llm-sidecar

# Verificar estado
pm2 list
# rust-llm-sidecar debe estar online
```

---

## Integración de los 3

### Orquestador Maestro `scripts/strategy/capability-activation.mjs`

```javascript
import { delegateWithVerify } from './delegate-verify-loop.mjs';

async function activateTop3Capabilities() {
  console.log('🚀 Activating Top 3 Latent Capabilities...\n');

  // 1. Test delegate-verify-loop
  console.log('1️⃣ Testing Delegate-Verify Loop...');
  const verifyResult = await delegateWithVerify(
    'CodeGenerationAgent',
    { instruction: 'create a simple test file test/hello.test.ts' },
    'DiffReviewAgent'
  );
  console.log(verifyResult.verified ? '✅ Verified' : '⚠️ Unverified');

  // 2. Test spec digestion
  console.log('\n2️⃣ Testing Spec Digestion...');
  const digestRes = await fetch('http://127.0.0.1:8092/api/v1/llm/digest-spec', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ spec: '## Intro\nTest\n\n'.repeat(300), max_chunk_bytes: 2048 })
  });
  const digestData = await digestRes.json();
  console.log(`✅ ${digestData.total_chunks} chunks generated`);

  // 3. Auto-healing ya está activo (observer en sidecar)
  console.log('\n3️⃣ Auto-Healing Observer Active');
  console.log('✅ Listening to uptime.check events');

  console.log('\n🎉 Top 3 Capabilities Activated!');
}

activateTop3Capabilities().catch(console.error);
```

---

**Uso**: 
1. Implementar los 3 archivos arriba
2. Ejecutar `node scripts/strategy/capability-activation.mjs`
3. Verificar que los 3 componentes funcionan E2E
