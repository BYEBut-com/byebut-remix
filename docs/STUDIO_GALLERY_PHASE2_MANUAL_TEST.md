# Studio Gallery Phase 2 — Manual Verification Guide

This guide walks through testing Phase 2 without requiring a full build. All endpoints are live.

---

## Prerequisites

```bash
# Backend running
npm run dev:up web  # or pm2 start ecosystem.config.cjs

# Check status
npm run session:check | grep "express"
# Should show: ✅ express-api   http://127.0.0.1:3102 HTTP 200

# Verify DB migration applied
npm run migrate:remote -- --status
# Should show: 136 versiones registradas (or similar)
```

---

## Test Flow

### 1. Verify Database Schema

```bash
# SSH to Supabase or use psql:
psql "$DATABASE_URL" -c "
SELECT column_name FROM information_schema.columns 
WHERE table_name = 'generated_apps' 
ORDER BY ordinal_position;
"
```

Should include new columns:
- `search_embedding` (vector, 384)
- `preview_urls` (jsonb)
- `avg_ux_rating` (numeric)
- `ux_score` (numeric)
- `tech_stack` (jsonb)
- `deployment_ready` (boolean)

```bash
# Verify ux_feedback table exists
psql "$DATABASE_URL" -c "
SELECT * FROM ux_feedback LIMIT 1;
"
# Should return 0 rows (empty table OK)
```

---

### 2. Test Semantic Search Endpoint

**Endpoint**: `GET /api/v1/studio/gallery/search?q=<query>`

```bash
# Get a valid JWT (from your user session, or test user)
export JWT="<your-jwt-token>"

# Test 1: Valid search query
curl -X GET "http://localhost:3102/api/v1/studio/gallery/search?q=restaurant" \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json"

# Expected response:
{
  "success": true,
  "query": "restaurant",
  "query_embedding_available": true|false,
  "count": 0,  # May be 0 if no apps in DB
  "apps": []
}

# Test 2: Search with filters
curl -X GET "http://localhost:3102/api/v1/studio/gallery/search?q=booking&domain=hospitality&min_rating=3" \
  -H "Authorization: Bearer $JWT"

# Test 3: Short query (should fail)
curl -X GET "http://localhost:3102/api/v1/studio/gallery/search?q=a" \
  -H "Authorization: Bearer $JWT"

# Expected: 400 error
{
  "error": "Query too short",
  "message": "q parameter must be at least 2 characters"
}
```

---

### 3. Test Preview URLs Endpoint

**Endpoint**: `GET /api/v1/studio/gallery/:id/preview`

```bash
# First, get an app ID from gallery (or use test UUID)
export APP_ID="11111111-1111-1111-1111-111111111111"

# Test preview fetch (will return 404 if app doesn't exist in DB, that's OK)
curl -X GET "http://localhost:3102/api/v1/studio/gallery/$APP_ID/preview" \
  -H "Authorization: Bearer $JWT"

# Expected response (if app exists):
{
  "success": true,
  "app_id": "...",
  "app_name": "...",
  "preview_urls": {
    "landing": null,  # Will be null until preview generation runs
    "dashboard": null
  }
}
```

---

### 4. Test UX Feedback Submission

**Endpoint**: `POST /api/v1/studio/gallery/:id/feedback`

```bash
# Insert a test app first (manual or via generate endpoint)
# For now, we'll test with a UUID (will fail with 404 if app not public)

# Test valid feedback
curl -X POST "http://localhost:3102/api/v1/studio/gallery/$APP_ID/feedback" \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{
    "rating": 4,
    "category": "ui",
    "feedback_text": "Great interface, could use dark mode"
  }'

# Expected response:
{
  "success": true,
  "feedback_id": "...",
  "rating": 4,
  "category": "ui",
  "app_avg_ux_rating": 4.0
}

# Test invalid rating (should fail)
curl -X POST "http://localhost:3102/api/v1/studio/gallery/$APP_ID/feedback" \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{
    "rating": 10,
    "category": "ui"
  }'

# Expected: 400 error
{
  "error": "Invalid rating",
  "message": "rating must be integer between 1 and 5"
}

# Test duplicate feedback (should update, not fail)
curl -X POST "http://localhost:3102/api/v1/studio/gallery/$APP_ID/feedback" \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{
    "rating": 5,  # Changed from 4
    "category": "features"
  }'

# Expected: success with updated_at timestamp
```

---

### 5. Test Trending Leaderboard

**Endpoint**: `GET /api/v1/studio/gallery/trending`

```bash
# Fetch top-rated apps
curl -X GET "http://localhost:3102/api/v1/studio/gallery/trending?limit=10" \
  -H "Authorization: Bearer $JWT"

# Expected response:
{
  "success": true,
  "count": 0,  # 0 if no public apps in DB
  "apps": [
    {
      "id": "...",
      "app_name": "...",
      "avg_ux_rating": 4.5,
      "ux_score": 0.85,
      "total_feedback_count": 3,
      "published_at": "2027-01-02T..."
    }
  ],
  "note": "Top rated apps from the Gallery Extraordinary"
}

# Test limit capping (should max at 100)
curl -X GET "http://localhost:3102/api/v1/studio/gallery/trending?limit=1000" \
  -H "Authorization: Bearer $JWT"
```

