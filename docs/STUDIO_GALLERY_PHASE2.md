# Studio Gallery Phase 2: Semantic Search + Previews + UX Feedback

**Status**: 🟢 Implemented (2027-01-04)
**Endpoints**: `/api/v1/studio/gallery/*`
**Database**: `generated_apps` (enhanced) + `ux_feedback` (new) + `gallery_trending` (view)

---

## 1. Overview

Gallery Extraordinary Phase 2 transforms app discovery from basic metadata listing into an intelligent, community-driven marketplace:

- **Semantic Search**: Query embeddings (pgvector + nomic-embed-text) find similar apps, not just keyword matches
- **Live Previews**: Auto-generated screenshots of landing pages + dashboards uploaded to Supabase Storage
- **UX Feedback Loop**: Users rate apps (1-5 stars) + category tags → materialized `avg_ux_rating` on each app
- **Trending Leaderboard**: Top-rated apps with engagement metrics
- **Smart Filtering**: Domain + rating facets for discovery

---

## 2. Architecture

### 2.1 Database Schema

**New table: `ux_feedback`**
```sql
id UUID PK
app_id UUID FK → generated_apps.id (ON DELETE CASCADE)
user_id UUID FK → auth.users.id (ON DELETE CASCADE)
rating INT (1-5)
feedback_text TEXT (optional, max 500 chars)
category TEXT ('ui', 'performance', 'features', 'deploy', 'other')
created_at TIMESTAMPTZ DEFAULT now()
updated_at TIMESTAMPTZ DEFAULT now()
CONSTRAINT unique_feedback_per_user_per_app UNIQUE (app_id, user_id)
```

**Enhanced: `generated_apps` (new columns)**
- `search_embedding` (vector, 384-dim) — nomic-embed-text
- `preview_urls` (JSONB) — {landing: "https://...", dashboard: "https://..."}
- `ux_score` (NUMERIC 0-1) — composite score (rating + code quality heuristic)
- `avg_ux_rating` (NUMERIC 1-5) — materialized from ux_feedback (trigger-updated)
- `tech_stack` (JSONB) — {next_version, node_version, react_version, components_count}
- `deployment_ready` (BOOLEAN) — has Dockerfile + .env.example + vercel.json

**New view: `gallery_trending`**
```sql
SELECT ga.id, ga.app_name, ga.gallery_description, ga.domain,
       ga.published_at, ga.avg_ux_rating, ga.ux_score, ga.preview_urls,
       COUNT(uf.id) AS total_feedback_count
FROM generated_apps ga
LEFT JOIN ux_feedback uf ON ga.id = uf.app_id
WHERE ga.is_public = true
ORDER BY avg_ux_rating DESC NULLS LAST, published_at DESC
```

**Indices for performance**
- `idx_generated_apps_embedding` (IVFFlat, pgvector)
- `idx_ux_feedback_app_id`, `idx_ux_feedback_user_id`, `idx_ux_feedback_created_at`
- `idx_generated_apps_deployment_ready` (partial index)

**Triggers**
- `trigger_update_app_avg_ux_rating_insert|update|delete` — recalculates avg on each feedback change
- `trigger_update_generated_apps_timestamp` — updates `updated_at` on embedding/preview insert

---

### 2.2 Backend Services

**`server/services/embeddingService.ts`**
- `embedText(text: string): Promise<number[] | null>` — calls :8087 nomic-embed-text
- `embedBatch(texts: string[]): Promise<(number[] | null)[]>` — batch embedding
- `embedAppMetadata(metadata)` — combines app_name + description + domain + capabilities
- Fallback to null if sidecar unavailable; search degrades to full-text

**`server/services/previewGeneratorService.ts`**
- `generateAppPreviews(config)` — full pipeline:
  1. Extract ZIP to temp dir
  2. Install dependencies (npm install)
  3. Start dev server (npm run dev / next dev / npm start)
  4. Wait for server readiness (health check loop)
  5. Capture screenshots via Playwright (landing + dashboard)
  6. Upload to Supabase Storage (bucket: `app-previews`)
  7. Return signed URLs (1-hour expiry)
  8. Cleanup temp directory
- Fallback: returns null if Playwright unavailable; search shows no preview

**`server/routes/studio-gallery-phase2.ts`**
- Mounts all Phase 2 endpoints
- Handles RLS validation (is_public check for auth)
- Fallback search: pgvector → full-text ILIKE on query failure

---

### 2.3 Endpoints

#### **GET /api/v1/studio/gallery/search?q=<query>[&domain=<domain>][&min_rating=<n>][&limit=10]**

Semantic search of public apps.

**Request**:
```json
{
  "q": "apps for restaurants",
  "domain": "hospitality",
  "min_rating": 3.5,
  "limit": 10
}
```

**Response**:
```json
{
  "success": true,
  "query": "apps for restaurants",
  "query_embedding_available": true,
  "count": 3,
  "apps": [
    {
      "id": "...",
      "app_name": "BookingHub",
      "description": "Restaurant reservation system",
      "domain": "hospitality",
      "avg_ux_rating": 4.5,
      "similarity": 0.892,
      "preview_urls": { "landing": "https://...", "dashboard": "https://..." },
      "tech_stack": { "next_version": "16.3.0", "components_count": 24 },
      "published_at": "2027-01-02T..."
    }
  ]
}
```

