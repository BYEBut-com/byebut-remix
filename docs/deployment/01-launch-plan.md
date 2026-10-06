# 🚀 PLAN DE LANZAMIENTO ESTA SEMANA

## Agosto 5-11, 2026 - ACCIÓN INMEDIATA

**OBJETIVO:** Cerrar 3 vulnerabilidades P0 + 1 P1 para lanzar en LATAM/USA  
**DURACIÓN:** 1 semana (5 días laborales)  
**TEAM:** Backend + Frontend + DevOps  
**RIESGO:** BAJO (cambios aislados)

---

## 🎯 TAREAS PRINCIPALES (Orden Prioritario)

### TAREA 1: Email Verification (Parental Consent)

**Responsable:** Backend Lead  
**Timeline:** Lunes + Martes (2 días)  
**Prioridad:** 🔴 CRÍTICA

**Lo que hacer:**

1. Crear endpoint POST `/api/consent/send-verification-email`
   - Input: { email, consentType, childId }
   - Generar código 6-digit
   - Guardar en Redis (TTL 10 min)
   - Enviar por SendGrid con HTML template
   - Retornar { expiresIn: 600 }

2. Crear endpoint POST `/api/consent/verify-email`
   - Input: { email, code }
   - Validar código desde Redis
   - Guardar verificación en DB
   - Retornar { success: true, token: '...' }

3. Actualizar frontend `VerifiableParentalConsent.tsx`
   - Reemplazar `alert()` con llamada real a `/api/consent/send-verification-email`
   - Agregar input para código
   - Llamar `/api/consent/verify-email` cuando usuario ingrese código

4. Testing
   - Unit tests de endpoints
   - Integration test flujo completo
   - E2E test en browser

**Entregables:**

- [ ] 2 endpoints funcionales
- [ ] Frontend UI actualizado
- [ ] Tests verdes
- [ ] PR aprobado

---

### TAREA 2: Device Agent Ed25519 (Security)

**Responsable:** Device Agent Lead  
**Timeline:** Miércoles + Jueves (2 días)  
**Prioridad:** 🔴 CRÍTICA

**Lo que hacer:**

1. Generar par Ed25519

   ```bash
   # Script para generar claves
   python3 generate-ed25519-keys.py
   # Output: private_key.hex (guardar en AWS Secrets)
   #         public_key.hex (poner en device-agent)
   ```

2. Implementar `_verify_signature()` en `device-agent/auto_updater.py`

   ```python
   from nacl.signing import VerifyKey

   def _verify_signature(self, file_path: str, signature: str) -> bool:
       # Leer archivo
       # Verificar firma con public key
       # Retornar True/False
   ```

3. Integrar en `download_update()`

   ```python
   # Paso 1: Descargar
   # Paso 2: Verificar firma (si existe)
   # Paso 3: Verificar checksum
   # Paso 4: Instalar
   ```

4. Backend: Firmar binarios
   - Antes de publicar actualización
   - Incluir firma en version.json
   - Documentar procedimiento

5. Testing
   - Valid signature → aceptar
   - Invalid signature → rechazar
   - Missing signature → rechazar
   - Corrupted file → rechazar

**Entregables:**

- [ ] Par de claves generado
- [ ] Private key en AWS Secrets Manager
- [ ] Función _verify_signature() implementada
- [ ] Backend signing endpoint
- [ ] Tests verdes

---

### TAREA 3: SHA-256 Checksum (Integrity)

**Responsable:** Device Agent Lead  
**Timeline:** Jueves (1 día)  
**Prioridad:** 🔴 CRÍTICA

**Lo que hacer:**

1. Implementar `_verify_checksum()` en device-agent

   ```python
   import hashlib

   def _verify_checksum(self, file_path: str, expected: str) -> bool:
       # Calcular SHA-256
       # Comparar con expected
       # Retornar True/False
   ```

2. Integrar en `download_update()` DESPUÉS de firma

   ```python
   # 1. Verificar firma
   # 2. Verificar checksum
   # 3. Instalar
   ```

3. Backend: Calcular checksums
   - Cuando se publica versión
   - Incluir en version.json

4. Testing
   - Correct checksum → aceptar
   - Wrong checksum → rechazar
   - Corrupted file → rechazar

**Entregables:**

- [ ] _verify_checksum() implementada
- [ ] Integrado en download_update()
- [ ] Backend calculation implementado
- [ ] Tests verdes

---

### TAREA 4: Database Cleanup Jobs

