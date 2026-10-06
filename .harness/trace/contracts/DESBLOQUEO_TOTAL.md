# Contract — Desbloqueo Total de Features Bloqueadas

**Fecha inicio**: 2026-08-31 15:30 UTC  
**Solicitante**: Humano (URGENTE)  
**Agente**: Kiro

---

## Goal (1 frase)

Habilitar TODAS las features/componentes/servicios/scripts que quedaron bloqueados por migración Supabase, demo deadline, o estado "deprecated pero usado", dejando la app 100% funcional y coherente.

---

## Non-goals (mínimo 3)

1. ❌ NO tocar specs de valoración financiera (fuera de scope)
2. ❌ NO cambiar lógica de negocio existente (solo habilitar)
3. ❌ NO borrar código "por si acaso" — si está en el repo, se usa o se archiva conscientemente
4. ❌ NO hacer refactors arquitectónicos (solo conectar lo desconectado)

---

## In-scope files (paths reales)

### 1. Servicios Deprecated → Migrar o Activar

- `server/services/deviceService.ts` (deprecated → migrar calls a `deviceRegistration.ts`)
- `server/services/mercadoPago/checkout.ts` (deprecated → migrar a `orders.ts`)

### 2. Componentes Huérfanos → Importar donde corresponda

- `landing-next/src/components/admin/RoleManager.tsx`
- `landing-next/src/components/dashboard/LegacyDeviceCard.tsx`
- `landing-next/src/components/payment/CryptoPayment.tsx`
- `landing-next/src/components/upsell/InAppPurchaseModal.tsx`
- `landing-next/src/components/security/TwoFactorSetup.tsx`

### 3. TODOs Pendientes → Implementar

- `device-agent/main.py:442` — Fetch pending commands
- `device-agent/main.py:451-453` — CPU/RAM/disk metrics
- `server/services/parentalConsent.ts:344` — Email verification
- `server/services/emailService.ts:37` — SendGrid integration
- `server/services/enterpriseSSO.ts:256` — LDAP auth
- `server/services/backupCronJob.ts:66` — Backup alerts

### 4. Scripts Huérfanos → Agregar a package.json

- `scripts/smoke-test-curl.sh`
- `scripts/smoke-test-health.{ps1,sh}`
- `scripts/smoke-test-storage-modes.{ps1,sh}`
- `scripts/analyzeAuthErrors.ts`
- `scripts/diagnoseSupabase.ts`
- `scripts/verify-*.ts` (5 archivos)

### 5. Migraciones Supabase → Verificar coherencia

- `supabase/migrations/` — Verificar que `devices_unified` es la tabla canónica
- Asegurar que NO hay código usando tablas legacy directamente

---

## Out-of-scope (NO tocar)

- ❌ Rust sidecar experimental agents (ya funcionan, no tocar)
- ❌ Specs de valoración DCF (fuera de scope producto)
- ❌ Docs en `docs/archive/` (históricos)
- ❌ Config de CI/CD (ya configurado)

---

## Aceptación (comandos)

### Test 1: Servicios deprecated migrados

```bash
# NO debe haber referencias a deviceService.ts (deprecated)
grep -r "from.*deviceService" server/routes/ server/services/
# Expected: 0 resultados (migrado a deviceRegistration)

# NO debe haber referencias a checkout.ts (deprecated)
grep -r "from.*checkout" server/routes/
# Expected: 0 resultados (migrado a orders)
```

### Test 2: Componentes huérfanos importados

```bash
# RoleManager debe estar importado en admin pages
grep -r "RoleManager" landing-next/src/app/admin/

# TwoFactorSetup debe estar importado en settings
grep -r "TwoFactorSetup" landing-next/src/app/
```

### Test 3: TODOs implementados

```bash
# pending_commands debe tener lógica real
grep -A5 "pending_commands" device-agent/main.py | grep -v "TODO"

# CPU metrics debe tener psutil calls
grep "psutil.cpu_percent" device-agent/main.py
```

### Test 4: Scripts en package.json

```bash
# Smoke tests en package.json
grep "smoke:health" server/package.json
grep "smoke:storage" server/package.json
grep "verify:rls" server/package.json
```

### Test 5: Typecheck pasa

```bash
cd server && npm run type-check
cd landing-next && npm run type-check
```

---

## Rollback (plan)

Si algo falla crítico:

1. `git stash` (guarda cambios)
2. `git checkout HEAD~1` (vuelve al commit anterior)
3. Review logs: `git diff HEAD~1 HEAD`
4. Fix selectivo del issue
5. Re-apply con `git stash pop`

**Backup antes de empezar**:

```bash
git add -A
git commit -m "WIP: antes de desbloqueo total"
git branch backup-pre-desbloqueo
```

---

## Presupuesto

**Archivos a modificar**: ~30-40

- 2 servicios deprecated (migrar calls)
- 5 componentes huérfanos (importar)
- 12 TODOs pendientes (implementar)
- 10 scripts huérfanos (agregar a package.json)
- 5 archivos de rutas/imports (conectar)

**Tiempo estimado**: 4-6 horas

**Riesgo**: MEDIO (tocar servicios en uso, pero con tests como safety net)

---

## Success Criteria

1. ✅ 0 servicios deprecated referenciados (migrados a nuevos)
2. ✅ 0 componentes huérfanos sin importar (todos usados o archivados)
3. ✅ 0 TODOs bloqueantes en código crítico (pending commands, metrics, emails)
4. ✅ 100% scripts en package.json o explícitamente archivados
5. ✅ Typecheck pasa en server + frontend
6. ✅ Smoke tests ejecutables desde `npm run`

---

**Contract aprobado**: Empezar ejecución
