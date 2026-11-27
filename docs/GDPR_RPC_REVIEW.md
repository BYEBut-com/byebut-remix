# GDPR / COPPA — Revisión humana de RPCs de borrado

> **Estado**: pendiente de revisión humana. **NO aplicar** `20261127000002_missing_rpcs.sql`
> a prod sin resolver los hallazgos de este documento.
> **Fecha**: 2026-11-28 · **Alcance**: `supabase/migrations/20261127000002_missing_rpcs.sql`
> (sección 2 "Borrado de datos de menores" + sección 3 "deletion_requests") y sus callers:
> `server/services/minorDataDeletionService.ts`, `server/services/deletionService.ts`,
> `server/integration/gdprSecurityIntegration.ts`.
>
> **Contexto**: estas funciones existen en prod creadas a mano (lógica desconocida).
> La migración las recrea con `CREATE OR REPLACE` best-effort → **pisa la definición
> real de prod**. Antes de aplicar: `\df+ public.<fn>` en prod y comparar.

---

## 1. Inventario de funciones y qué hacen HOY (versión migración)

| Función                                                                   | Qué hace                                                                                                                     | Hard/soft delete                               | Auth check interno                                 |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------- |
| `request_minor_data_deletion(user_id, requested_by, reason)`              | `UPDATE profiles` → `soft_deleted=true`, `soft_deleted_at`, `data_retention_until=now()+30d`                                 | Soft (flag)                                    | **NINGUNO**                                        |
| `check_retention_policies()`                                              | `SELECT` de `profiles WHERE is_minor` con policy/retention/action calculados                                                 | — (read)                                       | **NINGUNO**                                        |
| `permanent_minor_data_deletion(user_id)`                                  | `DELETE child_profiles WHERE parent_user_id=user` + `UPDATE profiles` (`permanently_deleted_at`, `display_name='[deleted]'`) | **Hard delete parcial** + pseudo-anonimización | **NINGUNO**                                        |
| `create_deletion_request(user_id, requested_by, grace_days, admin_notes)` | `INSERT deletion_requests` status `'pending'`, `grace_period_ends_at`/`scheduled_deletion_at`                                | —                                              | **NINGUNO**                                        |
| `cancel_deletion_request(request_id, cancelled_by, reason)`               | `UPDATE` status→`'cancelled'` si estaba pending/processing                                                                   | —                                              | **NINGUNO** (cualquiera cancela cualquier request) |
| `process_pending_deletions()`                                             | Marca `'completed'` los requests vencidos (`FOR UPDATE SKIP LOCKED`)                                                         | **NO borra datos** — solo cambia status        | **NINGUNO**                                        |

**Riesgo transversal — SECURITY DEFINER sin auth check**: en Supabase, las funciones
de `public` heredan `EXECUTE` para `anon`/`authenticated` por default privileges.
Si prod no las revocó, **cualquier usuario autenticado puede**:

- soft-deletear a OTRO usuario (`request_minor_data_deletion` ni siquiera valida
  `is_minor` adentro — confía en el caller);
- anonimizar el perfil de cualquier usuario y borrar sus `child_profiles`
  (`permanent_minor_data_deletion`);
- listar todos los menores de la plataforma (`check_retention_policies`);
- cancelar requests ajenos (`cancel_deletion_request` no valida ownership).

**Checklist**: ☐ verificar `proacl` de cada función en prod
(`select proname, proacl from pg_proc where pronamespace='public'::regnamespace`)
y agregar `REVOKE EXECUTE ... FROM anon, authenticated` + `GRANT EXECUTE ... TO service_role`
(o auth check `auth.uid() = user_id_param` donde aplique) en la migración.

---

## 2. `request_minor_data_deletion` — hallazgos

1. **`reason_param` y `requested_by_param` se ACCEPTAN pero NUNCA se usan** en el
   cuerpo de la función (el UPDATE solo toca soft_deleted/retention/updated_at).
   El motivo del borrado queda solo en `audit_log` (best-effort, si auditLog falla
   se pierde). → Decidir: persistir en `profiles.deletion_reason` /
   `deletion_requested_by` (columnas que el service espera — ver §5) o en una tabla
   de solicitudes.
2. **Grace period hardcodeado a 30 días** (`now() + INTERVAL '30 days'`), pero el
   service calcula `gracePeriodDays` por tipo de requester: `immediate`/`legal_authority`→0,
   `parent`→7, resto→30 (`minorDataDeletionService.ts:113-120`) y **no lo pasa a la RPC**
   (la firma no lo admite). Resultado: un pedido "immediate" reporta borrado inmediato
   al usuario pero la DB retiene 30 días; un pedido de padre reporta 7 días pero
   `data_retention_until` queda en 30. → Agregar parámetro `grace_period_days_param`
   o alinear la semántica.
