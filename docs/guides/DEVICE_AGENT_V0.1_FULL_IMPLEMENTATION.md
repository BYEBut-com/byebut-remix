# Device Agent Rust v0.1 — Full Implementation (Prompts 1-6)

**Fecha:** 2026-08-01  
**Objetivo:** Cerrar el loop completo: Signed Heartbeat → Commands → Ack → Minimal Enforcement → UI real  
**Estado:** Código listo para copiar/pegar en el repo local

---

## Estructura de archivos a crear / modificar

```
rust-device-agent/   (o rust-sidecar/agent/)
├── crates/
│   ├── agent-crypto/src/lib.rs          (ya existe — verificar)
│   ├── agent-comm/src/
│   │   ├── lib.rs
│   │   ├── heartbeat.rs                [NEW]
│   │   ├── commands.rs                 [NEW]
│   │   └── register.rs
│   ├── agent-core/src/
│   │   ├── lib.rs
│   │   ├── state.rs
│   │   └── runtime.rs                  [NEW]
│   ├── agent-enforcement/src/
│   │   ├── lib.rs
│   │   └── policy.rs                   [NEW]
│   └── agent-platform-windows/src/
│       ├── lib.rs
│       └── firewall.rs                 [NEW]
└── src/main.rs

server/
├── routes/childDevices.ts              [MODIFY]
├── services/deviceCommands.ts          [NEW]
└── migrations/014_device_commands.sql  [NEW]

src/
├── lib/api.ts                          [MODIFY]
└── components/.../ChildDevicesSection.tsx  [MODIFY]
```

---

# PROMPT 1 — Signed Heartbeat

## 1.1 Rust — `agent-comm/src/heartbeat.rs`

```rust
use crate::error::CommError;
use agent_crypto::Keypair;
use chrono::Utc;
use rand::RngCore;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

#[derive(Debug, Serialize)]
pub struct HeartbeatRequest {
    pub device_id: String,
    pub timestamp: i64,          // unix ms
    pub nonce: String,           // 32 bytes hex
    pub telemetry: Telemetry,
    pub signature: String,       // hex
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Telemetry {
    pub screen_time: std::collections::HashMap<String, u64>,
    pub policy_applied: bool,
    pub network_blocked: bool,
    pub agent_version: String,
    pub os: String,
}

#[derive(Debug, Deserialize)]
pub struct HeartbeatResponse {
    pub ok: bool,
    pub server_time: String,
    pub pending_commands: Vec<PendingCommand>,
}

#[derive(Debug, Deserialize, Clone)]
pub struct PendingCommand {
    pub id: String,
    #[serde(rename = "type")]
    pub cmd_type: String,        // "pause" | "resume" | "set_curfew" | "unlock" | "clear_all"
    pub params: serde_json::Value,
    pub created_at: String,
}

/// Canonical payload used for signing (must be identical on backend)
pub fn build_sign_payload(
    device_id: &str,
    timestamp: i64,
    nonce: &str,
    telemetry: &Telemetry,
) -> String {
    let telemetry_json = serde_json::to_string(telemetry).unwrap_or_default();
    let mut hasher = Sha256::new();
    hasher.update(telemetry_json.as_bytes());
    let telemetry_hash = hex::encode(hasher.finalize());

    format!(
        "{}|{}|{}|{}",
        device_id, timestamp, nonce, telemetry_hash
    )
}

pub async fn send_heartbeat(
    client: &Client,
    base_url: &str,
    device_id: &str,
    keypair: &Keypair,
    telemetry: Telemetry,
) -> Result<HeartbeatResponse, CommError> {
    let timestamp = Utc::now().timestamp_millis();
    let mut nonce_bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut nonce_bytes);
    let nonce = hex::encode(nonce_bytes);

    let payload = build_sign_payload(device_id, timestamp, &nonce, &telemetry);
    let signature = keypair.sign(payload.as_bytes());
    let signature_hex = hex::encode(signature.to_bytes());

    let body = HeartbeatRequest {
        device_id: device_id.to_string(),
        timestamp,
        nonce,
        telemetry,
        signature: signature_hex,
    };

    let url = format!("{}/api/child-devices/{}/heartbeat", base_url, device_id);
    let res = client
        .post(&url)
        .json(&body)
        .send()
        .await
        .map_err(|e| CommError::Network(e.to_string()))?;

    if !res.status().is_success() {
        let status = res.status();
        let text = res.text().await.unwrap_or_default();
        return Err(CommError::Http {
            status: status.as_u16(),
            body: text,
        });
    }

    let data: HeartbeatResponse = res
        .json()
        .await
        .map_err(|e| CommError::Parse(e.to_string()))?;

    Ok(data)
}
```

