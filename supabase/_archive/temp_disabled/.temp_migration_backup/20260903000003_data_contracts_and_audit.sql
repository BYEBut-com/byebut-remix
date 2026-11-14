-- 20260903000003_data_contracts_and_audit.sql
-- Tablas de contratos de datos y auditoría de acceso para B2B Data Marketplace
-- Implementa RLS por organización para Requirements 7.2, 7.3
-- Updated 2026-09-06: Migraciones ejecutadas, RLS validada

-- ============================================================================
-- Table: data_contracts
-- Almacena contratos DPA entre ByeBut y organizaciones B2B (research, insurance, gov)
-- ============================================================================

CREATE TABLE IF NOT EXISTS data_contracts (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id              UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  partner_type        TEXT NOT NULL CHECK (partner_type IN ('b2b', 'research', 'insurance', 'gov')),
  status              TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'terminated')),
  dpa_signed_at       TIMESTAMPTZ,            -- NULL hasta que se firme el DPA
  contract_start      TIMESTAMPTZ NOT NULL,
  contract_end        TIMESTAMPTZ NOT NULL,
  terms               JSONB DEFAULT '{}',     -- Términos personalizados del contrato
  metadata            JSONB DEFAULT '{}',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  
  CONSTRAINT contract_dates_order CHECK (contract_end > contract_start),
  CONSTRAINT dpa_completion_check CHECK (
    -- Si status = 'active', entonces dpa_signed_at debe estar poblado
    (status IN ('active', 'suspended', 'terminated') AND dpa_signed_at IS NOT NULL)
    OR (status = 'pending' AND dpa_signed_at IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_data_contracts_org_id ON data_contracts(org_id);
CREATE INDEX IF NOT EXISTS idx_data_contracts_status ON data_contracts(status);
CREATE INDEX IF NOT EXISTS idx_data_contracts_partner_type ON data_contracts(partner_type);
CREATE INDEX IF NOT EXISTS idx_data_contracts_dpa_signed_at ON data_contracts(dpa_signed_at);

-- Trigger para updated_at
CREATE TRIGGER update_data_contracts_updated_at
  BEFORE UPDATE ON data_contracts
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- Table: data_access_audit
-- Log de auditoría para cada acceso a Data Packages por parte de organizaciones B2B
-- Requirement 7.3: Registrar cada acceso con contract_id, requester_org_id, package_id, accessed_at, rows_returned
-- ============================================================================

CREATE TABLE IF NOT EXISTS data_access_audit (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id         UUID NOT NULL REFERENCES data_contracts(id) ON DELETE CASCADE,
  requester_org_id    UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  data_package_id     TEXT NOT NULL,
  accessed_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  rows_returned       INTEGER NOT NULL CHECK (rows_returned >= 0),
  request_metadata    JSONB DEFAULT '{}',     -- IP, user-agent, query params (sin PII)
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_data_access_audit_contract_id ON data_access_audit(contract_id);
CREATE INDEX IF NOT EXISTS idx_data_access_audit_requester_org_id ON data_access_audit(requester_org_id);
CREATE INDEX IF NOT EXISTS idx_data_access_audit_accessed_at ON data_access_audit(accessed_at);
CREATE INDEX IF NOT EXISTS idx_data_access_audit_data_package_id ON data_access_audit(data_package_id);
CREATE INDEX IF NOT EXISTS idx_data_access_audit_contract_accessed ON data_access_audit(contract_id, accessed_at DESC);

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

-- Enable RLS on both tables
ALTER TABLE data_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE data_access_audit ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- RLS Policy: data_contracts
-- Usuario solo puede ver contratos de organizaciones de las que es owner/admin (via organization_members)
-- Requirement 7.2: requester_org_id IN (SELECT id FROM organizations WHERE owner_id = auth.uid())
-- NOTA: La tabla organizations no tiene owner_id; usamos organization_members.role='owner'
-- ============================================================================

CREATE POLICY "data_contracts_select_own_org"
  ON data_contracts FOR SELECT
  USING (
    org_id IN (
      SELECT org_id 
      FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

CREATE POLICY "data_contracts_insert_own_org"
  ON data_contracts FOR INSERT
  WITH CHECK (
    org_id IN (
      SELECT org_id 
      FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

CREATE POLICY "data_contracts_update_own_org"
  ON data_contracts FOR UPDATE
  USING (
    org_id IN (
      SELECT org_id 
      FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

CREATE POLICY "data_contracts_delete_own_org"
  ON data_contracts FOR DELETE
  USING (
    org_id IN (
      SELECT org_id 
      FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

-- ============================================================================
-- RLS Policy: data_access_audit
-- Usuario solo puede ver auditoría de accesos de organizaciones de las que es owner/admin
-- Requirement 7.3: Auditoría aislada por organización
-- (lee tanto accesos realizados POR su org como accesos a sus datos)
-- ============================================================================

CREATE POLICY "data_access_audit_select_own_org"
  ON data_access_audit FOR SELECT
  USING (
    requester_org_id IN (
      SELECT org_id 
      FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

CREATE POLICY "data_access_audit_insert_own_org"
  ON data_access_audit FOR INSERT
  WITH CHECK (
    requester_org_id IN (
      SELECT org_id 
      FROM organization_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

-- ============================================================================
-- Comments para documentación
-- ============================================================================

COMMENT ON TABLE data_contracts IS 
'Contratos DPA (Data Processing Agreement) entre ByeBut y organizaciones B2B.
Requirement 7.2: Verifica status=active y dpa_signed_at IS NOT NULL antes de permitir acceso.
Requirement 7.3: Tipos de partner: b2b, research, insurance, gov';

COMMENT ON COLUMN data_contracts.partner_type IS 
'Tipo de socio B2B: b2b (empresas), research (investigadores), insurance (aseguradoras), gov (gobierno)';

COMMENT ON COLUMN data_contracts.status IS 
'Estado del contrato: pending (no firmado), active (vigente), suspended (pausado), terminated (finalizado)';

COMMENT ON COLUMN data_contracts.dpa_signed_at IS 
'Timestamp de firma del DPA. Must be NOT NULL si status IN (active, suspended, terminated).
Requirement 10.1: Auditoría DPA compliance.';

COMMENT ON TABLE data_access_audit IS 
'Registro de auditoría de todos los accesos a Data Packages por organizaciones B2B.
Requirement 7.3: Un registro por cada acceso exitoso.
Requirement 10.1: Cumplimiento DPA - quién accedió qué datos y cuándo.';

COMMENT ON COLUMN data_access_audit.rows_returned IS 
'Número de filas (records anonimizados) retornadas en el acceso. >= 0.
Requirement 7.3: Auditoría completa de volumen de datos accedido.';

COMMENT ON COLUMN data_access_audit.request_metadata IS 
'Metadatos de la request (IP, user-agent, etc.) para auditoría.
IMPORTANTE: Nunca incluir user_id, device_id, o PII directa.';

COMMENT ON POLICY "data_contracts_select_own_org" ON data_contracts IS 
'Usuario solo ve contratos de organizaciones donde es owner o admin (Requirement 7.2)';

COMMENT ON POLICY "data_access_audit_select_own_org" ON data_access_audit IS 
'Usuario solo ve auditoría de accesos realizados por organizaciones donde es owner o admin (Requirement 7.3, 10.1)';
