-- Continuación de 20261230210000_audit_log_reconcile: la tabla legacy traía
-- dos CHECK constraints del schema admin-audit que invalidan los inserts
-- canonicos de seguridad:
--   audit_log_action_check: action IN ('INSERT','UPDATE','DELETE')
--   audit_action_context:   reglas old_value/new_value según action
-- Los writers reales usan action como string libre ('verification_timeout',
-- 'replay_attack_prevented') o directamente no la envian. Tabla vacía,
-- ningún reader depende de estas reglas → se eliminan.

alter table public.audit_log
  drop constraint if exists audit_action_context,
  drop constraint if exists audit_log_action_check;

notify pgrst, 'reload schema';