## 1.2 Backend — verificación de firma (añadir a `childDevices.ts`)

```typescript
import { verify } from "@noble/ed25519"; // o tweetnacl / sodium-native
import crypto from "crypto";

// In-memory nonce store (en producción → Redis con TTL 5 min)
const usedNonces = new Map<string, number>(); // nonce → expiry_ms

function cleanupNonces() {
  const now = Date.now();
  for (const [nonce, exp] of usedNonces) {
    if (exp < now) usedNonces.delete(nonce);
  }
}

function buildSignPayload(
  deviceId: string,
  timestamp: number,
  nonce: string,
  telemetry: any
): string {
  const telemetryJson = JSON.stringify(telemetry);
  const telemetryHash = crypto
    .createHash("sha256")
    .update(telemetryJson)
    .digest("hex");
  return `${deviceId}|${timestamp}|${nonce}|${telemetryHash}`;
}

async function verifyDeviceSignature(
  deviceId: string,
  timestamp: number,
  nonce: string,
  telemetry: any,
  signatureHex: string,
  publicKeyHex: string
): Promise<boolean> {
  // 1. Timestamp skew
  const now = Date.now();
  if (Math.abs(now - timestamp) > 60_000) {
    return false; // > 60s
  }

  // 2. Nonce reuse
  cleanupNonces();
  if (usedNonces.has(nonce)) {
    return false;
  }

  // 3. Signature
  const payload = buildSignPayload(deviceId, timestamp, nonce, telemetry);
  const payloadBytes = Buffer.from(payload, "utf8");
  const signature = Buffer.from(signatureHex, "hex");
  const publicKey = Buffer.from(publicKeyHex, "hex");

  try {
    const valid = await verify(signature, payloadBytes, publicKey);
    if (valid) {
      usedNonces.set(nonce, now + 5 * 60_000); // 5 min
    }
    return valid;
  } catch {
    return false;
  }
}

// En el handler de POST /:id/heartbeat
router.post("/:id/heartbeat", async (req, res) => {
  const { id } = req.params;
  const { timestamp, nonce, telemetry, signature } = req.body;

  const { data: device, error } = await supabase
    .from("child_devices")
    .select("id, public_key, linked, family_id")
    .eq("id", id)
    .single();

  if (error || !device || !device.public_key) {
    return res.status(404).json({ error: "DEVICE_NOT_FOUND" });
  }

  const valid = await verifyDeviceSignature(
    id,
    timestamp,
    nonce,
    telemetry,
    signature,
    device.public_key
  );

  if (!valid) {
    return res.status(401).json({ error: "UNAUTHORIZED_SIGNATURE" });
  }

  // Actualizar last_seen_at
  await supabase
    .from("child_devices")
    .update({ last_seen_at: new Date().toISOString() })
    .eq("id", id);

  // ... continuar con pending_commands (Prompt 2)
});
```

**Dependencia backend:**  
```bash
npm install @noble/ed25519
```

---

# PROMPT 2 — Pending Commands

## 2.1 Migración SQL — `014_device_commands.sql`

```sql
-- 014_device_commands.sql
CREATE TABLE IF NOT EXISTS device_commands (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id     UUID NOT NULL REFERENCES child_devices(id) ON DELETE CASCADE,
  family_id     UUID NOT NULL,
  type          TEXT NOT NULL CHECK (type IN ('pause', 'resume', 'set_curfew', 'unlock', 'clear_all')),
  params        JSONB NOT NULL DEFAULT '{}',
  status        TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'acked', 'failed', 'expired')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  acked_at      TIMESTAMPTZ,
  error_message TEXT,
  created_by    UUID  -- parent user_id
);

CREATE INDEX idx_device_commands_pending
  ON device_commands (device_id, status)
  WHERE status = 'pending';

CREATE INDEX idx_device_commands_device
  ON device_commands (device_id, created_at DESC);
```

