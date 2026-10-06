# LOCK_DEVICE - Unlock Token Integration Flow

## Overview

Este documento describe el flujo completo de integración entre las decisiones LOCK_DEVICE del Swarm y el sistema de Unlock Token para enforcement de dispositivos.

## Architecture Components

1. **Swarm Rust Orchestrator**: Genera decisiones de LOCK_DEVICE con explicaciones
2. **Rust Bridge (Node/Express)**: Recibe las decisiones del sidecar
3. **Swarm Decision Store**: Almacena decisiones en memoria (por tenant)
4. **Unlock Token Service**: Emite/invalida tokens de acceso para dispositivos
5. **Device Repository**: Gestiona el estado de dispositivos (incluyendo enforcement_status)
6. **Device Agent**: Cliente Python que envía heartbeats y bloquea/red de forma local

## Database Schema Changes

### Migration 059: Add enforcement_status to devices

```sql
ALTER TABLE devices
ADD COLUMN enforcement_status VARCHAR(20) DEFAULT 'unlocked';

ALTER TABLE devices
ADD CONSTRAINT enforcement_status_valid
CHECK (enforcement_status IN ('unlocked', 'locked', 'pending'));
```

### Unlock Token Table (Migration 058)

Ya existente: `device_unlock_tokens` con:

- `device_id`: Referencia al dispositivo
- `token_hash`: SHA-256 del token (nunca plaintext)
- `expires_at`: Timestamp de expiración (45-90s)
- `created_at`: Timestamp de creación
- `last_heartbeat_at`: Último heartbeat exitoso

## Flow: LOCK_DEVICE Decision Execution

### Scenario 1: Swarm Auto-Executes LOCK_DEVICE (Full Autonomy Mode)

```
1. Swarm Rust Orchestrator detecta necesidad de bloquear dispositivo
   └─ Genera decisión: { action_proposed: "LOCK_DEVICE device-123", was_executed: true }

2. Rust Bridge recibe decisión vía /api/swarm/decisions o dispatchSwarmEvent()
   └─ Llama a swarmDecisionStore.appendDecisions(tenantId, decisions)

3. appendDecisions() detecta que es LOCK_DEVICE con was_executed = true
   └─ Extrae device_id de la decisión (regex en rationale/action_proposed)
   └─ Llama a onLockDeviceDecisionExecuted(tenantId, deviceId)

4. onLockDeviceDecisionExecuted() invalida el unlock token
   └─ unlockTokenService.invalidateToken(deviceId, tenantId, 'LOCK_DEVICE decision executed')
   └─ deviceRepository.updateEnforcementStatus(deviceId, 'locked')
   └─ Audit log: unlock_token_invalidated

5. Device Agent envía heartbeat (15-20s después)
   └─ POST /api/child-devices/{device_id}/heartbeat
   └─ unlockTokenService.processHeartbeat() verifica token
   └─ No hay token válido → return { status: 'locked', reason: '...' }

6. Device Agent recibe status: 'locked'
   └─ Ejecuta bloqueo de red local (firewall/iptables)
   └─ Dispositivo pierde acceso a internet
```

### Scenario 2: Parent Approves LOCK_DEVICE (Assisted Autonomy Mode)

```
1. Swarm genera decisión con was_executed = false, pending_approval = true
   └─ Parent ve decisión en dashboard y hace clic en "Approve"

2. Frontend llama a POST /api/swarm/decisions/{id}/approve
   └─ routes/swarm.ts llama a approveStoredDecision(tenantId, decisionId)

3. approveStoredDecision() marca la decisión como ejecutada
   └─ was_executed = true, approved = true, pending_approval = false
   └─ Detecta que es LOCK_DEVICE (isLockDeviceDecision())
   └─ Llama a onLockDeviceDecisionExecuted(tenantId, deviceId)

4. [Mismo flujo que Scenario 1, pasos 4-6]
```

### Scenario 3: Parent Manually Pauses Device

```
1. Parent hace clic en "Pause" en dashboard
   └─ POST /api/devices/{id}/pause

2. deviceService.pauseDevice() actualiza dispositivo
   └─ deviceRepository.update(id, { is_active: false, enforcement_status: 'locked' })
   └─ Dispatch evento al Swarm (para registro)

3. [No se invalida token aquí - el heartbeat fallará por is_active = false]
   └─ Esto es redundante con el token, pero proporciona doble seguridad
```

## Flow: RESUME / UNLOCK Decision Execution

### Scenario 1: Swarm Auto-Executes RESUME

```
1. Swarm genera decisión: { action_proposed: "RESUME device-123", was_executed: true }

2. Rust Bridge recibe decisión → appendDecisions()

3. appendDecisions() detecta RESUME con was_executed = true
   └─ isResumeDeviceDecision() retorna true
   └─ Llama a onResumeDeviceDecisionExecuted(tenantId, deviceId)

4. onResumeDeviceDecisionExecuted() emite nuevo token
   └─ unlockTokenService.issueUnlockToken(deviceId, 60, tenantId)
   └─ deviceRepository.updateEnforcementStatus(deviceId, 'unlocked')
   └─ Audit log: unlock_token_issued

5. Device Agent envía heartbeat
   └─ processHeartbeat() emite nuevo token si no existe
   └─ return { status: 'allowed', token: '...', expires_at: '...' }

6. Device Agent recibe token nuevo
   └─ Desbloquea red local
   └─ Continúa enviando heartbeats cada 15-20s
```

### Scenario 2: Parent Manually Resumes Device

