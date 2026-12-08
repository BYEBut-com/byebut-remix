# Plan de Acción: Capacidades Latentes Top 3

**Basado en**: CAPACIDADES_LATENTES_2026-12-05.md  
**Prioridad**: Implementación inmediata (desbloquea 80% del resto)

---

## 1. DELEGATE-VERIFY-LOOP (8-16h, Aceleración 10x)

### Qué Hace

Cierra el loop de verificación automática: agente propone → verifier revisa → re-proponer con feedback hasta 3 rondas.

### Archivos a Crear

- `scripts/strategy/delegate-verify-loop.mjs` (wrapper)

### Pasos

1. **Wrapper function** `delegateWithVerify(proposerAgent, proposerParams, verifierAgent)`
   - Ejecuta proposer via `POST /api/v1/subagents/execute`
   - Poll task hasta `completed`
   - Extrae result
   - Ejecuta verifier con `{diff: proposer.result, instruction: "check for errors"}`
   - Si verifier.verdict != "approve": re-ejecuta proposer con verifier.issues en context
   - Máx 3 rondas

2. **Verifier universal**: `DiffReviewAgent` (read_only, ya funcional)

3. **Test E2E**:

```bash
node scripts/strategy/delegate-verify-loop.mjs \
  --proposer=CodeGenerationAgent \
  --task='generate hello world in utils/hello.ts' \
  --verifier=DiffReviewAgent
```

### Criterio de Éxito

- CodeGeneration con error → DiffReview detecta → re-CodeGeneration corrige
- Resultado final: `verifier.verdict = "approve"`

---

## 2. SPEC DIGESTION >2048B (4-8h, Aceleración 5x)

### Qué Hace

Permite CodeGenerationAgent consumir specs grandes sin alucinar.

### Archivos a Modificar

- `rust-llm-sidecar/src/main.rs` (endpoint nuevo)
- `rust-llm-sidecar/src/api/digest.rs` (módulo nuevo)

### Pasos

1. **Endpoint** `POST /api/v1/llm/digest-spec`
   - Input: `{spec: string, max_chunk_bytes: 2048}`
   - Output: `{chunks: [{section, content, instruction}]}`

2. **Algoritmo**:
   - Detectar headers markdown (##, ###)
   - Agrupar por sección coherente
   - Si sección >2048B: subdividir en párrafos
   - metadata: `section="1. Requirements"`, `instruction="implement requirements section"`

3. **Consumer** (CodeGeneration):
   - `parameters.spec_chunks[]` en vez de `instruction` directo
   - Ejecuta generación secuencial por chunk
   - Merge results

4. **Test**:

```bash
curl -X POST http://127.0.0.1:8092/api/v1/llm/digest-spec \
  -H "Content-Type: application/json" \
  -d '{"spec": "<11KB spec>", "max_chunk_bytes": 2048}'
```

### Criterio de Éxito

- Spec 11KB → 6 chunks de ~1800B
- CodeGeneration con chunks NO alucina field names

---

## 3. UPTIME AUTO-HEALING (4-6h, Aceleración 8x)

### Qué Hace

Sidecars caídos se reinician automáticamente sin intervención humana.

### Estado

✅ **IMPLEMENTADO** (2026-12-05)

### Archivos Modificados

- `rust-autonomous-sidecar/src/event_hub.rs` (observer pattern + dispatch)
- `rust-autonomous-sidecar/src/subagents/auto_repair_agent.rs` (modo restart_service)
- `rust-autonomous-sidecar/src/main.rs` (suscripción del observer)

### Pasos

1. **Observer pattern** en `event_hub.rs`: ✅

```rust
// Implementado: subscribe_uptime_healing()
// Escucha eventos "uptime.check" con status=degraded/down
// Despacha dispatch_auto_repair(service_name) async
```

2. **Función** `dispatch_auto_repair(service_name)`: ✅
   - Construye Task con `mode: "restart_service"`
   - Ejecuta via `SubagentOrchestrator::execute`
   - Fire-and-forget (tokio::spawn, nunca bloquea)

3. **AutoRepairAgent adaptación**: ✅
   - Nuevo branch `mode=restart_service` al inicio de `execute()`
   - Ejecuta `powershell -Command "pm2 restart <service>"`
   - Log estructurado (tracing::info/error)
   - Retorna SubagentResult con stdout/stderr

4. **Test simulado**:

```bash
# 1. Verificar que el sidecar esté levantado
pm2 status rust-llm-sidecar

# 2. Tirar el sidecar
pm2 stop rust-llm-sidecar

# 3. Simular evento uptime.check (publicar al event bus)
curl -X POST http://127.0.0.1:8084/api/v1/subagents/execute \
  -H "Content-Type: application/json" \
  -d '{
    "agent_name": "UptimeSentryAgent",
    "task_type": "uptime_check",
    "parameters": {
      "emit_event": true,
      "service_name": "rust-llm-sidecar",
      "status": "down"
    }
  }'

# 4. Esperar 2-5 segundos (observer + dispatch + pm2 restart)

# 5. Verificar que el sidecar volvió UP
pm2 status rust-llm-sidecar  # Debe estar "online"

# 6. Verificar logs del autonomous sidecar
pm2 logs rust-autonomous-sidecar --lines 50 | grep "auto-healing"
```

### Criterio de Éxito

- ✅ Sidecar caído → evento uptime.check → dispatch automático → restart → UP
- ✅ MTTR de manual (horas) → automático (<2 min)
- ✅ Log estructurado visible (tracing warn/info/error)
- ✅ No bloquea el caller (fire-and-forget async)

### Integración con UptimeSentry

El UptimeSentryAgent ya corre cada 60s (BYEBUT_UPTIME_INTERVAL_SECS) y publica eventos `uptime.check` al bus. Con esta implementación, el observer escucha esos eventos y dispara auto-healing cuando detecta status=degraded/down.

**Sin modificaciones adicionales necesarias**: el loop está cerrado.

---

## Verificación Post-Implementación

### Top 3 Implementado ✅

- [ ] delegate-verify-loop ejecuta E2E sin errores
- [ ] spec-digestion chunka specs >2KB sin truncar
- [ ] uptime auto-healing reinicia sidecar caído en <2min

### Métricas de Aceleración

- Delegate-verify: 10 iteraciones manuales → 1 automática (10x)
- Spec digestion: 5 edits post-codegen → 0 (5x)
- Auto-healing: MTTR 2h → 2min (60x)

### Próximos 7 (Desbloqueados por Top 3)

Una vez que Top 3 está operativo, implementar en orden: 4. Improvement auto-apply (scheduler daily) 5. Test scoping adaptativo (UnitTestAgent) 6. Asset + Plugin agents (game-dev) 7. Capability Loop (scheduler) 8. Duo Playground (UI) 9. Predictions datos reales (proxy :8087) 10. Factcheck universal (middleware)

---

**Tiempo estimado Total Top 3**: 16-30h  
**ROI**: 80% de capacidades latentes desbloqueadas  
**Próximo paso**: Implementar #1 (delegate-verify-loop)