3. **No valida `is_minor` ni `soft_deleted` dentro de la función** — doble-submit o
   llamada directa sobre un adulto la marca igual (el service chequea antes, pero la
   función es la última línea de defensa y es SECURITY DEFINER).
4. `soft_deleted_at` devuelto siempre `now()` aunque el UPDATE no matchee ninguna fila
   (`WHERE id = user_id_param` sin FOUND check) → el service reporta éxito para
   usuarios inexistentes.

## 3. `permanent_minor_data_deletion` — hallazgos (la más riesgosa)

1. **Alcance de borrado probablemente incorrecto para el caso de uso real.**
   Borra `child_profiles WHERE parent_user_id = user_id_param` — o sea, borra los
   hijos DEL MENOR (si el menor tuviera hijos). La fila de `child_profiles` DEL
   menor la posee su `parent_user_id` = el padre, no el menor → **el perfil de
   menor en child_profiles sobrevive** (huérfano). Hay que decidir la dirección
   correcta del borrado: ¿el "menor" es `profiles.id` (auth user) o
   `child_profiles.id`? El service itera `profiles.is_minor=true` → el objetivo es
   el auth user del menor.
2. **NO borra (huérfanos potenciales de PII del menor)**:
   - `auth.users` (email, teléfono) — solo se anonimiza `profiles.display_name`.
   - `profiles.email`, `birth_date`, `avatar_url` y demás PII — quedan intactos
     (COPPA/GDPR exigen más que `'[deleted]'` en display_name).
   - `devices_unified`/`child_devices` (owner_id/user_id/child_profile_id),
     `screen_time_*`, `family_state`, `xp_transactions`, `kid_habits`,
     `family_challenges`, `medals_of_honor`, `family_members`, `family_messages`,
     `device_rules`, `enforcement_rules`, `screen_time_sessions`,
     `screen_time_daily_summary`, `verification_codes`, `deletion_requests`,
     `parental_consent*`, `audit_log`/`admin_audit_log`, datos carbon/
     gamificación. **Inventario completo de tablas con `user_id`/`owner_id`/
     `child_profile_id`/`parent_user_id` pendiente** — el service actual
     (`processPermanentMinorDeletions`) llama esta RPC por cada menor vencido,
     así que el alcance real de "borrado permanente" es lo que esta función haga.
3. **Hard delete sin salvaguarda**: `DELETE child_profiles` es irreversible y no
   deja tombstone; si la función se llama por error sobre un adulto (sin auth
   check ni is_minor check) destruye datos. → Agregar guard `is_minor` +
   `soft_deleted` + `data_retention_until <= now()` DENTRO de la función.
4. **Order of deletion**: borra child_profiles ANTES de marcar profiles — si el
   UPDATE falla, quedaron hijos borrados y perfil vivo. Envolver en transacción
   implícita (ya lo es, plpgsql atómico) pero el orden lógico debería ser:
   verificar elegibilidad → anonimizar/borrar datos del menor → tombstone → audit.
5. `anonymized := true` se devuelve siempre aunque el UPDATE no matchee fila.

## 4. `check_retention_policies` — hallazgos

1. Hardcodea `policy='coppa_minor_data_retention'` e ignora la columna
   `profiles.data_retention_policy` que `setMinorRetentionPolicy` escribe
   (valores: `standard_18`, `parental_request`, `legal_hold`, etc.) → la vista de
   "menores con políticas" no refleja la política real configurada.
2. `action_required` solo mira `data_retention_until`/`soft_deleted`; no considera
   `data_retention_policy='legal_hold'` (que el service trata como "sin expiración").
3. Devuelve `user_id` de TODOS los menores a cualquier caller → PII mínima pero
   sensible; verificar grant (§1).
4. `retention_until` puede ser NULL → el service enriquece igual; OK pero el
   consumer debe manejar null (ya lo hace).

## 5. `deletion_requests` / create / cancel / process — hallazgos

1. **Columnas que el service espera y la migración NO agrega**:
   `getMinorDeletionStatus` y `cancelMinorDeletion` leen/escriben en `profiles`:
   `deletion_requested_by`, `deletion_reason`, `data_retention_policy`
   (`minorDataDeletionService.ts:210,298,396`). La migración solo agrega
   `is_minor, soft_deleted, soft_deleted_at, permanently_deleted_at,
data_retention_until, birth_date` → en fresh-install esos SELECT/UPDATE
   fallan (column does not exist). → Agregar los 3 ALTER COLUMN faltantes
   (o confirmar que existen en prod y versionarlos).
2. **CHECK de status**: ghost (`20261124000000`) define
   `CHECK (status IN ('pending','in_progress','completed','failed'))` inline →
   nombre autogenerado `deletion_requests_status_check` (probable, verificar
   `\d deletion_requests` en prod). La migración hace
   `DROP CONSTRAINT IF EXISTS deletion_requests_status_check` + ADD con valores
   ampliados (`pending_deletion`,`processing`,`cancelled`). **Si en prod el
   constraint tiene otro nombre** (creado a mano), el DROP no lo agarra y queda
   un SEGUNDO check restrictivo que rechaza 'cancelled' → bug silencioso.
   → Verificar nombre real del constraint antes de aplicar.
