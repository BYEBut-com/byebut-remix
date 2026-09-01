-- Migration: Device Telemetry Storage
-- Created: 2026-08-31
-- Purpose: Tabla para almacenar telemetría de devices (storage mode cloud/hybrid)

-- Create device_telemetry table
CREATE TABLE IF NOT EXISTS public.device_telemetry (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    device_id TEXT NOT NULL,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    cpu_usage REAL,
    memory_usage REAL,
    network_status TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_device_telemetry_device_id 
ON public.device_telemetry(device_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_device_telemetry_user_id 
ON public.device_telemetry(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_device_telemetry_created_at 
ON public.device_telemetry(created_at DESC);

-- RLS: Un usuario solo puede ver telemetría de SUS devices
ALTER TABLE public.device_telemetry ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own device telemetry"
ON public.device_telemetry
FOR SELECT
USING (
    auth.uid() = user_id
);

CREATE POLICY "Users can insert telemetry for their own devices"
ON public.device_telemetry
FOR INSERT
WITH CHECK (
    auth.uid() = user_id
);

-- Service role can do anything (para backend)
CREATE POLICY "Service role has full access to device_telemetry"
ON public.device_telemetry
FOR ALL
USING (
    current_setting('request.jwt.claims', true)::json->>'role' = 'service_role'
);

-- Updated_at trigger
CREATE TRIGGER update_device_telemetry_updated_at
BEFORE UPDATE ON public.device_telemetry
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- Retention policy: Auto-delete telemetry older than 90 days
-- (Opcional: puede ejecutarse via pg_cron o cleanup job manual)
COMMENT ON TABLE public.device_telemetry IS 
'Telemetría de dispositivos. Auto-delete después de 90 días. Usado en storage modes cloud/hybrid.';
