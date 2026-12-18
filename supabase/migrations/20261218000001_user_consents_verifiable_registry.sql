-- Registro verificable de consentimiento (LEGAL_COMPLIANCE_STATUS gap).
-- Columnas para que un consentimiento sea auditable: qué documento
-- exacto (hash del identificador canónico), cómo se verificó la
-- identidad del aceptante y si el email estaba confirmado.

ALTER TABLE public.user_consents
  ADD COLUMN IF NOT EXISTS document_hash TEXT,
  ADD COLUMN IF NOT EXISTS verification_method TEXT,
  ADD COLUMN IF NOT EXISTS email_verified BOOLEAN;

COMMENT ON COLUMN public.user_consents.document_hash IS
  'sha256 del identificador canónico "consent_type:document_version" — huella verificable de qué versión del documento legal se aceptó.';
COMMENT ON COLUMN public.user_consents.verification_method IS
  'Cómo se verificó la identidad del aceptante (ej. authenticated_session_jwt).';
COMMENT ON COLUMN public.user_consents.email_verified IS
  'Si el email de la cuenta estaba confirmado al momento del consentimiento (null = desconocido).';