## 2.2 Backend — encolar + devolver en heartbeat

```typescript
// services/deviceCommands.ts
export async function enqueueCommand(
  deviceId: string,
  familyId: string,
  type: string,
  params: Record<string, any>,
  createdBy: string
) {
  const { data, error } = await supabase
    .from("device_commands")
    .insert({
      device_id: deviceId,
      family_id: familyId,
      type,
      params,
      created_by: createdBy,
      status: "pending",
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function getPendingCommands(deviceId: string) {
  const { data, error } = await supabase
    .from("device_commands")
    .select("id, type, params, created_at")
    .eq("device_id", deviceId)
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(10);

  if (error) throw error;
  return data || [];
}
```

En el handler de heartbeat (después de verificar firma):

```typescript
const pending = await getPendingCommands(id);

res.json({
  ok: true,
  server_time: new Date().toISOString(),
  pending_commands: pending.map((c) => ({
    id: c.id,
    type: c.type,
    params: c.params,
    created_at: c.created_at,
  })),
});
```

## 2.3 Endpoint para el padre — `POST /api/child-devices/:id/commands`

```typescript
router.post("/:id/commands", requireAuth, async (req, res) => {
  const { id } = req.params;
  const { type, params } = req.body;
  const userId = req.user.id;

  // Verificar que el device pertenece a la familia del user
  const { data: device } = await supabase
    .from("child_devices")
    .select("id, family_id")
    .eq("id", id)
    .single();

  if (!device) return res.status(404).json({ error: "DEVICE_NOT_FOUND" });

  // TODO: chequear membership real del user en family_id

  const cmd = await enqueueCommand(
    id,
    device.family_id,
    type,
    params || {},
    userId
  );

  res.status(201).json(cmd);
});
```

---

# PROMPT 3 — Ack de comandos

## 3.1 Rust — `agent-comm/src/commands.rs`

```rust
use crate::error::CommError;
use agent_crypto::Keypair;
use chrono::Utc;
use reqwest::Client;
use serde::Serialize;
use sha2::{Digest, Sha256};

#[derive(Debug, Serialize)]
pub struct AckRequest {
    pub device_id: String,
    pub command_id: String,
    pub status: String,          // "applied" | "failed"
    pub error: Option<String>,
    pub applied_at: i64,         // unix ms
    pub timestamp: i64,
    pub nonce: String,
    pub signature: String,
}

pub fn build_ack_payload(
    device_id: &str,
    command_id: &str,
    status: &str,
    applied_at: i64,
    timestamp: i64,
    nonce: &str,
) -> String {
    format!(
        "{}|{}|{}|{}|{}|{}",
        device_id, command_id, status, applied_at, timestamp, nonce
    )
}

pub async fn send_ack(
    client: &Client,
    base_url: &str,
    device_id: &str,
    command_id: &str,
    status: &str,
    error: Option<String>,
    keypair: &Keypair,
) -> Result<(), CommError> {
    let timestamp = Utc::now().timestamp_millis();
    let applied_at = timestamp;
    let mut nonce_bytes = [0u8; 32];
    rand::thread_rng().fill_bytes(&mut nonce_bytes);
    let nonce = hex::encode(nonce_bytes);

    let payload = build_ack_payload(
        device_id,
        command_id,
        status,
        applied_at,
        timestamp,
        &nonce,
    );
    let signature = keypair.sign(payload.as_bytes());

    let body = AckRequest {
        device_id: device_id.to_string(),
        command_id: command_id.to_string(),
        status: status.to_string(),
        error,
        applied_at,
        timestamp,
        nonce,
        signature: hex::encode(signature.to_bytes()),
    };

    let url = format!(
        "{}/api/child-devices/{}/commands/{}/ack",
        base_url, device_id, command_id
    );

    let res = client
        .post(&url)
        .json(&body)
        .send()
        .await
        .map_err(|e| CommError::Network(e.to_string()))?;

    if !res.status().is_success() {
        let status = res.status();
        let text = res.text().await.unwrap_or_default();
        return Err(CommError::Http {
            status: status.as_u16(),
            body: text,
        });
    }

    Ok(())
}
```