**Behavior**:
- Embeds query with nomic-embed-text via :8087
- Searches pgvector (cosine similarity) if embedding succeeds
- Fallback to ILIKE full-text search if embedding sidecar unavailable
- Returns top 10 by default, max 50
- Filters by domain + min_rating if provided

---

#### **GET /api/v1/studio/gallery/:id/preview**

Fetch preview URLs for an app.

**Response**:
```json
{
  "success": true,
  "app_id": "...",
  "app_name": "BookingHub",
  "preview_urls": {
    "landing": "https://app-previews.supabase.co/signed/...",
    "dashboard": "https://app-previews.supabase.co/signed/..."
  },
  "note": "URLs are signed by Supabase Storage and expire in 1 hour"
}
```

**Behavior**:
- Returns stored preview URLs from `generated_apps.preview_urls`
- URLs are signed by Supabase (1-hour expiry)
- Returns null for missing previews
- RLS: public apps visible to all; private apps visible only to owner

---

#### **POST /api/v1/studio/gallery/:id/feedback**

Submit UX feedback for a public app.

**Request**:
```json
{
  "rating": 4,
  "category": "ui",
  "feedback_text": "Intuitive interface, could use darker theme"
}
```

**Response**:
```json
{
  "success": true,
  "feedback_id": "...",
  "rating": 4,
  "category": "ui",
  "app_avg_ux_rating": 4.2,
  "note": "Your feedback helps others discover great apps"
}
```

**Validation**:
- `rating`: integer 1-5 (required)
- `category`: one of ['ui', 'performance', 'features', 'deploy', 'other'] (optional, defaults to 'other')
- `feedback_text`: string max 500 chars (optional)
- App must be public
- One feedback per user per app (upsert on conflict)

**Trigger Effect**:
- Insert/update/delete triggers recalculate `generated_apps.avg_ux_rating` automatically

---

#### **GET /api/v1/studio/gallery/trending?limit=20**

Top-rated apps from materialized view.

**Response**:
```json
{
  "success": true,
  "count": 5,
  "apps": [
    {
      "id": "...",
      "app_name": "BookingHub",
      "description": "...",
      "domain": "hospitality",
      "avg_ux_rating": 4.8,
      "ux_score": 0.92,
      "total_feedback_count": 47,
      "preview_urls": { ... },
      "published_at": "2027-01-02T..."
    }
  ]
}
```

**Behavior**:
- Orders by `avg_ux_rating DESC NULLS LAST`, then `published_at DESC`
- Defaults to 20 apps, max 100
- Reads from materialized view `gallery_trending` (can be refreshed manually or on schedule)

---

#### **GET /api/v1/studio/gallery/facets**

Filtering facets: domains + rating distribution.

**Response**:
```json
{
  "success": true,
  "facets": {
    "domains": [
      { "domain": "hospitality", "count": 24 },
      { "domain": "ecommerce", "count": 18 }
    ],
    "ratings": {
      "unrated": 5,
      "3.0+": 12,
      "4.0+": 8,
      "4.5+": 2
    }
  }
}
```

**Behavior**:
- Returns top 20 domains by frequency
- Rating buckets: unrated, 3.0+, 4.0+, 4.5+
- Used to populate UI filters (dropdown, rating slider)

---

## 3. Workflow: Publishing & Discovery

### 3.1 Publishing an App

1. User generates app via `/api/v1/studio/generate`
2. App stored in `generated_apps` with `is_public = false`
3. User clicks "Publish to Gallery" → `POST /api/v1/studio/apps/:id/publish { is_public: true }`
4. Backend:
   - Updates `is_public = true`, `published_at = now()`, `gallery_description = ...`
   - **Async job**: Starts embedding generation
     - Embeds app_name + gallery_description + domain via :8087
     - Stores in `generated_apps.search_embedding`
   - **Async job**: Starts preview generation (if enabled)
     - Extracts ZIP, installs deps, starts dev server, captures screenshots
     - Uploads to Supabase Storage bucket `app-previews`
     - Stores URLs in `generated_apps.preview_urls`
   - Both jobs are best-effort; failures don't block publishing

### 3.2 Discovering Apps

1. User enters search query in Gallery UI
2. Frontend sends `GET /api/v1/studio/gallery/search?q=<query>`
3. Backend:
   - Embeds query with same model
   - Searches pgvector: `1 - (embedding <=> query_embedding)` (cosine similarity)
   - Returns top 10 with similarity scores
4. Frontend displays apps with:
   - App card: name, description, domain, rating (stars)
   - Preview thumbnail (landing.png)
   - "View Details" → preview modal (full landing.png + dashboard.png)

### 3.3 Rating an App

