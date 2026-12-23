-- IP Trust Layer — notice & takedown verificable (spec: docs/IP_TRUST_LAYER.md).
-- Superficie pública de denuncia de propiedad intelectual + evidencia
-- hasheada por reporte + contranotificaciones + strikes por actor.
-- RLS deny-all: solo service role (supabaseAdmin) accede — los endpoints
-- públicos pasan por server/routes/ipTrust.ts que aplica token+rate-limit.

-- Reportes de infracción de PI (equivalente al "Portal de PI" de Temu,
-- pero con evidencia encadenada y trazable).
CREATE TABLE IF NOT EXISTS ip_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- sha256 del token de seguimiento entregado una sola vez al denunciante.
  -- Autoriza GET status, withdraw y prueba de canal en counter-notices.
  report_token_hash TEXT NOT NULL,
  -- Datos del denunciante (titular o agente autorizado).
  reporter_name TEXT NOT NULL,
  reporter_email TEXT NOT NULL,
  reporter_phone TEXT,
  authorized_agent BOOLEAN NOT NULL DEFAULT FALSE,
  -- Identificación del derecho alegado.
  right_type TEXT NOT NULL CHECK (right_type IN ('copyright', 'trademark', 'patent', 'other')),
  right_holder TEXT NOT NULL,
  work_description TEXT NOT NULL,
  work_reference_url TEXT,
  first_publication_date DATE,
  registration_number TEXT,
  -- La infracción: naturaleza + URLs/recursos específicos.
  infringement_nature TEXT NOT NULL,
  infringing_urls JSONB NOT NULL DEFAULT '[]',
  -- Parte denunciada (vendedor/actor). accused_key_hash = sha256(email
  -- normalizado) — clave pública del trust score sin exponer el email.
  accused JSONB NOT NULL DEFAULT '{}',
  accused_key_hash TEXT,
  supporting_details TEXT,
  -- Juramento de buena fe (requerido true en el endpoint).
  good_faith_attestation BOOLEAN NOT NULL DEFAULT FALSE,
  -- Maquinaria interna.
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN (
    'received', 'under_review', 'triaged', 'countered',
    'taken_down', 'dismissed', 'withdrawn'
  )),
  triage JSONB NOT NULL DEFAULT '{}',
  decision_note TEXT,
  decided_by TEXT,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ip_reports_status ON ip_reports(status);
CREATE INDEX IF NOT EXISTS idx_ip_reports_accused_key ON ip_reports(accused_key_hash);
CREATE INDEX IF NOT EXISTS idx_ip_reports_created ON ip_reports(created_at DESC);

ALTER TABLE ip_reports ENABLE ROW LEVEL SECURITY;
-- Sin policies públicas: deny-all para anon/authenticated; service role bypassa.

-- Cadena de evidencia por reporte: cada evento lleva prev_hash → hash
-- (sha256 del evento canónico + prev_hash). El "proof" del Trust Layer:
-- el expediente completo se reconstruye leyendo filas ordenadas por seq —
-- costo O(n) hashes, cero LLM, cero recursos externos.
CREATE TABLE IF NOT EXISTS ip_report_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES ip_reports(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  event_type TEXT NOT NULL,
  actor TEXT NOT NULL, -- reporter | swarm | admin:<id> | system
  payload JSONB NOT NULL DEFAULT '{}',
  prev_hash TEXT NOT NULL,
  hash TEXT NOT NULL,
  -- Anclaje L1 best-effort (chainAnchor): si el sidecar responde, el
  -- veredicto final queda attestado on-chain con estos campos.
  anchor_id TEXT,
  anchor_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (report_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_ip_report_events_report ON ip_report_events(report_id, seq);

ALTER TABLE ip_report_events ENABLE ROW LEVEL SECURITY;

-- Contranotificaciones: la parte denunciada responde a un reporte.
-- No exige el token del denunciante (es otra parte); la validación es
-- accused.email == email declarado + revisión admin obligatoria.
CREATE TABLE IF NOT EXISTS ip_counter_notices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES ip_reports(id) ON DELETE CASCADE,
  accused_email TEXT NOT NULL,
  statement TEXT NOT NULL,
  evidence JSONB NOT NULL DEFAULT '{}',
  -- Prueba ZK opcional (docs/ZKP_RELAY_AUTH.md): si el sidecar :8091
  -- responde, se verifica y se guarda el resultado — nunca bloquea.
  zkp_proof JSONB,
  zkp_verified BOOLEAN,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'upheld', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ip_counter_notices_report ON ip_counter_notices(report_id);

ALTER TABLE ip_counter_notices ENABLE ROW LEVEL SECURITY;

-- Strikes por actor: cada decisión 'taken_down' confirmada suma uno.
-- 3 strikes → flag en trust score (la suspensión de capacidad de publicar
-- es decisión admin, nunca automática — regla anti-abuso).
CREATE TABLE IF NOT EXISTS ip_strikes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_key_hash TEXT NOT NULL,
  report_id UUID NOT NULL REFERENCES ip_reports(id) ON DELETE CASCADE,
  reason TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ip_strikes_actor ON ip_strikes(actor_key_hash);

ALTER TABLE ip_strikes ENABLE ROW LEVEL SECURITY;
