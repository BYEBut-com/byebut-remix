-- Multi-tenant Search & RAG (tsvector + pgvector)
--
-- Upgrade natural respecto a `canonical_fts.rs` (SQLite FTS5 local) y
-- `semantic_store.rs` (SQLite BLOBs f32 locales) cuando el corpus de
-- clientes/verticales necesite búsqueda multi-tenant en Postgres/Supabase.
--
-- Creado: 2026-12-27
-- Estado: listo para aplicar cuando se habilite la vertical multi-tenant.
--         NO aplicado automáticamente en remoto.

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS public.tenant_knowledge_chunks (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      TEXT        NOT NULL,
  owner_id    UUID        REFERENCES auth.users(id) ON DELETE CASCADE,
  source_type TEXT        NOT NULL,
  source_id   TEXT        NOT NULL,
  title       TEXT        NOT NULL DEFAULT '',
  content     TEXT        NOT NULL,
  metadata    JSONB       NOT NULL DEFAULT '{}'::jsonb,
  tsv         TSVECTOR    GENERATED ALWAYS AS (
    setweight(to_tsvector('spanish', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('spanish', coalesce(content, '')), 'B')
  ) STORED,
  embedding   VECTOR(1536),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Deduplicación por tenant + origen
CREATE UNIQUE INDEX IF NOT EXISTS idx_tenant_knowledge_chunks_source
  ON public.tenant_knowledge_chunks (org_id, source_type, source_id);

-- Filtro por tenant / tipo / fecha
CREATE INDEX IF NOT EXISTS idx_tenant_knowledge_chunks_org_type
  ON public.tenant_knowledge_chunks (org_id, source_type, created_at DESC);

-- Búsqueda full-text (GIN sobre tsvector generado)
CREATE INDEX IF NOT EXISTS idx_tenant_knowledge_chunks_tsv
  ON public.tenant_knowledge_chunks USING GIN (tsv);

-- Búsqueda vectorial aproximada (HNSW coseno, solo filas con embedding)
CREATE INDEX IF NOT EXISTS idx_tenant_knowledge_chunks_embedding_hnsw
  ON public.tenant_knowledge_chunks USING hnsw (embedding vector_cosine_ops)
  WHERE embedding IS NOT NULL;

ALTER TABLE public.tenant_knowledge_chunks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "service_role_all_tenant_knowledge_chunks" ON public.tenant_knowledge_chunks;
CREATE POLICY "service_role_all_tenant_knowledge_chunks"
  ON public.tenant_knowledge_chunks FOR ALL TO service_role
  USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "owner_manage_tenant_knowledge_chunks" ON public.tenant_knowledge_chunks;
CREATE POLICY "owner_manage_tenant_knowledge_chunks"
  ON public.tenant_knowledge_chunks FOR ALL TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

-- Búsqueda híbrida (full-text obligatorio + vectorial opcional)
CREATE OR REPLACE FUNCTION public.search_tenant_knowledge(
  p_org_id          TEXT,
  p_query_text      TEXT,
  p_query_embedding VECTOR(1536) DEFAULT NULL,
  p_source_type     TEXT DEFAULT NULL,
  p_limit           INTEGER DEFAULT 10
)
RETURNS TABLE (
  id          UUID,
  source_type TEXT,
  source_id   TEXT,
  title       TEXT,
  content     TEXT,
  metadata    JSONB,
  fts_rank    REAL,
  vec_sim     REAL
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
  WITH q AS (
    SELECT websearch_to_tsquery('spanish', coalesce(p_query_text, '')) AS tsq
  )
  SELECT
    c.id,
    c.source_type,
    c.source_id,
    c.title,
    c.content,
    c.metadata,
    CASE
      WHEN coalesce(p_query_text, '') = '' THEN 0::REAL
      ELSE ts_rank_cd(c.tsv, q.tsq)
    END AS fts_rank,
    CASE
      WHEN p_query_embedding IS NULL OR c.embedding IS NULL THEN 0::REAL
      ELSE (1 - (c.embedding <=> p_query_embedding))::REAL
    END AS vec_sim
  FROM public.tenant_knowledge_chunks c
  CROSS JOIN q
  WHERE c.org_id = p_org_id
    AND (p_source_type IS NULL OR c.source_type = p_source_type)
    AND (
      (coalesce(p_query_text, '') <> '' AND c.tsv @@ q.tsq)
      OR (p_query_embedding IS NOT NULL AND c.embedding IS NOT NULL)
    )
  ORDER BY
    (
      CASE
        WHEN coalesce(p_query_text, '') = '' THEN 0::REAL
        ELSE ts_rank_cd(c.tsv, q.tsq)
      END
      + CASE
        WHEN p_query_embedding IS NULL OR c.embedding IS NULL THEN 0::REAL
        ELSE (1 - (c.embedding <=> p_query_embedding))::REAL
      END
    ) DESC
  LIMIT greatest(1, least(coalesce(p_limit, 10), 100));
$$;
