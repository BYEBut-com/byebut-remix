-- Domain Capability Pairs table for RAG-based prediction
-- Stores training data: (domain, capabilities) pairs from successfully generated apps

CREATE TABLE IF NOT EXISTS domain_capability_pairs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prompt_text TEXT NOT NULL,
  domain TEXT NOT NULL,
  capabilities TEXT[] NOT NULL,
  app_id UUID REFERENCES generated_apps(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  embedding vector(768) -- nomic-embed-text produces 768-dim vectors
);

-- Index for semantic search (cosine similarity)
CREATE INDEX IF NOT EXISTS domain_capability_pairs_embedding_idx 
  ON domain_capability_pairs 
  USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

-- Index for domain filtering
CREATE INDEX IF NOT EXISTS domain_capability_pairs_domain_idx 
  ON domain_capability_pairs (domain);

-- Index for created_at (for batch queries)
CREATE INDEX IF NOT EXISTS domain_capability_pairs_created_at_idx 
  ON domain_capability_pairs (created_at DESC);

COMMENT ON TABLE domain_capability_pairs IS 
  'Training data for domain → capabilities prediction. Each row is a (prompt, domain, capabilities) tuple from a successfully generated app.';

COMMENT ON COLUMN domain_capability_pairs.embedding IS 
  'Embedding vector (nomic-embed-text, 768 dims) of prompt_text + domain for semantic search.';
