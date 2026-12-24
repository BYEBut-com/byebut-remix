-- Trend Signals — video_signals: serie temporal de metadata pública de video.
-- Spec: docs/TREND_SIGNALS_SPEC.md. Solo campos factuales con procedencia.
-- Append-only por (video_id, source_id, fetched_at): la velocidad es el diff
-- entre snapshots, nunca un derivado almacenado sin poder recalcularse.
-- RLS deny-all: solo service role accede.

CREATE TABLE IF NOT EXISTS video_signals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id TEXT NOT NULL,                -- 'leW5H-VfMnk'
  canonical_url TEXT NOT NULL,           -- https://youtube.com/watch?v=…
  source_id TEXT NOT NULL,               -- 'yt-oembed' | 'yt-rss' | 'yt-data-api' | 'tracker:<name>'
  tier TEXT NOT NULL CHECK (tier IN ('T1','T2','T3')),
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  niche TEXT,                            -- de la watchlist, nunca del LLM
  channel_id TEXT,
  channel_name TEXT,
  channel_subs BIGINT,
  title TEXT,
  published_at TIMESTAMPTZ,
  duration_sec INT,
  category_id TEXT,
  tags TEXT[],
  language_guess TEXT,
  views BIGINT,
  likes BIGINT,
  comments BIGINT,
  payload JSONB,                         -- respuesta reducida, sin HTML
  body_sha256 TEXT NOT NULL,
  UNIQUE (video_id, source_id, fetched_at)
);

CREATE INDEX IF NOT EXISTS idx_video_signals_video
  ON video_signals (video_id, fetched_at DESC);
CREATE INDEX IF NOT EXISTS idx_video_signals_niche_time
  ON video_signals (niche, fetched_at DESC) WHERE niche IS NOT NULL;

ALTER TABLE video_signals ENABLE ROW LEVEL SECURITY;
-- Sin policies: deny-all para anon/auth; service role bypass (server-side).
