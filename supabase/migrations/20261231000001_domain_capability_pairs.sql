-- ============================================================================
-- MIGRATION: Domain Capability Pairs — RAG training data for Studio predictor
-- ============================================================================
-- Purpose: Store (prompt, domain, capabilities) pairs with embeddings for
--          semantic search via pgvector. Enables the RAG path in
--          DomainCapabilityPredictor to predict capabilities from NL prompts.
--
-- Used by: server/services/domainCapabilityPredictor.ts
--   - semanticSearch() busca vía cosine similarity en embedding
--   - recordSuccessfulGeneration() guarda training pairs post-generación
--
-- Extension: Requires pgvector extension (should be enabled in baseline)
-- ============================================================================

-- Habilitar pgvector si no está habilitado
CREATE EXTENSION IF NOT EXISTS vector;

-- Tabla principal de training pairs
CREATE TABLE IF NOT EXISTS domain_capability_pairs (
  id BIGSERIAL PRIMARY KEY,
  prompt_text TEXT NOT NULL,
  domain TEXT NOT NULL DEFAULT '',
  capabilities TEXT[] NOT NULL,
  app_id TEXT,
  embedding vector(768), -- nomic-embed-text dim=768
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índice para búsqueda semántica (cosine similarity via <=> operator)
CREATE INDEX IF NOT EXISTS idx_domain_capability_pairs_embedding
  ON domain_capability_pairs USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

-- Índice para búsqueda por dominio
CREATE INDEX IF NOT EXISTS idx_domain_capability_pairs_domain
  ON domain_capability_pairs (domain);

-- Índice para búsqueda por app_id
CREATE INDEX IF NOT EXISTS idx_domain_capability_pairs_app_id
  ON domain_capability_pairs (app_id)
  WHERE app_id IS NOT NULL;

-- Trigger para updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_domain_capability_pairs_updated_at
  BEFORE UPDATE ON domain_capability_pairs
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Comentario de tabla
COMMENT ON TABLE domain_capability_pairs IS 'Training data for Studio DomainCapabilityPredictor: (prompt, domain, capabilities) with embeddings for RAG semantic search';

COMMENT ON COLUMN domain_capability_pairs.embedding IS 'Vector embedding (nomic-embed-text, dim=768) for pgvector cosine similarity search';