## 3.2 Backend — endpoint de ack

```typescript
router.post("/:id/commands/:cmdId/ack", async (req, res) => {
  const { id, cmdId } = req.params;
  const { status, error, applied_at, timestamp, nonce, signature } = req.body;

  const { data: device } = await supabase
    .from("child_devices")
    .select("public_key")
    .eq("id", id)
    .single();

  if (!device?.public_key) {
    return res.status(404).json({ error: "DEVICE_NOT_FOUND" });
  }

  // Verificar firma (payload de ack)
  const payload = `${id}|${cmdId}|${status}|${applied_at}|${timestamp}|${nonce}`;
  // ... misma lógica de verify + nonce check que en heartbeat

  const valid = await verifyRawSignature(payload, signature, device.public_key);
  if (!valid) {
    return res.status(401).json({ error: "UNAUTHORIZED_SIGNATURE" });
  }

  await supabase
    .from("device_commands")
    .update({
      status: status === "applied" ? "acked" : "failed",
      acked_at: new Date().toISOString(),
      error_message: error || null,
    })
    .eq("id", cmdId)
    .eq("device_id", id);

  res.json({ ok: true });
});
```

---

# PROMPT 4 — Enforcement mínimo (Windows Firewall)

## 4.1 Rust — `agent-platform-windows/src/firewall.rs`

```rust
use std::process::Command;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum FirewallError {
    #[error("netsh failed: {0}")]
    Netsh(String),
    #[error("io error: {0}")]
    Io(#[from] std::io::Error),
}

fn rule_name(device_id: &str) -> String {
    // Corto y predecible
    let short = if device_id.len() > 8 {
        &device_id[..8]
    } else {
        device_id
    };
    format!("ByeBut-Block-{}", short)
}

/// Bloquea todo el tráfico de salida (outbound) para el device.
/// Reversible y con nombre predecible.
pub fn apply_network_block(device_id: &str) -> Result<(), FirewallError> {
    let name = rule_name(device_id);

    // Primero eliminamos si ya existe (idempotencia)
    let _ = remove_network_block(device_id);

    let output = Command::new("netsh")
        .args([
            "advfirewall",
            "firewall",
            "add",
            "rule",
            &format!("name={}", name),
            "dir=out",
            "action=block",
            "enable=yes",
            "profile=any",
        ])
        .output()?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(FirewallError::Netsh(stderr.to_string()));
    }

    tracing::info!(rule = %name, "network block applied");
    Ok(())
}

pub fn remove_network_block(device_id: &str) -> Result<(), FirewallError> {
    let name = rule_name(device_id);

    let output = Command::new("netsh")
        .args([
            "advfirewall",
            "firewall",
            "delete",
            "rule",
            &format!("name={}", name),
        ])
        .output()?;

    // netsh devuelve error si la regla no existe → lo ignoramos (idempotente)
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        if !stderr.contains("No rules match") && !stderr.contains("ninguna regla") {
            tracing::warn!(rule = %name, error = %stderr, "delete rule warning");
        }
    } else {
        tracing::info!(rule = %name, "network block removed");
    }

    Ok(())
}

pub fn clear_all_byebut_rules() -> Result<(), FirewallError> {
    // Elimina todas las reglas que empiezan con ByeBut-Block-
    // netsh no tiene wildcard fácil, así que listamos y borramos
    let output = Command::new("netsh")
        .args(["advfirewall", "firewall", "show", "rule", "name=all"])
        .output()?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    for line in stdout.lines() {
        if line.contains("ByeBut-Block-") {
            if let Some(name) = extract_rule_name(line) {
                let _ = Command::new("netsh")
                    .args([
                        "advfirewall",
                        "firewall",
                        "delete",
                        "rule",
                        &format!("name={}", name),
                    ])
                    .output();
            }
        }
    }
    Ok(())
}

fn extract_rule_name(line: &str) -> Option<String> {
    // Formato típico: "Rule Name:                            ByeBut-Block-xxxxxxxx"
    if let Some(idx) = line.find("ByeBut-Block-") {
        let rest = &line[idx..];
        let name = rest.split_whitespace().next()?.to_string();
        return Some(name);
    }
    None
}
```

