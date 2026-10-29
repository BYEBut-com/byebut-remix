-- Migration: subscription_events table with RLS
-- Created: 2026-09-01
-- Purpose: Tabla para registrar eventos del ciclo de vida de suscripciones
-- Requirements: 1.6, 11.1

-- Create subscription_events table
CREATE TABLE IF NOT EXISTS public.subscription_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subscription_id TEXT NOT NULL,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL CHECK (event_type IN (
        'created',
        'upgraded',
        'downgraded',
        'cancelled',
        'renewed',
        'trial_started',
        'trial_expiring'
    )),
    plan_from TEXT,
    plan_to TEXT,
    reason TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_subscription_events_user_id 
ON public.subscription_events(user_id);

CREATE INDEX IF NOT EXISTS idx_subscription_events_created_at 
ON public.subscription_events(created_at);

-- Composite index for common query patterns
CREATE INDEX IF NOT EXISTS idx_subscription_events_user_created 
ON public.subscription_events(user_id, created_at DESC);

-- Enable RLS on subscription_events
ALTER TABLE public.subscription_events ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can only view their own subscription events
CREATE POLICY "Users can view their own subscription events"
ON public.subscription_events
FOR SELECT
USING (
    auth.uid() = user_id
);

-- RLS Policy: Users can only insert their own subscription events
CREATE POLICY "Users can insert their own subscription events"
ON public.subscription_events
FOR INSERT
WITH CHECK (
    auth.uid() = user_id
);

-- RLS Policy: Users can only update their own subscription events
CREATE POLICY "Users can update their own subscription events"
ON public.subscription_events
FOR UPDATE
USING (
    auth.uid() = user_id
)
WITH CHECK (
    auth.uid() = user_id
);

-- RLS Policy: Users can only delete their own subscription events
CREATE POLICY "Users can delete their own subscription events"
ON public.subscription_events
FOR DELETE
USING (
    auth.uid() = user_id
);

-- Service role policy: service_role can perform all operations (for backend services)
CREATE POLICY "Service role has full access to subscription_events"
ON public.subscription_events
FOR ALL
USING (
    current_setting('request.jwt.claims', true)::json->>'role' = 'service_role'
)
WITH CHECK (
    current_setting('request.jwt.claims', true)::json->>'role' = 'service_role'
);

-- Enable realtime for subscription_events
ALTER TABLE public.subscription_events REPLICA IDENTITY FULL;