---

### 6. Test Facets (Filters)

**Endpoint**: `GET /api/v1/studio/gallery/facets`

```bash
curl -X GET "http://localhost:3102/api/v1/studio/gallery/facets" \
  -H "Authorization: Bearer $JWT"

# Expected response:
{
  "success": true,
  "facets": {
    "domains": [
      { "domain": "hospitality", "count": 5 },
      { "domain": "ecommerce", "count": 3 }
    ],
    "ratings": {
      "unrated": 2,
      "3.0+": 1,
      "4.0+": 2,
      "4.5+": 0
    }
  }
}
```

---

## End-to-End Workflow

### Step 1: Create a Test App (Optional)

If you want to test with a real app:

```bash
# Generate via POST /api/v1/studio/generate
curl -X POST "http://localhost:3102/api/v1/studio/generate" \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "A simple booking app for restaurants"
  }'

# Response: { "success": true, "app_id": "...", ... }

export GENERATED_APP_ID="<app_id_from_response>"

# Publish it
curl -X POST "http://localhost:3102/api/v1/studio/apps/$GENERATED_APP_ID/publish" \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{
    "is_public": true,
    "gallery_description": "Book restaurants in your city"
  }'
```

### Step 2: Trigger Embedding Generation

Manual backfill (optional, production would have async job):

```bash
# Option A: Via script
node --loader ts-node/esm server/scripts/generate-app-embeddings.ts --app-id=$GENERATED_APP_ID

# Option B: Check logs
npm run dev:up web  # check logs for embedding generation status
```

### Step 3: Search for the App

```bash
curl -X GET "http://localhost:3102/api/v1/studio/gallery/search?q=booking" \
  -H "Authorization: Bearer $JWT"

# Should find the app if embedding was generated
```

### Step 4: Rate the App

```bash
curl -X POST "http://localhost:3102/api/v1/studio/gallery/$GENERATED_APP_ID/feedback" \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{
    "rating": 5,
    "category": "features",
    "feedback_text": "Perfect for my use case!"
  }'
```

### Step 5: Verify Rating Materialization

```bash
# Query database to verify trigger updated avg_ux_rating
psql "$DATABASE_URL" -c "
SELECT id, app_name, avg_ux_rating 
FROM generated_apps 
WHERE id = '$GENERATED_APP_ID';
"

# Should show avg_ux_rating = 5.0
```

---

## Debugging

### Q: Embedding service not responding

**Check**:
```bash
curl http://localhost:8087/health
# Should return 200 OK

# Check logs
pm2 logs rust-prediction-sidecar | tail -20
```

**Fallback**: Endpoints degrade to full-text search (ILIKE).

### Q: Database connection failed

**Check**:
```bash
npm run session:check | grep postgres
# Should show: ✅ postgres:up

# Verify credentials
echo $DATABASE_URL  # Should not be empty
```

### Q: Permission denied on UX feedback

**Causes**:
- App not public (`is_public = false`)
- User not authenticated

**Check**:
```bash
# Verify JWT is valid
curl http://localhost:3102/api/v1/me \
  -H "Authorization: Bearer $JWT"

# Verify app is public
psql "$DATABASE_URL" -c "
SELECT id, is_public FROM generated_apps 
WHERE id = '<app_id>';
"
```

### Q: Preview URLs are null

**Expected behavior** until preview generation is implemented:
- `generateAppPreviews()` requires Playwright (not auto-installed)
- Production would run as async background job
- For now, URLs gracefully remain null

**To test**:
```bash
npm install playwright  # Manual install

# Then manually trigger:
node --loader ts-node/esm -e "
import { generateAppPreviews } from './server/services/previewGeneratorService.js';
const result = await generateAppPreviews({
  appId: 'test-id',
  appName: 'Test App',
  zipPath: '/path/to/app.zip'
});
console.log(result);
"
```

---

## Checklist

- [ ] Database migration applied (`npm run migrate:remote -- --status`)
- [ ] New tables exist (`ux_feedback`, `gallery_trending`)
- [ ] New columns on `generated_apps` exist
- [ ] Backend running and healthy (`npm run session:check`)
- [ ] `/gallery/search` endpoint returns 200
- [ ] `/gallery/trending` endpoint returns 200
- [ ] `/gallery/facets` endpoint returns 200
- [ ] `/gallery/:id/feedback` POST accepts valid ratings
- [ ] `/gallery/:id/feedback` POST rejects invalid ratings
- [ ] Trigger works (avg_ux_rating materializes after feedback insert)
- [ ] RLS policies prevent private app access
- [ ] Search degrades to full-text if embedding sidecar down

---

**Last Updated**: 2027-01-04 UYT
**Next Steps**: 
- [ ] Generate sample data for UI testing
- [ ] Implement preview generation in production
- [ ] Add frontend Gallery component (Fase 3)