```
1. Parent hace clic en "Resume" en dashboard
   └─ POST /api/devices/{id}/resume

2. deviceService.resumeDevice() actualiza dispositivo
   └─ deviceRepository.update(id, { is_active: true, enforcement_status: 'unlocked' })
   └─ issueUnlockToken(deviceId, 60, userId) ← Emite token inmediatamente
   └─ Dispatch evento al Swarm

3. Device Agent envía heartbeat
   └─ Recibe token nuevo (o el que se emitió en el paso 2)
   └─ Desbloquea red
```

## Edge Cases Handling

### Device Offline During LOCK_DEVICE

```
1. Swarm ejecuta LOCK_DEVICE
   └─ Token invalidado
   └─ enforcement_status = 'locked'

2. Device está offline (no envía heartbeats)
   └─ Token expira naturalmente (60s TTL)

3. Device vuelve a estar online
   └─ Primer heartbeat falla (sin token válido)
   └─ processHeartbeat() return { status: 'locked' }
   └─ Device Agent bloquea red inmediatamente
```

### Multiple Devices in Same Family

```
1. Swarm genera LOCK_DEVICE para device-abc
   └─ Solo se invalida token de device-abc
   └─ Otros dispositivos (device-xyz) no afectados

2. Cada dispositivo tiene su propio token
   └─ device_unlock_tokens tiene UNIQUE(device_id, token_hash)
   └─ Un token por dispositivo a la vez
```

### Consecutive LOCK_DEVICE Decisions

```
1. Primer LOCK_DEVICE ejecutado
   └─ Token invalidado
   └─ enforcement_status = 'locked'

2. Segundo LOCK_DEVICE ejecutado (mismo dispositivo)
   └─ invalidateToken() es idempotente
   └─ Si no hay token, no hace nada (no error)
   └─ enforcement_status ya es 'locked' (no cambia)
```

### Resume While Device Still Locked

```
1. Device está bloqueado (enforcement_status = 'locked')

2. Parent hace Resume
   └─ Nuevo token emitido
   └─ enforcement_status = 'unlocked'

3. Device Agent envía heartbeat
   └─ Recibe token nuevo
   └─ Desbloquea red
```

## State Transitions

```
[unlocked] ──LOCK_DEVICE──> [locked]
    │                         │
    │                         │ (heartbeat fails)
    │                         ▼
    │                    [blocked locally]
    │                         │
    └────────RESUME──────────┘
```

## API Endpoints Modified

### Existing Endpoints (Enhanced)

- `POST /api/swarm/decisions/:id/approve` → Ahora invalida/emite tokens automáticamente
- `POST /api/devices/:id/pause` → Ahora actualiza enforcement_status = 'locked'
- `POST /api/devices/:id/resume` → Ahora emite nuevo token + enforcement_status = 'unlocked'

### New Functions in swarmDecisionStore.ts

- `isLockDeviceDecision(decision)` → Detecta decisiones de bloqueo
- `isResumeDeviceDecision(decision)` → Detecta decisiones de reanudar
- `extractDeviceIdFromDecision(decision)` → Extrae device_id de rationale/action
- `onLockDeviceDecisionExecuted(tenantId, deviceId)` → Invalida token + actualiza status
- `onResumeDeviceDecisionExecuted(tenantId, deviceId)` → Emite token + actualiza status

### New Functions in deviceRepository.ts

- `updateEnforcementStatus(deviceId, status)` → Actualiza enforcement_status
- `getEnforcementStatusByDeviceId(deviceId)` → Obtiene enforcement_status

## Audit Logging

Todos los eventos de token se registran en audit_log:

| event_type               | additional_metadata                |
| ------------------------ | ---------------------------------- |
| unlock_token_issued      | device_id, ttl_seconds, expires_at |
| unlock_token_invalidated | device_id, reason                  |

Razones de invalidación:

- `manual_invalidation` → Invalidación manual
- `LOCK_DEVICE decision executed` → Decisión del Swarm
- `Device is paused by parent` → Pause parental
- `Device has active LOCK_DEVICE decision` → Decisión activa del Swarm

## Testing

Véase `LOCK_DEVICE_UNLOCK_TOKEN_INTEGRATION_TEST.md` para instrucciones de testing completo.

## Security Considerations

1. **Token Hash Only**: Tokens nunca se almacenan en plaintext en la base de datos
2. **Short TTL**: Tokens expiran en 45-90 segundos (defecto: 60s)
3. **Fail-Closed**: Si el backend no responde, el dispositivo se bloquea automáticamente
4. **Device Authentication**: Los heartbeats requieren autenticación de dispositivo
5. **Audit Trail**: Todas las operaciones de token se registran con usuario/timestamp

## Performance Considerations

1. **Fire-and-Forget**: Las operaciones de token son asíncronas y no bloquean decisiones
2. **Token Cleanup**: Función `cleanup_expired_unlock_tokens()` debe ejecutarse periódicamente
3. **Database Indexes**: Índices en device_id, expires_at, y token_hash para lookup rápido
4. **In-Memory Store**: Decisiones del Swarm se almacenan en memoria (rápido lookup)

## Monitoring

Métricas clave a monitorear:

- Tasa de invalidación de tokens (por reason)
- Tasa de emisión de tokens
- Dispositivos con enforcement_status = 'locked'
- Tiempo entre LOCK_DEVICE y primer heartbeat fallido
- Tasa de heartbeats exitosos vs fallidos

Alertas recomendadas:

- Alta tasa de invalidaciones de tokens (posible ataque o bug)
- Dispositivos bloqueados por > 1 hora (posible problema de comunicación)
- Fallos de emisión de token (posible problema de base de datos)