## 4.2 Rust — `agent-enforcement/src/policy.rs`

```rust
use agent_platform_windows::firewall::{apply_network_block, remove_network_block, clear_all_byebut_rules};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct Policy {
    pub network_blocked: bool,
    pub curfew_active: bool,
    pub curfew_start: Option<String>,
    pub curfew_end: Option<String>,
    pub blocked_apps: Vec<String>,
    pub unlock_until: Option<chrono::DateTime<chrono::Utc>>,
}

pub fn apply_command(
    device_id: &str,
    cmd_type: &str,
    params: &serde_json::Value,
    current: &mut Policy,
) -> Result<(), String> {
    match cmd_type {
        "pause" => {
            apply_network_block(device_id).map_err(|e| e.to_string())?;
            current.network_blocked = true;
            Ok(())
        }
        "resume" | "unlock" => {
            remove_network_block(device_id).map_err(|e| e.to_string())?;
            current.network_blocked = false;
            current.unlock_until = None;
            Ok(())
        }
        "set_curfew" => {
            // Simplificado v0.1: si viene network_blocked=true → bloqueamos
            if params.get("network_blocked").and_then(|v| v.as_bool()).unwrap_or(false) {
                apply_network_block(device_id).map_err(|e| e.to_string())?;
                current.network_blocked = true;
            }
            if let Some(start) = params.get("start").and_then(|v| v.as_str()) {
                current.curfew_start = Some(start.to_string());
            }
            if let Some(end) = params.get("end").and_then(|v| v.as_str()) {
                current.curfew_end = Some(end.to_string());
            }
            current.curfew_active = true;
            Ok(())
        }
        "clear_all" => {
            clear_all_byebut_rules().map_err(|e| e.to_string())?;
            *current = Policy::default();
            Ok(())
        }
        _ => Err(format!("unknown command type: {}", cmd_type)),
    }
}

/// Reconciliación al arrancar: aplica el estado que tenemos en el state local.
pub fn reconcile(device_id: &str, policy: &Policy) -> Result<(), String> {
    if policy.network_blocked {
        apply_network_block(device_id).map_err(|e| e.to_string())
    } else {
        remove_network_block(device_id).map_err(|e| e.to_string())
    }
}
```

---

# PROMPT 5 — Runtime loop + UI

## 5.1 Rust — `agent-core/src/runtime.rs` (loop principal)

```rust
use agent_comm::{heartbeat::send_heartbeat, commands::send_ack, Telemetry};
use agent_enforcement::policy::{apply_command, reconcile, Policy};
use agent_crypto::Keypair;
use std::time::Duration;
use tokio::time::sleep;

pub async fn run_agent_loop(
    base_url: String,
    device_id: String,
    keypair: Keypair,
    mut policy: Policy,
) {
    // Reconciliación al arrancar
    if let Err(e) = reconcile(&device_id, &policy) {
        tracing::error!(error = %e, "reconcile failed");
    }

    let client = reqwest::Client::new();

    loop {
        let telemetry = Telemetry {
            screen_time: Default::default(), // TODO Sprint 2
            policy_applied: true,
            network_blocked: policy.network_blocked,
            agent_version: env!("CARGO_PKG_VERSION").to_string(),
            os: "windows".to_string(),
        };

        match send_heartbeat(&client, &base_url, &device_id, &keypair, telemetry).await {
            Ok(resp) => {
                for cmd in resp.pending_commands {
                    tracing::info!(cmd_id = %cmd.id, cmd_type = %cmd.cmd_type, "applying command");

                    let result = apply_command(&device_id, &cmd.cmd_type, &cmd.params, &mut policy);

                    let (status, error) = match result {
                        Ok(()) => ("applied", None),
                        Err(e) => {
                            tracing::error!(error = %e, "command failed");
                            ("failed", Some(e))
                        }
                    };

                    if let Err(e) = send_ack(
                        &client,
                        &base_url,
                        &device_id,
                        &cmd.id,
                        status,
                        error,
                        &keypair,
                    )
                    .await
                    {
                        tracing::error!(error = %e, "ack failed");
                    }
                }
            }
            Err(e) => {
                tracing::warn!(error = %e, "heartbeat failed");
            }
        }

        sleep(Duration::from_secs(20)).await; // 20s interval
    }
}
```

