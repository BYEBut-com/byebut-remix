-- Migración para ZKP Gatekeeping (Auditoría de pruebas Zero-Knowledge)
CREATE TABLE IF NOT EXISTS public.zkp_proofs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proof_hash TEXT NOT NULL UNIQUE,
  commitment TEXT NOT NULL,
  nullifier TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  verified BOOLEAN DEFAULT false,
  correlation_id TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.zkp_proofs ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'zkp_proofs' AND policyname = 'tenant_own_zkp'
  ) THEN
    CREATE POLICY "tenant_own_zkp" ON public.zkp_proofs
      FOR ALL USING (tenant_id = auth.uid()::text OR auth.role() = 'service_role');
  END IF;
END $$;

