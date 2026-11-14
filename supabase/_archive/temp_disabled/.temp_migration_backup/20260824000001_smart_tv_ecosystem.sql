-- Migration: 20260824000001_smart_tv_ecosystem.sql
-- Description: Core schema for ByeBut Universal Smart TV Ecosystem (Samsung, LG, Android TV, Fire TV, tvOS, Roku)

CREATE TABLE IF NOT EXISTS public.smart_tv_devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
    device_name TEXT NOT NULL,
    brand TEXT NOT NULL DEFAULT 'Generic', -- Samsung, LG, Sony, AndroidTV, FireTV, AppleTV, Roku
    model TEXT,
    os_type TEXT NOT NULL DEFAULT 'WebPWA', -- Tizen, webOS, AndroidTV, FireOS, tvOS, RokuOS, WebPWA
    ip_address TEXT,
    mac_address TEXT,
    pairing_code TEXT,
    is_paired BOOLEAN DEFAULT false,
    status TEXT NOT NULL DEFAULT 'online', -- online, offline, locked, ambient, curfew
    daily_limit_minutes INTEGER NOT NULL DEFAULT 90,
    bedtime_start TEXT NOT NULL DEFAULT '21:00',
    bedtime_end TEXT NOT NULL DEFAULT '07:00',
    pin_hash TEXT,
    cloud_adapter_type TEXT, -- smartthings, thinq, google_home, direct_lan
    cloud_device_id TEXT,
    cloud_access_token TEXT,
    last_heartbeat TIMESTAMPTZ DEFAULT now(),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.smart_tv_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    smart_tv_id UUID NOT NULL REFERENCES public.smart_tv_devices(id) ON DELETE CASCADE,
    start_time TIMESTAMPTZ NOT NULL DEFAULT now(),
    end_time TIMESTAMPTZ,
    duration_minutes NUMERIC(10, 2) NOT NULL DEFAULT 0,
    app_name TEXT DEFAULT 'TV Screen', -- YouTube, Netflix, Disney+, PrimeVideo, Gaming, Ambient
    co2_grams_avoided NUMERIC(10, 2) NOT NULL DEFAULT 0,
    mode TEXT NOT NULL DEFAULT 'active', -- active, ambient, locked
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.smart_tv_commands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    smart_tv_id UUID NOT NULL REFERENCES public.smart_tv_devices(id) ON DELETE CASCADE,
    command TEXT NOT NULL, -- lock, unlock, ambient, power_off, volume_limit, notify
    payload JSONB DEFAULT '{}'::jsonb,
    status TEXT NOT NULL DEFAULT 'pending', -- pending, delivered, executed, expired
    created_at TIMESTAMPTZ DEFAULT now(),
    executed_at TIMESTAMPTZ
);

-- Indexes for lightning performance
CREATE INDEX IF NOT EXISTS idx_smart_tv_devices_user_id ON public.smart_tv_devices(user_id);
CREATE INDEX IF NOT EXISTS idx_smart_tv_devices_org_id ON public.smart_tv_devices(organization_id);
CREATE INDEX IF NOT EXISTS idx_smart_tv_devices_pairing ON public.smart_tv_devices(pairing_code) WHERE is_paired = false;
CREATE INDEX IF NOT EXISTS idx_smart_tv_sessions_tv_id ON public.smart_tv_sessions(smart_tv_id);
CREATE INDEX IF NOT EXISTS idx_smart_tv_sessions_created ON public.smart_tv_sessions(created_at);
CREATE INDEX IF NOT EXISTS idx_smart_tv_commands_tv_status ON public.smart_tv_commands(smart_tv_id, status);

-- Enable RLS
ALTER TABLE public.smart_tv_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.smart_tv_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.smart_tv_commands ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can view and manage their own smart TVs"
    ON public.smart_tv_devices
    FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can view smart TV sessions for their devices"
    ON public.smart_tv_sessions
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.smart_tv_devices d
            WHERE d.id = smart_tv_sessions.smart_tv_id AND d.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can dispatch commands to their smart TVs"
    ON public.smart_tv_commands
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.smart_tv_devices d
            WHERE d.id = smart_tv_commands.smart_tv_id AND d.user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.smart_tv_devices d
            WHERE d.id = smart_tv_commands.smart_tv_id AND d.user_id = auth.uid()
        )
    );

-- Service Role Full Access
CREATE POLICY "Service role full access on smart_tv_devices"
    ON public.smart_tv_devices FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access on smart_tv_sessions"
    ON public.smart_tv_sessions FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access on smart_tv_commands"
    ON public.smart_tv_commands FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION public.handle_smart_tv_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS tr_smart_tv_updated_at ON public.smart_tv_devices;
CREATE TRIGGER tr_smart_tv_updated_at
    BEFORE UPDATE ON public.smart_tv_devices
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_smart_tv_updated_at();
