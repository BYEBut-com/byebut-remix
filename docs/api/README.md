# Video Streaming & Scheduled Programming API

Complete reference documentation for ByeBut's video streaming API, including endpoints, authentication, error handling, and practical examples.

## Quick Links

- **Full Documentation**: See `VIDEO_API_README.md` for complete guide
- **OpenAPI Spec**: `video-streaming-openapi.yaml` (OpenAPI 3.0)
- **Interactive Docs**: Run `npm run swagger` (from landing-next/) to view Swagger UI

## Quick Start

### 1. Authenticate

```bash
# Get JWT token from Supabase
curl -X POST https://[your-supabase-project].supabase.co/auth/v1/signup \
  -H "apikey: YOUR_SUPABASE_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "secure_password"
  }'

# Extract access_token from response
TOKEN="your_jwt_token_here"
```

### 2. Health Check (No Auth Required)

```bash
curl http://localhost:3102/api/v1/video/health
# Response: { "status": "ok", "service": "video" }
```

### 3. Upload Video

```bash
curl -X POST http://localhost:3102/api/v1/video \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "My First Video",
    "storage_url": "https://example.com/video.mp4",
    "metadata": {
      "duration_seconds": 120,
      "resolution": "1920x1080"
    }
  }'
```

### 4. Schedule Publication

```bash
curl -X PUT http://localhost:3102/api/v1/video/{videoId}/schedule \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "scheduled_at": "2026-12-25T18:00:00Z"
  }'
```

### 5. List Videos

```bash
curl "http://localhost:3102/api/v1/video?status=published&limit=20" \
  -H "Authorization: Bearer $TOKEN"
```

## API Endpoints

| Method | Path                        | Description             | Auth Required |
| ------ | --------------------------- | ----------------------- | ------------- |
| GET    | `/video/health`             | Health check            | No            |
| GET    | `/video`                    | List videos (paginated) | Yes           |
| POST   | `/video`                    | Upload video            | Yes           |
| GET    | `/video/{videoId}`          | Get video metadata      | Yes           |
| DELETE | `/video/{videoId}`          | Delete video            | Yes           |
| PUT    | `/video/{videoId}/schedule` | Schedule publication    | Yes           |

## Base URLs

| Environment | URL                                     |
| ----------- | --------------------------------------- |
| Development | `http://localhost:3102/api/v1`          |
| Staging     | `https://staging-api.byebut.com/api/v1` |
| Production  | `https://api.byebut.com/api/v1`         |

## Status Codes

| Code | Meaning                                    |
| ---- | ------------------------------------------ |
| 200  | OK - Operation succeeded                   |
| 201  | Created - Resource created successfully    |
| 204  | No Content - Resource deleted successfully |
| 400  | Bad Request - Validation error             |
| 401  | Unauthorized - Missing/invalid JWT         |
| 404  | Not Found - Resource not found             |
| 503  | Service Unavailable - Database down        |

## Common Errors

### 401 Unauthorized

**Problem**: JWT token missing or invalid  
**Solution**: Check `Authorization: Bearer <token>` header

### 400 Bad Request (Validation Error)

**Problem**: Invalid input data  
**Solution**: Verify field types match OpenAPI schema

### 404 Not Found

**Problem**: Video doesn't exist or user doesn't own it  
**Solution**: Verify video ID and user ownership

## Request Examples

### JavaScript/Node.js

```javascript
const token = 'your_jwt_token';

// Upload video
const response = await fetch('http://localhost:3102/api/v1/video', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    title: 'My Video',
    storage_url: 'https://example.com/video.mp4',
  }),
});

const video = await response.json();
console.log('Created video:', video.id);
```

### Python

```python
import requests

token = 'your_jwt_token'
headers = {
    'Authorization': f'Bearer {token}',
    'Content-Type': 'application/json'
}

# Upload video
response = requests.post(
    'http://localhost:3102/api/v1/video',
    headers=headers,
    json={
        'title': 'My Video',
        'storage_url': 'https://example.com/video.mp4'
    }
)

video = response.json()
print(f"Created video: {video['id']}")
```

## Video Lifecycle

```
draft → scheduled → published
  ↓                    ↓
  └────── archived ←──┘
```

- **draft**: Created but not scheduled
- **scheduled**: Scheduled for future publication
- **published**: Currently published and visible
- **archived**: Archived by user or system
- **failed**: Publication failed (check error_message)

## Pagination

```bash
# Get first 20 videos
curl "http://localhost:3102/api/v1/video?limit=20&offset=0" \
  -H "Authorization: Bearer $TOKEN"

# Get next 20 videos
curl "http://localhost:3102/api/v1/video?limit=20&offset=20" \
  -H "Authorization: Bearer $TOKEN"
```

## Rate Limiting

- **GET /video**: 100 requests/minute
- **POST /video**: 20 requests/minute
- **GET /video/{id}**: 200 requests/minute
- **PUT /video/{id}/schedule**: 50 requests/minute
- **DELETE /video/{id}**: 30 requests/minute

Headers include rate limit info:

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1630873200
```

## Viewing Interactive Documentation

### Option 1: Swagger UI (Recommended)

```bash
cd landing-next
npm run swagger
# Opens http://localhost:8001
```

### Option 2: Generate OpenAPI Client

```bash
# Using openapi-generator-cli
openapi-generator-cli generate \
  -i ../docs/api/video-streaming-openapi.yaml \
  -g typescript-axios \
  -o ./generated-client

# Using swagger-codegen
swagger-codegen generate \
  -i ../docs/api/video-streaming-openapi.yaml \
  -l javascript \
  -o ./client-js
```

## Best Practices

✅ **DO**:

- Always validate input before sending
- Use pagination for large result sets
- Implement exponential backoff for retries
- Cache video metadata when possible
- Use HTTPS for all requests in production

❌ **DON'T**:

- Expose JWT tokens in client-side code
- Make requests without proper error handling
- Commit `.env` files with secrets
- Use hardcoded localhost URLs in production
- Ignore rate limit headers

## Troubleshooting

### Connection Refused

- Verify server is running: `curl http://localhost:3102/api/v1/video/health`
- Check port 3002 is not blocked by firewall

### 401 Unauthorized

- Verify JWT token is valid and not expired
- Check header format: `Authorization: Bearer <token>`

### 400 Validation Error

- Check all required fields are present
- Verify field types match schema
- Ensure URLs are properly formatted

### 503 Service Unavailable

- Database connection failed
- Wait a few seconds and retry
- Check database connection in logs

## Support

- **Docs**: https://docs.byebut.com
- **Email**: api-support@byebut.com
- **Issues**: GitHub Issues in ByeBut repository

## Related Files

- `video-streaming-openapi.yaml` - Full OpenAPI 3.0 specification
- `VIDEO_API_README.md` - Comprehensive API documentation
- `ROUTES.md` - Express routes documentation
- `SERVICES.md` - Backend services documentation

---

**API Version**: 1.0.0  
**Last Updated**: 2026-09-05  
**Status**: Stable
