-- Arita Fase 3 — Embodiment (docs/ARITA_SPEC.md §Fase 3, análisis
-- docs/ARITA_ROBOTICS_2026-12-19.md).
--
-- 1) device_type 'robot' en devices_unified (mismo patrón que 'wearable'
--    en 20261219000001_device_telemetry.sql).
ALTER TABLE devices_unified DROP CONSTRAINT IF EXISTS devices_unified_device_type_contract_check;
ALTER TABLE devices_unified
  ADD CONSTRAINT devices_unified_device_type_contract_check
  CHECK (device_type IN ('laptop', 'tv', 'tablet', 'phone', 'wearable', 'robot', 'other'));

-- 2) Comandos de actuación robotica en device_commands.
--    La constraint real de prod es device_commands_command_check sobre la
--    columna `command` (fix 20261202000001). El ghost-restore
--    (20261124000000) define una forma vieja con columna `type` — el DO block
--    cubre ambas para que la migración aplique en cualquier entorno.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'device_commands' AND column_name = 'command'
  ) THEN
    ALTER TABLE public.device_commands DROP CONSTRAINT IF EXISTS device_commands_command_check;
    ALTER TABLE public.device_commands
      ADD CONSTRAINT device_commands_command_check
      CHECK (command = ANY (ARRAY[
        'reboot','shutdown','lock','unlock','screenshot','restart_agent','update_config','custom',
        'pause','resume','set_curfew',
        -- Arita embodiment:verbs de actuación (params JSONB lleva el detalle:
        -- actuate {joint|actuator, value, unit}, navigate {target}, gesture {name})
        'actuate','navigate','gesture','emergency_stop'
      ]));
  ELSIF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'device_commands' AND column_name = 'type'
  ) THEN
    ALTER TABLE public.device_commands DROP CONSTRAINT IF EXISTS device_commands_type_check;
    ALTER TABLE public.device_commands
      ADD CONSTRAINT device_commands_type_check
      CHECK (type = ANY (ARRAY[
        'pause','resume','set_curfew','unlock',
        'actuate','navigate','gesture','emergency_stop'
      ]));
  END IF;
END $$;
