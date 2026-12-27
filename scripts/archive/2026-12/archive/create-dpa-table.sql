-- Crear tabla dpa_providers directamente
CREATE TABLE IF NOT EXISTS dpa_providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    provider_type TEXT NOT NULL CHECK (provider_type IN ('database', 'payment', 'email', 'storage', 'cdn', 'analytics')),
    dpa_signed_at TIMESTAMP WITH TIME ZONE,
    dpa_expires_at TIMESTAMP WITH TIME ZONE,
    dpa_version TEXT,
    dpa_document_url TEXT,
    status TEXT NOT NULL DEFAULT 'unsigned' CHECK (status IN ('signed', 'expired', 'unsigned', 'pending_renewal')),
    contact_email TEXT,
    contact_name TEXT,
    last_reviewed_at TIMESTAMP WITH TIME ZONE,
    next_review_date TIMESTAMP WITH TIME ZONE,
    compliance_notes TEXT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Índices
CREATE INDEX IF NOT EXISTS idx_dpa_providers_status ON dpa_providers(status);
CREATE INDEX IF NOT EXISTS idx_dpa_providers_type ON dpa_providers(provider_type);
CREATE INDEX IF NOT EXISTS idx_dpa_providers_expires ON dpa_providers(dpa_expires_at) WHERE dpa_expires_at IS NOT NULL;

-- Tabla creada con éxito
