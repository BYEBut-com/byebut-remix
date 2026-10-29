# Video Streaming & Scheduled Programming API

Complete documentation for ByeBut's video streaming API, including endpoints, authentication, error handling, and code examples.

## Table of Contents

- [Overview](#overview)
- [Quick Start](#quick-start)
- [Authentication](#authentication)
- [Base URL](#base-url)
- [API Endpoints](#api-endpoints)
- [Request/Response Examples](#requestresponse-examples)
- [Error Handling](#error-handling)
- [Rate Limiting](#rate-limiting)
- [Status Codes Reference](#status-codes-reference)
- [SDKs & Code Generation](#sdks--code-generation)
- [Webhooks](#webhooks)
- [Best Practices](#best-practices)

## Overview

The Video Streaming & Scheduled Programming API provides endpoints to:

- **Upload** video metadata and associate with cloud storage URLs
- **Manage** video lifecycle (draft → scheduled → published → archived)
- **Schedule** videos for automatic publication at specific dates/times
- **Query** user's video library with filtering and pagination
- **Delete** videos when no longer needed

**Key Features:**

- JWT-based authentication via Supabase
- Pagination support for video listings
- Video status filtering (draft, scheduled, published, failed, archived)
- Automatic publication via scheduled_at timestamp
- Row-level security (users see only their own videos)
- Full audit trail (created_at, updated_at, published_at timestamps)

## Quick Start

### 1. Get Authentication Token

First, authenticate with Supabase to obtain a JWT token:

```bash
# Login with email/password
curl -X POST https://api.byebut.com/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "your-password"
  }'

# Response contains access_token JWT
# Use this token for all subsequent requests
```

### 2. Upload a Video

```bash
curl -X POST https://api.byebut.com/api/v1/video \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Birthday Party 2026",
    "description": "Family celebration at the beach",
    "storage_url": "https://s3.amazonaws.com/byebut-videos/video-123.mp4",
    "thumbnail_url": "https://s3.amazonaws.com/byebut-videos/video-123-thumb.jpg",
    "metadata": {
      "duration_seconds": 120,
      "bitrate_kbps": 5000,
      "resolution": "1920x1080",
      "file_size_bytes": 125000000
    }
  }'

# Response (201 Created):
# {
#   "id": "550e8400-e29b-41d4-a716-446655440000",
#   "user_id": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
#   "title": "Birthday Party 2026",
#   "status": "draft",
#   "created_at": "2026-09-05T10:30:00Z",
#   ...
# }
```

### 3. Schedule for Publication

```bash
curl -X PUT https://api.byebut.com/api/v1/video/550e8400-e29b-41d4-a716-446655440000/schedule \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "scheduled_at": "2026-12-25T18:00:00Z"
  }'

# Response (200 OK):
# {
#   "id": "550e8400-e29b-41d4-a716-446655440000",
#   "status": "scheduled",
#   "scheduled_at": "2026-12-25T18:00:00Z",
#   ...
# }
```

### 4. List Your Videos

```bash
curl "https://api.byebut.com/api/v1/video?status=published&limit=20&offset=0" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Response (200 OK):
# {
#   "data": [
#     {
#       "id": "550e8400-e29b-41d4-a716-446655440000",
#       "title": "Birthday Party 2026",
#       "status": "published",
#       ...
#     }
#   ],
#   "limit": 20,
#   "offset": 0,
#   "total": 1
# }
```

## Authentication

All endpoints require a valid Supabase JWT token in the `Authorization` header:

```bash
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### How to Obtain a Token

1. **Web Frontend (Automatic)**: Supabase Auth handles token generation and refresh automatically
2. **Mobile/Desktop (Manual)**:
   ```bash
   curl -X POST https://[your-supabase-project].supabase.co/auth/v1/token \
     -H "Content-Type: application/x-www-form-urlencoded" \
     -d "grant_type=password&email=user@example.com&password=password&gotrue_meta_provider=email"
   ```
3. **API Key** (for service-to-service): Use `x-api-key` header instead (requires separate setup)

### Token Expiration

- JWT tokens expire after **1 hour** by default
- Use the refresh token to obtain a new JWT
- Implement token refresh logic in your client to avoid 401 errors

## Base URL

| Environment | Base URL                                |
| ----------- | --------------------------------------- |
| Development | `http://localhost:3002/api/v1`          |
| Staging     | `https://staging-api.byebut.com/api/v1` |
| Production  | `https://api.byebut.com/api/v1`         |

All examples use the production URL. Replace with your environment's base URL.

## API Endpoints

### Health Check

**Endpoint:** `GET /video/health`

Check if the video service and database are operational.

```bash
curl https://api.byebut.com/api/v1/video/health
```

**Response (200):**

```json
{
  "status": "ok",
  "service": "video"
}
```

### List Videos

**Endpoint:** `GET /video`

Retrieve paginated list of videos for the authenticated user.

**Query Parameters:**

- `status` (optional): Filter by status (`draft`, `scheduled`, `published`, `failed`, `archived`)
- `limit` (optional, default: 20, max: 100): Number of videos per page
- `offset` (optional, default: 0): Number of videos to skip

**Example:**

```bash
curl "https://api.byebut.com/api/v1/video?status=published&limit=50&offset=0" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

**Response (200):**

```json
{
  "data": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "user_id": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
      "title": "Birthday Party 2026",
      "description": "Family celebration at the beach",
      "storage_url": "https://s3.amazonaws.com/byebut-videos/video-123.mp4",
      "thumbnail_url": "https://s3.amazonaws.com/byebut-videos/video-123-thumb.jpg",
      "duration_seconds": 120,
      "bitrate_kbps": 5000,
      "resolution": "1920x1080",
      "file_size_bytes": 125000000,
      "scheduled_at": "2026-12-25T18:00:00Z",
      "status": "published",
      "error_message": null,
      "created_at": "2026-09-05T10:30:00Z",
      "updated_at": "2026-12-25T18:00:00Z",
      "published_at": "2026-12-25T18:00:00Z"
    }
  ],
  "limit": 50,
  "offset": 0,
  "total": 1
}
```

### Upload Video

**Endpoint:** `POST /video`

Create a new video with metadata. Video status is automatically set to `draft`.

**Request Body:**

```json
{
  "title": "Birthday Party 2026",
  "description": "Family celebration at the beach",
  "storage_url": "https://s3.amazonaws.com/byebut-videos/video-123.mp4",
  "thumbnail_url": "https://s3.amazonaws.com/byebut-videos/video-123-thumb.jpg",
  "metadata": {
    "duration_seconds": 120,
    "bitrate_kbps": 5000,
    "resolution": "1920x1080",
    "file_size_bytes": 125000000
  }
}
```

**Response (201):**

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "user_id": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
  "title": "Birthday Party 2026",
  "status": "draft",
  "created_at": "2026-09-05T10:30:00Z",
  "updated_at": "2026-09-05T10:30:00Z",
  ...
}
```

### Get Video

**Endpoint:** `GET /video/{videoId}`

Retrieve metadata for a specific video by ID. Only the video owner can access it.

**Example:**

```bash
curl https://api.byebut.com/api/v1/video/550e8400-e29b-41d4-a716-446655440000 \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

**Response (200):**

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "user_id": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
  "title": "Birthday Party 2026",
  "status": "published",
  ...
}
```

### Schedule Video

**Endpoint:** `PUT /video/{videoId}/schedule`

Schedule video for automatic publication at a specific date/time, or revert to draft status.

**Request Body:**

```json
{
  "scheduled_at": "2026-12-25T18:00:00Z"
}
```

To revert to draft, send `null`:

```json
{
  "scheduled_at": null
}
```

**Response (200):**

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "scheduled",
  "scheduled_at": "2026-12-25T18:00:00Z",
  ...
}
```

### Delete Video

**Endpoint:** `DELETE /video/{videoId}`

Permanently delete a video. This operation is irreversible.

**Example:**

```bash
curl -X DELETE https://api.byebut.com/api/v1/video/550e8400-e29b-41d4-a716-446655440000 \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

**Response (204 No Content):**

```
(empty response body)
```

## Request/Response Examples

### Example 1: Full Video Upload Workflow

```bash
# Step 1: Upload video
VIDEO_RESPONSE=$(curl -s -X POST https://api.byebut.com/api/v1/video \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Beach Day",
    "storage_url": "https://s3.amazonaws.com/videos/beach.mp4",
    "metadata": {
      "duration_seconds": 300,
      "resolution": "1920x1080"
    }
  }')

VIDEO_ID=$(echo $VIDEO_RESPONSE | jq -r '.id')
echo "Created video: $VIDEO_ID"

# Step 2: Schedule for publication
curl -s -X PUT https://api.byebut.com/api/v1/video/$VIDEO_ID/schedule \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "scheduled_at": "2026-12-25T18:00:00Z"
  }' | jq '.'

# Step 3: Retrieve video details
curl -s https://api.byebut.com/api/v1/video/$VIDEO_ID \
  -H "Authorization: Bearer $TOKEN" | jq '.'

# Step 4: List all published videos
curl -s "https://api.byebut.com/api/v1/video?status=published" \
  -H "Authorization: Bearer $TOKEN" | jq '.'
```

### Example 2: Pagination

```bash
# Fetch videos in batches of 25
LIMIT=25
TOTAL_FETCHED=0

while true; do
  RESPONSE=$(curl -s "https://api.byebut.com/api/v1/video?limit=$LIMIT&offset=$TOTAL_FETCHED" \
    -H "Authorization: Bearer $TOKEN")

  VIDEOS=$(echo $RESPONSE | jq '.data | length')

  if [ "$VIDEOS" -eq 0 ]; then
    break
  fi

  echo $RESPONSE | jq '.data[] | {id, title, status}'

  TOTAL_FETCHED=$((TOTAL_FETCHED + VIDEOS))
done
```

## Error Handling

All endpoints follow a consistent error response format:

### Error Response Structure

**Format 1: General Error**

```json
{
  "error": "Error message describing what went wrong",
  "details": null
}
```

**Format 2: Validation Error**

```json
{
  "error": "Invalid input",
  "details": [
    {
      "path": ["title"],
      "message": "String must contain at least 1 character(s)"
    },
    {
      "path": ["metadata", "duration_seconds"],
      "message": "Number must be greater than 0"
    }
  ]
}
```

### Common Errors

| Status | Error                          | Cause                                      | Solution                                  |
| ------ | ------------------------------ | ------------------------------------------ | ----------------------------------------- |
| 400    | `Invalid input`                | Validation error in request body           | Check field types and constraints         |
| 401    | `User not authenticated`       | Missing or invalid JWT token               | Include valid JWT in Authorization header |
| 401    | `Missing authorization header` | No Authorization header provided           | Add `Authorization: Bearer <token>`       |
| 404    | `Video not found`              | Video doesn't exist or user doesn't own it | Verify video ID and ownership             |
| 500    | `Internal server error`        | Server-side error                          | Try again; contact support if persists    |
| 503    | `Database connection failed`   | Database unavailable                       | Video service health check failed         |

### Error Handling in Code

**JavaScript/Node.js:**

```javascript
async function uploadVideo(title, storageUrl, token) {
  try {
    const response = await fetch('https://api.byebut.com/api/v1/video', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title,
        storage_url: storageUrl,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();

      if (response.status === 400) {
        console.error('Validation error:', errorData.details);
      } else if (response.status === 401) {
        console.error('Authentication error:', errorData.error);
      } else {
        console.error('Error:', errorData.error);
      }

      throw new Error(`${response.status}: ${errorData.error}`);
    }

    return await response.json();
  } catch (error) {
    console.error('Request failed:', error);
    throw error;
  }
}
```

**Python:**

```python
import requests

def upload_video(title, storage_url, token):
    url = 'https://api.byebut.com/api/v1/video'
    headers = {
        'Authorization': f'Bearer {token}',
        'Content-Type': 'application/json'
    }
    data = {
        'title': title,
        'storage_url': storage_url
    }

    response = requests.post(url, json=data, headers=headers)

    if response.status_code != 201:
        error_data = response.json()
        print(f"Error ({response.status_code}): {error_data['error']}")
        if 'details' in error_data and error_data['details']:
            for detail in error_data['details']:
                print(f"  - {detail['path']}: {detail['message']}")
        raise Exception(f"Failed to upload video: {error_data['error']}")

    return response.json()
```

## Rate Limiting

The video API applies rate limiting to prevent abuse:

| Endpoint                   | Rate Limit   | Window   |
| -------------------------- | ------------ | -------- |
| `GET /video`               | 100 requests | 1 minute |
| `POST /video`              | 20 requests  | 1 minute |
| `GET /video/{id}`          | 200 requests | 1 minute |
| `PUT /video/{id}/schedule` | 50 requests  | 1 minute |
| `DELETE /video/{id}`       | 30 requests  | 1 minute |

### Rate Limit Headers

All responses include rate limiting information:

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1630873200
```

### Handling Rate Limits

When rate limit is exceeded (HTTP 429):

```json
{
  "error": "Too many requests",
  "details": {
    "retry_after": 60
  }
}
```

**Best Practice:** Implement exponential backoff:

```javascript
async function fetchWithRetry(url, options, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const response = await fetch(url, options);

    if (response.status === 429) {
      const retryAfter = response.headers.get('Retry-After') || 2 ** attempt;
      console.log(`Rate limited. Retrying after ${retryAfter}s...`);
      await new Promise((resolve) => setTimeout(resolve, retryAfter * 1000));
      continue;
    }

    return response;
  }

  throw new Error('Max retries exceeded');
}
```

## Status Codes Reference

| Code | Status                | Meaning                           |
| ---- | --------------------- | --------------------------------- |
| 200  | OK                    | Request succeeded                 |
| 201  | Created               | Video successfully created        |
| 204  | No Content            | Video successfully deleted        |
| 400  | Bad Request           | Validation error in request       |
| 401  | Unauthorized          | Invalid or missing authentication |
| 404  | Not Found             | Video or resource not found       |
| 429  | Too Many Requests     | Rate limit exceeded               |
| 500  | Internal Server Error | Server-side error                 |
| 503  | Service Unavailable   | Database or service down          |

## SDKs & Code Generation

### OpenAPI Spec

The Video API is documented in OpenAPI 3.0 format. Generate client SDKs using:

```bash
# Using OpenAPI Generator CLI
openapi-generator-cli generate -i video-streaming-openapi.yaml \
  -g typescript-axios \
  -o ./generated-client

# Using Swagger Codegen
swagger-codegen generate -i video-streaming-openapi.yaml \
  -l javascript \
  -o ./client-js
```

### Recommended SDKs

- **JavaScript/TypeScript**: [@swagger-api/swagger-js](https://github.com/swagger-api/swagger-js)
- **Python**: [bravado](https://github.com/Yelp/bravado)
- **Go**: [go-swagger](https://github.com/go-swagger/go-swagger)
- **Java**: [OpenAPI Generator](https://openapi-generator.tech/)
- **Ruby**: [swagger-client](https://github.com/swagger-api/swagger-codegen)

## Webhooks

### Incoming Webhooks

Video lifecycle events can trigger webhooks. Configure webhook URLs in your account settings.

**Events:**

- `video.created`: Video successfully uploaded
- `video.scheduled`: Video scheduled for publication
- `video.published`: Video published automatically
- `video.failed`: Video publication failed

**Webhook Payload:**

```json
{
  "event": "video.published",
  "timestamp": "2026-12-25T18:00:00Z",
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "user_id": "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
    "title": "Birthday Party 2026",
    "status": "published",
    "published_at": "2026-12-25T18:00:00Z"
  }
}
```

## Best Practices

### 1. **Always Validate Input**

- Validate video URLs before uploading
- Check file sizes and formats on client-side before sending to API
- Use metadata to store technical information

### 2. **Handle Errors Gracefully**

- Implement exponential backoff for retries
- Log all errors for debugging
- Provide user-friendly error messages

### 3. **Optimize Performance**

- Use pagination with reasonable limit (20-50 per page)
- Cache video metadata when possible
- Filter by status to reduce payload size

### 4. **Security**

- Never expose JWT tokens in client-side code
- Use HTTPS for all requests
- Rotate access tokens regularly
- Implement CORS properly to prevent token leaks

### 5. **Monitoring**

- Monitor rate limit headers to detect throttling
- Set up alerts for errors and failed videos
- Track video upload and scheduling metrics

### 6. **Data Management**

- Archive old videos instead of deleting when possible
- Implement soft deletes with archival timestamps
- Maintain audit trail of all video operations

## Support

For issues or questions:

- **Documentation**: https://docs.byebut.com
- **Email**: api-support@byebut.com
- **Slack**: #api-support channel in ByeBut workspace
- **Status Page**: https://status.byebut.com

## Changelog

### Version 1.0.0 (2026-09-05)

- Initial release of Video Streaming & Scheduled Programming API
- 6 endpoints for video management
- Full OpenAPI 3.0 documentation
- JWT authentication via Supabase
- Pagination and filtering support
- Video scheduling with automatic publication

---

**API Documentation Version**: 1.0.0  
**Last Updated**: 2026-09-05  
**Stability**: Stable
