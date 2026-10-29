-- =============================================================================
-- Migración: Cola de comandos padre → agente (device_commands)
-- =============================================================================
-- Flujo:
--   1. Padre llama POST /api/child-devices/:device_id/commands → INSERT pending
--   2. Próximo heartbeat del agente → SELECT WHERE status = 'pending', UPDATE delivered_at
--   3. Agente ejecuta el comando y llama POST .../commands/:id/ack → UPDATE acked_at / failed
-- 
-- Garantía at-least-once: si el agente no envía ack, el comando sigue en 'pending'
-- y se reenvía en el siguiente heartbeat (ventana configurable por expires_at).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tabla principal
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS device_commands (
    id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Dispositivo destino (referencia lógica, no FK con ON DELETE CASCADE
    -- para no perder el historial si se elimina el device)
    device_id    TEXT        NOT NULL,

    -- Tipo de comando (conjunto cerrado controlado por el backend)
    type         TEXT        NOT NULL
                 CHECK (type IN ('pause', 'resume', 'set_curfew', 'unlock')),

    -- Parámetros adicionales específicos del tipo (ej. curfew hours)
    params       JSONB       NOT NULL DEFAULT '{}',

    -- Estado del ciclo de vida
    status       TEXT        NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'delivered', 'acked', 'failed', 'expired')),

    -- Quién encoló el comando (padre autenticado)
    created_by   UUID        REFERENCES auth.users(id) ON DELETE SET NULL,

    -- Tiempos
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Cuándo el backend lo incluyó en la respuesta de un heartbeat
    delivered_at TIMESTAMPTZ,
    -- Cuándo el agente confirmó ejecución (exitosa o fallida)
    acked_at     TIMESTAMPTZ,
    -- TTL: si el agente no ackea antes de expires_at, pasa a 'expired'
    expires_at   TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '24 hours'),
    -- Detalle del error si status = 'failed'
    error        TEXT
);

-- -----------------------------------------------------------------------------
-- Índices
-- -----------------------------------------------------------------------------
-- El más crítico: consulta del heartbeat
CREATE INDEX IF NOT EXISTS idx_device_commands_pending
    ON device_commands (device_id, status, created_at)
    WHERE status = 'pending';

-- Para historial por dispositivo
CREATE INDEX IF NOT EXISTS idx_device_commands_device_id
    ON device_commands (device_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- RLS (Row Level Security)
-- -----------------------------------------------------------------------------
ALTER TABLE device_commands ENABLE ROW LEVEL SECURITY;

-- Padres solo ven comandos de sus propios dispositivos
-- CREATE POLICY "parent_read_own_commands"
--     ON device_commands FOR SELECT
--     USING (
--         device_id IN (
--             SELECT device_id FROM child_devices
--             WHERE parent_user_id = auth.uid()
--         )
--     );

-- Solo el backend (service_role) puede insertar / actualizar
-- Los endpoints usan supabaseAdmin (service_role), así que RLS no los bloquea
CREATE POLICY "service_role_all"
    ON device_commands FOR ALL
--     USING (auth.role() = 'service_role')
    WITH CHECK (auth.role() = 'service_role');

-- -----------------------------------------------------------------------------
-- Función de limpieza de comandos expirados (llamada por cron o manualmente)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION expire_device_commands()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    affected INTEGER;
BEGIN
    UPDATE device_commands
       SET status = 'expired'
     WHERE status = 'pending'
       AND expires_at < now();

    GET DIAGNOSTICS affected = ROW_COUNT;
    RETURN affected;
END;
$$;