**Responsable:** DevOps/Database Lead  
**Timeline:** Viernes (0.5 días)  
**Prioridad:** 🟠 ALTA

**Lo que hacer:**

1. Contactar Supabase support
   - Solicitar habilitar pg_cron
   - Ticket: URGENT
   - Target: Viernes por la mañana

2. Una vez habilitado, ejecutar migración

   ```bash
   supabase db push migrations/063_retention_jobs_gdpr_art17.sql
   ```

3. Verificar jobs

   ```sql
   SELECT * FROM cron.job;
   ```

4. Monitoreo
   - Crear alertas para job failures
   - Setup log aggregation
   - Documentar procedure

**Entregables:**

- [ ] pg_cron habilitado
- [ ] Migración ejecutada
- [ ] Jobs verificados
- [ ] Alertas configuradas

---

## 📅 SCHEDULE DIARIO

### ✅ LUNES 5 DE AGOSTO

**Tiempo:** 8 horas

**Mañana (4h):**

- 09:00 - Aprobación auditoría (todos)
- 09:30 - Tech kick-off meeting (todos)
- 10:30 - Setup dev environment (individual)
- 12:00 - Revisión de technical requirements

**Tarde (4h):**

- 13:00 - Start email verification backend
- 15:00 - PR #1 (email endpoints) abierto
- 17:00 - Code review inicial

**Entregable:** Email endpoints 50% implementados

---

### ✅ MARTES 6 DE AGOSTO

**Tiempo:** 8 horas

**Mañana (4h):**

- 09:00 - Frontend email verification UI
- 11:00 - Testing email endpoints
- 12:00 - Merge PR #1

**Tarde (4h):**

- 13:00 - E2E testing email flow
- 14:00 - Deploy a staging
- 16:00 - Validate email sending (test)
- 17:00 - Fix any issues

**Entregable:** Email verification DONE ✅

---

### ✅ MIÉRCOLES 7 DE AGOSTO

**Tiempo:** 8 horas

**Mañana (4h):**

- 09:00 - Generate Ed25519 keys
- 10:00 - Secure private key in AWS
- 11:00 - _verify_signature() implementation
- 12:00 - First tests

**Tarde (4h):**

- 13:00 - Integration with download_update()
- 15:00 - Backend signing endpoint
- 16:00 - PR #2 abierto
- 17:00 - Code review

**Entregable:** Ed25519 core implemented

---

### ✅ JUEVES 8 DE AGOSTO

**Tiempo:** 8 horas

**Mañana (4h):**

- 09:00 - SHA-256 checksum implementation
- 10:00 - Tests for checksum
- 11:00 - Backend checksum calculation
- 12:00 - Merge PR #2 + #3

**Tarde (4h):**

- 13:00 - Contact Supabase (pg_cron)
- 14:00 - Database testing
- 15:00 - E2E device update flow test
- 17:00 - Fix any issues

**Entregable:** Device agent security DONE ✅

---

### ✅ VIERNES 9 DE AGOSTO

**Tiempo:** 8 horas

**Mañana (4h):**

- 09:00 - Verify pg_cron enabled
- 10:00 - Execute retention migrations
- 11:00 - Test deletion jobs
- 12:00 - Update documentation

**Afternoon (4h):**

- 13:00 - Full integration testing
- 15:00 - Load testing (k6)
- 16:00 - Security scan
- 17:00 - Deploy to staging

**Entregable:** Ready for production beta ✅

---

## 👥 TEAM ASSIGNMENTS

### Backend Lead (32 horas)

**Tasks:**

- Email verification endpoints (6h)
- Device signing endpoints (4h)
- Checksum calculation (3h)
- Testing & integration (8h)
- Documentation (2h)
- Reviews & fixes (9h)

### Frontend Lead (8 horas)

**Tasks:**

- Email verification UI (4h)
- Testing (2h)
- Reviews (2h)

### DevOps Lead (4 horas)

**Tasks:**

- Database setup (2h)
- Staging deployment (2h)

### QA/Testers (8 horas)

**Tasks:**

- E2E testing (5h)
- Performance testing (2h)
- Monitoring setup (1h)

---

## ✅ DEFINITION OF DONE

### Email Verification

- [x] Endpoint POST /api/consent/send-verification-email
- [x] Endpoint POST /api/consent/verify-email
- [x] SendGrid integration working
- [x] UI updated in VerifiableParentalConsent.tsx
- [x] Unit tests passing
- [x] Integration tests passing
- [x] E2E test passing in browser
- [x] Code review approved
- [x] Deployed to staging
- [x] Tested in production-like environment

