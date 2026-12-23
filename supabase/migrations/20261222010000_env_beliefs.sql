-- Mind Model — env_beliefs: creencias sobre el entorno (competidores,
-- mercado, regulación) con procedencia verificable obligatoria.
-- Spec: docs/MIND_MODEL.md §4.3 · catálogo: docs/EXTERNAL_SIGNALS_SOURCES.md.
-- Regla dura: ningún env_belief existe sin source_urls + fetched_at —
-- el claim es la URL fechada, no la opinión del modelo.
-- RLS deny-all: solo service role accede (server/services/envSignals.ts).

-- Snapshots de evidencia externa: cada fetch de una fuente registrada
-- deja una fila con el contenido hasheado — la "foto" contra la que se
-- verificó un belief. Append-only, nunca se edita.
CREATE TABLE IF NOT EXISTS external_signal_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id TEXT NOT NULL,               -- id del registro (.harness/external-sources.json)
  url TEXT NOT NULL,                     -- URL exacta fetcheada
  http_status INT,
  content_type TEXT,
  body_sha256 TEXT NOT NULL,             -- sha256 del cuerpo (o del error)
  body_text TEXT,                        -- contenido extraído (truncado a ~50KB)
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  fetch_ms INT,
  error TEXT
);
CREATE INDEX IF NOT EXISTS idx_signal_snapshots_source
  ON external_signal_snapshots (source_id, fetched_at DESC);

-- Creencias sobre el entorno. Una por (domain, belief_key) — upsert.
CREATE TABLE IF NOT EXISTS env_beliefs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain TEXT NOT NULL,                  -- 'competitor.temu' | 'regulation.uy' | 'market.payments_latam'…
  belief_key TEXT NOT NULL,              -- 'temu.separa_reporte_ip_de_fraude'…
  belief_value JSONB NOT NULL,
  confidence NUMERIC NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  source_urls TEXT[] NOT NULL,           -- procedencia verificable — NUNCA vacío
  source_ids TEXT[] NOT NULL DEFAULT '{}', -- ids del registro de fuentes usadas
  snapshot_ids UUID[] NOT NULL DEFAULT '{}', -- evidencia hasheada que lo sostiene
  fetched_at TIMESTAMPTZ NOT NULL,       -- cuándo se verificó contra la fuente
  tier_min TEXT NOT NULL CHECK (tier_min IN ('T1','T2')),
  falsifier TEXT NOT NULL,               -- qué evento refutaría esta creencia
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (domain, belief_key)
);
CREATE INDEX IF NOT EXISTS idx_env_beliefs_domain ON env_beliefs (domain);
