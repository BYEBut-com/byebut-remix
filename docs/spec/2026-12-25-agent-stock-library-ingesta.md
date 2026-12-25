# Spec: Stock Library Agent — Ingesta de Assets Libres

**Fecha**: 2026-12-25
**Estado**: Draft
**Dominio**: data ingestion / indexing
**Figura**: Arquímedes (data curator)
**Skill**: rust-autonomous-sidecar (swarm)

## Referencia técnica

- Fuentes públicas:
  - Unsplash: photos (16.7M+)
  - Freesound: sound effects (950K+)
  - Pexels: stock videos (10.2M+)
  - Google Fonts: fonts (83K+)
  - Sketchfab: 3D models (380K+, parcial)
  - BlenderKit: 3D assets (open source)
- APIs: Unsplash API, Freesound API, Pexels API, Google Fonts API
- Storage: Supabase buckets + Postgres metadata

## Arquitectura clave

### Ingestion pipeline
1. **API fetch**: cada fuente tiene API REST
2. **Metadata extraction**: tags, estilo, paleta, mood, licencia
3. **Storage**: binary assets en Supabase buckets
4. **Indexing**: Postgres full-text search + embeddings (nomic-embed-text)
5. **Deduplication**: hash-based dedup para evitar duplicados

### Metadata schema
```sql
CREATE TABLE stock_assets (
  id UUID PRIMARY KEY,
  source TEXT NOT NULL, -- unsplash, freesound, pexels, etc.
  source_id TEXT NOT NULL, -- ID en la fuente original
  asset_type TEXT NOT NULL, -- photo, audio, video, font, 3d
  title TEXT,
  description TEXT,
  tags TEXT[],
  style TEXT[],
  palette JSONB, -- {primary: "#FF0000", accent: "#00FF00"}
  mood TEXT[],
  license TEXT, -- royalty-free, attribution required, etc.
  file_url TEXT, -- Supabase bucket URL
  file_size INTEGER,
  file_format TEXT, -- png, mp3, mp4, ttf, glb, etc.
  embedding VECTOR(768), -- nomic-embed-text
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

## Contrato del agente

### Entrada (ingesta batch)
```json
{
  "source": "unsplash | freesound | pexels | google-fonts | sketchfab",
  "limit": 1000,
  "query": "nature | business | urban (opcional)",
  "asset_type": "photo | audio | video | font | 3d"
}
```

### Entrada (search)
```json
{
  "query": "modern office building",
  "asset_type": "photo",
  "style": "minimalist",
  "mood": "professional",
  "limit": 20
}
```

### Salida (ingesta)
```json
{
  "ingested_count": 850,
  "skipped_duplicates": 150,
  "errors": 0,
  "source": "unsplash",
  "latency_ms": 12345
}
```

### Salida (search)
```json
{
  "results": [
    {
      "id": "uuid",
      "source": "unsplash",
      "title": "Modern Office",
      "file_url": "https://...",
      "thumbnail_url": "https://...",
      "tags": ["office", "building", "glass"],
      "similarity": 0.89
    }
  ],
  "total": 450,
  "latency_ms": 234
}
```

## Implementación propuesta

### Fase 1: StockLibraryAgent (swarm)
- Crear `rust-autonomous-sidecar/src/subagents/stock_library_agent.rs`
- Contrato:
  1. Ingesta batch desde source (API fetch)
  2. Extrae metadata + embeddings
  3. Guarda en Supabase buckets + Postgres
  4. Deduplica por hash SHA256

### Fase 2: API clients
- Python wrappers para cada API:
  - Unsplash API (photos)
  - Freesound API (audio)
  - Pexels API (videos)
  - Google Fonts API (fonts)
  - Sketchfab API (3D)

### Fase 3: Search API
- Endpoint Express: `GET /api/v1/stock/search`
- Postgres full-text search + vector similarity (embeddings)
- Filtros por tipo, estilo, mood, licencia

## Dependencias
- APIs: Unsplash API key, Freesound API key, Pexels API key
- Storage: Supabase buckets (images, audio, videos, fonts, 3d)
- Database: Postgres + pgvector para embeddings
- Embeddings: nomic-embed-text:latest (:8092)

## Roadmap
1. [ ] Spec aprobada
2. [ ] Crear StockLibraryAgent en rust-autonomous-sidecar
3. [ ] Implementar API clients Python (Unsplash, Freesound, Pexels)
4. [ ] Implementar schema Postgres + buckets
5. [ ] Implementar search API Express
6. [ ] Test local con ingesta batch
7. [ ] Deploy blue-green
8. [ ] Documentar en docs/STOCK_LIBRARY.md
