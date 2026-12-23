-- Mind Model Fase 1/1.5 — actor_beliefs: creencias sobre actores
-- (user, agent, org, operator). Spec: docs/MIND_MODEL.md §4.1.
-- Misma filosofía que env_beliefs: toda creencia declara falsifier +
-- evidencia referenciable; confidence calibrable contra outcomes.
-- RLS deny-all: solo service role (server/services/mindModel.ts).

CREATE TABLE IF NOT EXISTS actor_beliefs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_type TEXT NOT NULL CHECK (actor_type IN ('user','agent','org','operator')),
  actor_key TEXT NOT NULL,               -- user_id | agent_name | org_id | 'operator'
  belief_key TEXT NOT NULL,              -- 'prioriza_speed_vs_quality', 'descarto_X', …
  belief_value JSONB NOT NULL,
  confidence NUMERIC NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  evidence_count INT NOT NULL DEFAULT 0,
  -- Referencias a la evidencia que sostiene la creencia:
  -- [{kind:'event_stream', session_id, ts} | {kind:'metric', source} | {kind:'env_belief', id}]
  evidence_refs JSONB NOT NULL DEFAULT '[]',
  last_evidence_at TIMESTAMPTZ,
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  falsifier TEXT,                        -- qué observación refutaría (null = soft belief)
  UNIQUE (actor_type, actor_key, belief_key)
);
CREATE INDEX IF NOT EXISTS idx_actor_beliefs_actor
  ON actor_beliefs (actor_type, actor_key);
CREATE INDEX IF NOT EXISTS idx_actor_beliefs_updated
  ON actor_beliefs (last_updated_at DESC);