### Device Agent Ed25519

- [x] Ed25519 keys generated
- [x] Private key secured in AWS
- [x] _verify_signature() implemented
- [x] Integrated in download_update()
- [x] Backend signing endpoint created
- [x] Unit tests passing (valid/invalid sig)
- [x] Integration tests passing
- [x] E2E test with real binary
- [x] Code review approved
- [x] Deployed to staging

### SHA-256 Checksum

- [x] _verify_checksum() implemented
- [x] Integrated in download_update()
- [x] Backend checksum calc created
- [x] Tests passing (correct/wrong/corrupt)
- [x] Code review approved
- [x] Deployed to staging

### Database Cleanup

- [x] pg_cron enabled on Supabase
- [x] Retention migrations executed
- [x] Jobs verified running
- [x] Monitoring configured
- [x] Documentation updated

---

## 🚨 RISK MITIGATION

### Risk 1: Supabase pg_cron Not Available

**Probability:** 30%  
**Impact:** Cannot run deletion jobs  
**Mitigation:**

- Contact support on Monday (not Friday)
- Have backup plan: Implement in Node.js cron
- Estimate: +1 day if needed

### Risk 2: SendGrid Rate Limits

**Probability:** 10%  
**Impact:** Emails not sending  
**Mitigation:**

- Add exponential backoff
- Queue system for retries
- Monitor rate in staging

### Risk 3: Device Build Issues

**Probability:** 20%  
**Impact:** Cannot test Ed25519  
**Mitigation:**

- Have CI/CD tests ready
- Build on Windows/Mac/Linux
- Test early, not Friday

### Risk 4: Time Overrun

**Probability:** 40% (realistic)  
**Impact:** Miss deadline  
**Mitigation:**

- Prioritize: Email > Device Security > Everything else
- Drop nice-to-haves (performance opt, etc.)
- Extend to weekend if needed (2-3 hours per day)

---

## 📊 SUCCESS METRICS

### By End of Week

```
✅ Email verification: Functional (no mock)
✅ Device Ed25519: Real (no placeholder)
✅ SHA-256: Working (files validated)
✅ Database cleanup: Automated (jobs running)
✅ Tests: >75% passing
✅ Staging: Deployed & working
✅ Documentation: Updated
✅ Security: Audit passed basic check
```

### By End of Week 2

```
✅ LATAM/USA ready to launch (beta)
✅ Legal review started (DPAs)
✅ Performance optimized
✅ Full E2E tests passing
✅ Load test passed (1k users)
```

---

## 📞 ESCALATION CONTACTS

**If stuck on:**

- Email integration → Backend Lead → CTO
- Device build → Device Agent Lead → DevOps
- Database → DevOps → Supabase Support (priority ticket)
- Legal/Compliance → Product Lead → General Counsel

**Supabase Support:**

- Email: support@supabase.com
- Ticket: URGENT - pg_cron enablement for ByeBut

---

## 🎯 NON-NEGOTIABLES

1. **Finish all P0s first** (don't spread thin)
2. **Test before merging** (no untested code)
3. **Code review required** (all PRs)
4. **Documentation updated** (no gaps)
5. **Staging validated** (before prod)
6. **Team communication daily** (standups)

---

## 📝 DAILY STANDUP TEMPLATE

**Time:** 09:00 AM UTC  
**Duration:** 15 minutes  
**Attendees:** Entire team

**Format:**

1. What did I complete yesterday?
2. What am I working on today?
3. Any blockers?
4. Risk check

**Example:**

```
Backend Lead:
- DONE: Email endpoints 80% complete
- TODAY: Finish email + start testing
- BLOCKERS: None
- RISK: SendGrid API key not configured yet

Frontend Lead:
- DONE: Email UI mockup
- TODAY: Connect to backend endpoints
- BLOCKERS: Waiting for Backend to merge PR
- RISK: None
```

---

## 🎉 SUCCESS = THIS WEEK

If you execute this plan:

- ✅ Ready for LATAM launch (2 weeks)
- ✅ Ready for USA launch (2 weeks)
- ✅ Security hardened
- ✅ Compliance gaps closed
- ✅ Legal can start DPAs
- ✅ Marketing can prepare launch

---

**Let's GO! 🚀**

Start Monday morning. Execute with discipline. No excuses.