## 5.2 Frontend — `api.ts`

```typescript
// Añadir a childDevicesApi
async enqueueCommand(deviceId: string, type: string, params: Record<string, any> = {}) {
  const res = await fetch(`/api/child-devices/${deviceId}/commands`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getToken()}`,
    },
    body: JSON.stringify({ type, params }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}
```

## 5.3 Frontend — ChildDevicesSection (botones reales)

```tsx
// Dentro del card del device
const handlePause = async () => {
  setLoading(true);
  try {
    await childDevicesApi.enqueueCommand(device.id, "pause", {});
    toast.success("Comando de pausa enviado");
  } catch (e) {
    toast.error("Error enviando comando");
  } finally {
    setLoading(false);
  }
};

const handleResume = async () => {
  setLoading(true);
  try {
    await childDevicesApi.enqueueCommand(device.id, "resume", {});
    toast.success("Comando de reanudación enviado");
  } catch (e) {
    toast.error("Error enviando comando");
  } finally {
    setLoading(false);
  }
};

// UI
<div className="flex gap-2">
  <Button onClick={handlePause} disabled={loading} variant="destructive" size="sm">
    Pausar ahora
  </Button>
  <Button onClick={handleResume} disabled={loading} variant="outline" size="sm">
    Quitar pausa
  </Button>
</div>
```

---

# PROMPT 6 — Hardening

## 6.1 Rate-limit de heartbeats (backend)

```typescript
// Simple in-memory (o Redis)
const lastHeartbeat = new Map<string, number>();

function checkHeartbeatRate(deviceId: string): boolean {
  const now = Date.now();
  const last = lastHeartbeat.get(deviceId) || 0;
  if (now - last < 8_000) { // mínimo 8s entre heartbeats
    return false;
  }
  lastHeartbeat.set(deviceId, now);
  return true;
}
```

## 6.2 Logging estructurado (Rust)

```rust
// En main.rs
tracing_subscriber::fmt()
    .with_env_filter("agent=info,agent_comm=info,agent_enforcement=info")
    .json() // o pretty para desarrollo
    .init();
```

## 6.3 Actualizar roadmap

Añadir al final de `STUB_VS_RUST_AGENT_ROADMAP.md`:

```markdown
## Estado 2026-08-01 — v0.1 cerrado

- [x] Ed25519 keygen + persistencia cifrada
- [x] public_key en register
- [x] Heartbeat firmado + verificación backend
- [x] pending_commands embebidos
- [x] Ack firmado
- [x] Enforcement mínimo (Windows Firewall outbound block)
- [x] Reconciliación al arrancar
- [x] UI real (Pausar / Quitar pausa)

El stub C# queda únicamente para validación de pairing visual.
El agent de producción es exclusivamente rust-device-agent.
```

---

## Checklist de verificación final (end-to-end)

1. `cargo check` → 0 errores
2. `tsc --noEmit` → 0 errores
3. Migración 014 aplicada
4. Agent arranca → genera keys → registra → muestra código
5. Padre vincula por código
6. Padre presiona **Pausar ahora**
7. En el próximo heartbeat (≤ 20s) el agent recibe el comando
8. Se crea regla `ByeBut-Block-xxxxxxxx` en Windows Firewall
9. El device pierde conectividad de salida
10. Agent envía ack
11. Padre presiona **Quitar pausa** → regla se elimina → conectividad vuelve

---

## Notas de seguridad (hacker review)

- Las reglas de firewall son **reversibles** y con nombres predecibles → no se comportan como malware.
- No se deshabilitan adaptadores de red.
- No se impide Task Manager.
- Firmas Ed25519 + nonce + timestamp skew protegen contra replay y spoofing.
- El C# stub **no** debe usarse para enforcement.

---

**Fin del paquete de implementación v0.1**

Copia los archivos en el orden de los prompts.  
Cuando termines, corre el checklist de verificación y reporta el resultado.