1. User views app details, clicks "Rate this app"
2. Modal appears: rating (1-5 stars), category dropdown, comment text
3. Frontend sends `POST /api/v1/studio/gallery/:id/feedback { rating, category, feedback_text }`
4. Backend:
   - Validates auth + app is public + rating 1-5
   - Inserts into `ux_feedback` (or updates if user already rated)
   - Trigger fires: recalculates `generated_apps.avg_ux_rating`
   - Returns updated average to frontend
5. Frontend shows toast: "Thanks! You helped 42 others discover this app"

---

## 4. Backfill & Maintenance

### 4.1 Generate Embeddings for Existing Apps

Script: `server/scripts/generate-app-embeddings.ts`

```bash
# Recent apps (last 7 days, recommended)
node --loader ts-node/esm server/scripts/generate-app-embeddings.ts --recent

# All public apps
node --loader ts-node/esm server/scripts/generate-app-embeddings.ts --all

# Single app
node --loader ts-node/esm server/scripts/generate-app-embeddings.ts --app-id=<uuid>
```

**Cron job** (optional):
```bash
0 2 * * * cd /app && node --loader ts-node/esm server/scripts/generate-app-embeddings.ts --recent
```

### 4.2 Refresh Materialized View

Manual refresh (advisable weekly):
```sql
REFRESH MATERIALIZED VIEW CONCURRENTLY gallery_trending;
```

Can be called from admin endpoint or scheduled job.

---

## 5. Performance Considerations

| Aspect | Strategy |
|--------|----------|
| **Vector search** | IVFFlat index, 100 lists (tune if >100K apps) |
| **Trending view** | Materialized (refresh weekly or on-demand) |
| **Embedding gen** | Async background job, rate-limited (500ms between requests) |
| **Preview gen** | Async, timeout 60s, cleanup on failure |
| **Storage** | Supabase Storage (R2-backed), signed URLs 1-hour expiry |
| **Fallback search** | Full-text ILIKE (fast enough for <10K apps) |

---

## 6. Monitoring & Debugging

### 6.1 Check Embedding Status

```sql
SELECT id, app_name, search_embedding IS NOT NULL as has_embedding,
       avg_ux_rating, published_at
FROM generated_apps
WHERE is_public = true
ORDER BY published_at DESC
LIMIT 20;
```

### 6.2 Check UX Feedback

```sql
SELECT app_id, COUNT(*) as feedback_count, AVG(rating) as avg_rating
FROM ux_feedback
GROUP BY app_id
ORDER BY feedback_count DESC;
```

### 6.3 Embedding Sidecar Health

```bash
curl http://localhost:8087/health
```

If down, search degrades gracefully to full-text.

### 6.4 Preview URL Status

```sql
SELECT id, app_name, preview_urls->'landing' as landing_url,
       preview_urls->'dashboard' as dashboard_url
FROM generated_apps
WHERE is_public = true AND preview_urls IS NOT NULL
LIMIT 10;
```

---

## 7. Future Enhancements

- [ ] **Batch embedding endpoint** in :8087 for faster backfill
- [ ] **User preferences** (save searches, follow creators, notifications)
- [ ] **AI-powered recommendations** ("Apps like this", based on similarity + collaborative filtering)
- [ ] **Community collections** (curated lists by domain/use case)
- [ ] **Search analytics** (trending searches, click-through rates)
- [ ] **A/B testing** (ranking algorithms, sort order variations)
- [ ] **Image-to-3D preview** (auto-generate 3D model views of UI)

---

## 8. Migration & Rollback

### Forward (apply migration)
```bash
npm run migrate:remote -- --apply
```

### Rollback (remove new columns/tables)
```sql
-- Drop triggers
DROP TRIGGER IF EXISTS trigger_update_app_avg_ux_rating_insert ON ux_feedback;
DROP TRIGGER IF EXISTS trigger_update_app_avg_ux_rating_update ON ux_feedback;
DROP TRIGGER IF EXISTS trigger_update_app_avg_ux_rating_delete ON ux_feedback;
DROP FUNCTION IF EXISTS update_app_avg_ux_rating();

-- Drop view
DROP MATERIALIZED VIEW IF EXISTS gallery_trending;

-- Drop table
DROP TABLE IF EXISTS ux_feedback;

-- Drop columns from generated_apps
ALTER TABLE generated_apps
  DROP COLUMN IF EXISTS search_embedding,
  DROP COLUMN IF EXISTS preview_urls,
  DROP COLUMN IF EXISTS ux_score,
  DROP COLUMN IF EXISTS avg_ux_rating,
  DROP COLUMN IF EXISTS tech_stack,
  DROP COLUMN IF EXISTS deployment_ready;

-- Drop indices
DROP INDEX IF EXISTS idx_generated_apps_embedding;
DROP EXTENSION IF EXISTS vector;
```

---

## 9. References

- **nomic-embed-text**: https://huggingface.co/nomic-ai/nomic-embed-text
- **pgvector**: https://github.com/pgvector/pgvector
- **Supabase Storage**: https://supabase.com/docs/guides/storage
- **Playwright**: https://playwright.dev/

---

**Last Updated**: 2027-01-04 UYT
**Owner**: @ByeBut Studio Team
**Status**: ✅ Production-ready (Phase 2)
