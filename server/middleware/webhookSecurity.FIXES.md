# 🔧 FIXES RECOMENDADAS - Webhook Security

## Fix #1: Timing Attack Prevention (CRÍTICA)

**Archivo:** `server/middleware/webhookSecurity.ts`  
**Línea:** 125  
**Severidad:** ALTA (Timing attack vulnerability)

### Problema

```typescript
// ACTUAL (VULNERABLE):
const isValid = computed.toLowerCase() === signature.toLowerCase();
```

El operador `===` en JavaScript es vulnerable a timing attacks. Un atacante puede medir el tiempo de respuesta para deducir caracteres correctos de la firma byte por byte.

### Fix Recomendado

```typescript
// NUEVO (SEGURO):
const isValid = crypto.timingSafeEqual(
  Buffer.from(computed.toLowerCase()),
  Buffer.from(signature.toLowerCase())
);
```

### Por qué es crítico

- **Timing attack:** Atacante mide latencia de respuesta
- **Deducción:** Si primer byte es correcto, respuesta es ~1μs más lenta
- **Brute force:** Con 1000 intentos, atacante puede deducir firma de 256 bits
- **Impacto:** Firma puede ser suplantada para procesar pagos falsos

### Cómo implementar

```typescript
import crypto from 'crypto';

export function verifyWebhookHMAC(
  manifest: string,
  signature: string,
  secret: string
): { isValid: boolean; reason?: string } {
  try {
    if (!manifest || !signature || !secret) {
      return { isValid: false, reason: 'MISSING_REQUIRED_PARAMETERS' };
    }

    const computed = crypto
      .createHmac('sha256', secret)
      .update(manifest)
      .digest('hex');

    // NUEVO: Usar timingSafeEqual
    let isValid = false;
    try {
      isValid = crypto.timingSafeEqual(
        Buffer.from(computed.toLowerCase()),
        Buffer.from(signature.toLowerCase())
      );
    } catch (e) {
      // Longitud diferente - no es válida
      isValid = false;
    }

    return {
      isValid,
      reason: isValid ? 'VALID' : 'SIGNATURE_MISMATCH'
    };
  } catch (error) {
    return {
      isValid: false,
      reason: `HMAC_VERIFICATION_ERROR: ${error instanceof Error ? error.message : 'Unknown'}`
    };
  }
}
```

---

## Fix #2: Batch Processing para Deletion Jobs (RECOMENDADA)

**Archivo:** `migrations/063_retention_jobs_gdpr_art17.sql`  
**Línea:** 109  
**Severidad:** MEDIA (Performance optimization)

### Problema

Si hay muchos usuarios pendientes de eliminación (ej: 100k), procesar todos de una vez causa:
- Lock prolongado en `deletion_requests` table
- Memory spike en proceso PL/pgSQL
- Timeouts si job tarda >5 minutos
- Posible degradación de performance

### Fix Recomendado

```plpgsql
CREATE OR REPLACE FUNCTION process_expired_deletion_requests()
RETURNS void AS $$
DECLARE
    req RECORD;
    audit_id UUID;
    rows_deleted INTEGER := 0;
    total_requests INTEGER := 0;
    batch_size INTEGER := 1000;  -- NUEVO: Procesar en batches
    batch_num INTEGER := 0;
BEGIN
    -- Crear registro de auditoría INICIAL
    INSERT INTO retention_job_audit (job_name, execution_start, status)
    VALUES ('process_expired_deletion_requests', NOW(), 'success')
    RETURNING id INTO audit_id;

    -- NUEVO: Procesar en loop de batches
    LOOP
        batch_num := batch_num + 1;
        rows_deleted := 0;

        -- Obtener batch de solicitudes vencidas
        FOR req IN
            SELECT 
                id, 
                user_id,
                requested_at,
                effective_deletion_at,
                admin_notes
            FROM deletion_requests
            WHERE status = 'pending'
              AND effective_deletion_at <= NOW()
              AND user_id IS NOT NULL
            ORDER BY effective_deletion_at ASC
            LIMIT batch_size  -- NUEVO: Procesar máximo 1000 por batch
        LOOP
            total_requests := total_requests + 1;

            BEGIN
                -- 1. Anonimizar audit_log (preservar para compliance)
                UPDATE audit_log
                SET user_id = NULL,
                    additional_metadata = jsonb_set(
                        COALESCE(additional_metadata, '{}'),
                        '{anonymized_at}',
                        to_jsonb(NOW())
                    )
                WHERE user_id = req.user_id;

                -- 2. Marcar solicitud como completada
                UPDATE deletion_requests
                SET status = 'completed',
                    processed_at = NOW(),
                    admin_notes = COALESCE(admin_notes, '') || ' | Batch ' || batch_num || ' | ' || NOW()::text
                WHERE id = req.id;

                rows_deleted := rows_deleted + 1;

                RAISE NOTICE '[Retention Job] ✅ Processed deletion request % (batch %)', 
                    req.id, batch_num;

            EXCEPTION WHEN OTHERS THEN
                UPDATE deletion_requests
                SET status = 'failed',
                    admin_notes = COALESCE(admin_notes, '') || ' | ERROR: ' || SQLERRM
                WHERE id = req.id;

                RAISE WARNING '[Retention Job] ❌ Error processing deletion request %: %', 
                    req.id, SQLERRM;
            END;
        END LOOP;

        -- NUEVO: Salir si no hay más registros
        EXIT WHEN rows_deleted = 0;
        
        -- NUEVO: Log de batch completado
        RAISE NOTICE '[Retention Job] Completed batch % - processed % requests', 
            batch_num, rows_deleted;
    END LOOP;

    -- Actualizar auditoría con resultado FINAL
    UPDATE retention_job_audit
    SET 
        execution_end = NOW(),
        rows_affected = total_requests,
        details = jsonb_build_object(
            'total_requests', total_requests,
            'batches_processed', batch_num,
            'oldest_request_date', (SELECT MIN(effective_deletion_at) FROM deletion_requests WHERE status = 'completed' AND processed_at > NOW() - INTERVAL '1 hour'),
            'latest_request_date', (SELECT MAX(effective_deletion_at) FROM deletion_requests WHERE status = 'completed' AND processed_at > NOW() - INTERVAL '1 hour')
        )
    WHERE id = audit_id;

    RAISE NOTICE '[Retention Job] Completed: processed % deletion requests in % batches', 
        total_requests, batch_num;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

### Por qué es importante

- **Previene locks prolongados:** 1000 registros a la vez vs 100k
- **Mejor monitoreo:** Log muestra qué batch tiene problema
- **Resilencia:** Si falla batch #5, otros ya fueron procesados
- **Memory:** Cada batch usa ~const memory

---

## Fix #3: Índices Compuestos para Carbon Ledger (RECOMENDADA)

**Archivo:** `migrations/064_carbon_double_spending_prevention.sql`  
**Línea:** ~100  
**Severidad:** MEDIA (Query optimization)

### Agregar después de crear tabla `carbon_transaction_ledger`

```sql
-- MEJORA: Índices compuestos para queries comunes