3. **`process_pending_deletions` marca 'completed' SIN purgar datos** — decisión
   conservadora documentada en la migración. Riesgo GDPR: un request de
   "derecho al olvido" queda `completed` pero los datos del usuario siguen ahí
   → **falso cumplimiento**. Opciones: (a) renombrar status a
   `'purge_pending'` hasta que exista el job de borrado real; (b) implementar el
   purge multi-tabla; (c) documentar que el cron real de prod hace el DELETE y
   esta función es solo el marcador (verificar `\df+` en prod).
   Además el `details` jsonb devuelve los ids "para que un job los procese" —
   pero NADIE consume ese jsonb hoy (el service lee `processed_count`).
4. **`cancel_deletion_request` no valida ownership**: cualquier caller cancela
   cualquier request por id. El gdpr integration pasa `userId` como
   `cancelled_by` pero la función no verifica que `cancelled_by` sea el dueño
   del request (`deletion_requests.user_id`). → Agregar check o documentar que
   solo service_role debe ejecutarla.
5. **`create_deletion_request` no deduplica**: el service chequea duplicados
   antes (`deletionService.ts:43-55`), pero la función misma permite N requests
   activos para el mismo user → doble request si dos callers compiten.
   Considerar unique parcial `(user_id) WHERE status IN (activos)`.
6. **`deletion_requests.user_id` tiene `ON DELETE SET NULL`** (FK a profiles)
   y `email NOT NULL` — coherente con create (email desde profiles o ''). OK.
7. **gdprSecurityIntegration llama posicional** `create_deletion_request($1,'user',7)`
   y `cancel_deletion_request($1,$2)` — la firma unificada con defaults los
   cubre, pero si prod tiene OTRA firma (p.ej. ordered differently o con más
   params sin default), el `CREATE OR REPLACE` cambia la firma → los callers
   posicionales se rompen o crean overload ambiguo. → `\df` en prod ANTES.

## 6. Soft-delete vs hard-delete — resumen para decidir

| Capa                             | Estado actual (migración)                        | Recomendación                                                                                                                                    |
| -------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `request_minor_data_deletion`    | soft flag + retention 30d                        | OK como fase 1; agregar grace param + persistir reason                                                                                           |
| `check_retention_policies`       | read-only                                        | OK; alinear con `data_retention_policy` real                                                                                                     |
| `permanent_minor_data_deletion`  | hard delete child_profiles + pseudo-anon profile | **REESCRIBIR**: definir inventario de tablas del menor, hard-delete o anonimización por tabla, guard is_minor+retention vencido, tombstone/audit |
| `process_pending_deletions`      | marca completed sin purge                        | **NO deployar como "borrado"** hasta tener purge real o renombrar status                                                                         |
| `create/cancel_deletion_request` | bookkeeping                                      | OK con auth/ownership check + dedup                                                                                                              |

## 7. Orden de borrado recomendado (para la reescritura futura)

1. Verificar elegibilidad (is_minor O request GDPR válido, retention vencido o
   immediate, sin legal_hold).
2. Snapshot/audit de lo que se va a borrar (audit_log inmutable).
3. Hard-delete de tablas de dominio del menor (child_profiles correcto,
   devices_unified/child_devices del menor, screen_time__, family__,
   xp_*, device_rules/enforcement) — orden hijos→padres por FKs.
4. Anonimización de profiles (email→hash/borrado, display_name, birth_date,
   avatar) — decidir si email se conserva hasheado para dedup legal.
5. `auth.users` delete vía `auth.admin.deleteUser` (service-side, nunca desde
   la función SQL salvo service_role).
6. Tombstone en deletion_requests con `completed_at` + evidencia.
7. TODO dentro de una transacción o con saga compensable — hoy cada paso es
   best-effort y un fallo a mitad deja estado inconsistente.

## 8. Acciones pendientes antes de aplicar la migración

- [ ] `\df+` de las 6 funciones en prod → comparar con esta migración (posibles
      sobrescrituras de lógica real).
- [ ] `proacl`/grants → revoke anon/authenticated, grant service_role.
- [ ] Nombre real del CHECK de `deletion_requests.status` en prod.
- [ ] Confirmar existencia de `profiles.deletion_requested_by`,
      `deletion_reason`, `data_retention_policy` en prod (el service las usa).
- [ ] Decidir alcance real de `permanent_minor_data_deletion` (§3.2 inventario).
- [ ] Decidir si `process_pending_deletions` necesita purge real (§5.3).
- [ ] Alinear grace period RPC ↔ service (§2.2) y persistir reason (§2.1).
