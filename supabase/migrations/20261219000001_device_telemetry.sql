-- Wearable Bridge Fase A (docs/WEARABLE_BRIDGE_SPEC.md)
-- 1) device_type 'wearable' en devices_unified
ALTER TABLE devices_unified DROP CONSTRAINT IF EXISTS devices_unified_device_type_contract_check;
ALTER TABLE devices_unified
  ADD CONSTRAINT devices_unified_device_type_contract_check
  CHECK (device_type IN ('laptop', 'tv', 'tablet', 'phone', 'wearable', 'other'));

-- NOTA 2026-12-19: la tabla de series temporales de métricas NO es
-- `device_telemetry` — en remoto esa tabla es un snapshot de salud de
-- dispositivo (cpu_usage/memory_usage/network_status, esquema distinto al
-- staging_baseline local). La tabla canónica del contrato ts/metric/value
-- es `device_telemetry_samples` — ver 20261219000003_device_telemetry_samples.sql.