-- Para calcular balance por org
CREATE INDEX idx_carbon_ledger_org_movement 
ON carbon_transaction_ledger(organization_id, movement_type)
INCLUDE (amount_tons);  -- INCLUDE: PostgreSQL 11+

-- Para auditoría por org con fecha
CREATE INDEX idx_carbon_ledger_org_recorded 
ON carbon_transaction_ledger(organization_id, recorded_at DESC);

-- Para tracking de transacciones por referencia
CREATE INDEX idx_carbon_ledger_org_reference 
ON carbon_transaction_ledger(organization_id, reference_id);
```

### Por qué es importante

- **calculate_carbon_balance():** Query agrupa por movement_type - necesita índice compuesto
- **Auditoría:** Queries con WHERE organization_id AND recorded_at DESC - necesita índice
- **Deduplicación:** Verificación de reference_id duplicado - necesita índice

---

## Fix #4: Validación de Duplicate Params en x-signature (RECOMENDADA)

**Archivo:** `server/middleware/webhookSecurity.ts`  
**Línea:** 85-92  
**Severidad:** BAJA (Edge case)

### Problema

Si header contiene: `"ts=100,ts=200,v1=xxx"`, el último valor gana:
```typescript
// ACTUAL: Procesa ambos ts y el último (200) gana
// PROBLEMA: Potencial confusión en validación
```

### Fix Recomendado

```typescript
function parseXSignatureHeader(header: string): { ts?: string; v1?: string; error?: string } {
  const ts_values: string[] = [];
  const v1_values: string[] = [];

  const parts = header.split(',');
  
  for (const part of parts) {
    const [key, val] = part.split('=').map(s => s.trim());
    
    if (key === 'ts') ts_values.push(val);
    if (key === 'v1') v1_values.push(val);
  }

  // NUEVO: Validar que cada param aparece exactamente 1 vez
  if (ts_values.length !== 1) {
    return { error: `Expected 1 'ts' param, got ${ts_values.length}` };
  }
  if (v1_values.length !== 1) {
    return { error: `Expected 1 'v1' param, got ${v1_values.length}` };
  }

  return {
    ts: ts_values[0],
    v1: v1_values[0]
  };
}

// Uso en middleware:
const parsed = parseXSignatureHeader(xSignatureHeader);
if (parsed.error) {
  return res.status(400).json({
    error: 'INVALID_SIGNATURE_HEADER_FORMAT',
    message: parsed.error
  });
}

const ts = parsed.ts || '';
const v1 = parsed.v1 || '';
```

---

## Checklist de Implementación

### Fix #1 (CRÍTICA - Hacer ahora)
- [ ] Leer `crypto.timingSafeEqual()` en Node.js docs
- [ ] Implementar en `webhookSecurity.ts` línea 125
- [ ] Test con webhook válido
- [ ] Test con webhook inválido
- [ ] Verificar performance no degrada

### Fix #2 (RECOMENDADA - Próximo sprint)
- [ ] Implementar batch processing
- [ ] Test con 10k registros
- [ ] Verificar logs muestran batches
- [ ] Monitorear performance

### Fix #3 (RECOMENDADA - Próximo sprint)
- [ ] Agregar índices compuestos
- [ ] Verificar query plan con EXPLAIN
- [ ] Monitoreo de table size

### Fix #4 (RECOMENDADA - Próximo sprint)
- [ ] Implementar validación de duplicate params
- [ ] Agregar test cases
- [ ] Documentar edge case

---

## Timeline

- **Ahora:** Fix #1 (Timing attack) - 15 minutos
- **Antes de merge:** Tests de Fix #1
- **Post-merge Sprint 1:** Fix #2-#4

---

**Autor:** Kiro AI Security Review  
**Fecha:** 4 de Agosto, 2026
