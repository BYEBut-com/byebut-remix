# Game Dev Sidecar API Documentation

**Port**: 8090  
**Base URL**: `http://127.0.0.1:8090`

## Overview

The Game Dev Sidecar provides HTTP endpoints for asset generation and integration with game engines (Unity, Unreal, Godot). It bridges game development workflows with the ByeBut ecosystem, including:

- **Asset Generation**: Leverage rust-media-sidecar:8083 DPG (Differentiable Procedural Generation) engine
- **Game Design**: AI-assisted game design document generation
- **Code Translation**: Cross-platform code translation (C#, C++, GDScript)
- **Character Consistency**: ML-based consistency checking for character sprites and models

---

## API Endpoints

### Health Check

**Endpoint**: `GET /health`

**Response** (200 OK):

```json
{
  "status": "healthy",
  "service": "rust-game-dev-sidecar",
  "version": "0.1.0",
  "port": 8090,
  "timestamp": "2026-11-06T15:22:30.123456Z"
}
```

---

## Unity API

### Generate Unity Asset

**Endpoint**: `POST /api/v1/unity/generate`

**Description**: Generate game assets for Unity using DPG engine from media-sidecar

**Request Body**:

```json
{
  "prompt": "procedural castle with towers",
  "output_type": "image",
  "format": "hd",
  "quality": "cinematic",
  "custom_width": 2048,
  "custom_height": 2048
}
```

**Request Fields**:

- `prompt` (string, required): Text description of the asset to generate
- `output_type` (string): Either "image" or "video"
- `format` (string): "square", "hd", "portrait", "story"
- `quality` (string): "draft", "standard", "cinematic"
- `custom_width` (integer, optional): Custom width in pixels (default: 1024)
- `custom_height` (integer, optional): Custom height in pixels (default: 1024)

**Response** (200 OK):

```json
{
  "success": true,
  "asset_id": "550e8400-e29b-41d4-a716-446655440000",
  "asset_data": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "width": 2048,
  "height": 2048,
  "carbon_footprint_g": 0.45,
  "generation_time_ms": 2341,
  "error": null
}
```

**Response Fields**:

- `success` (boolean): Whether generation succeeded
- `asset_id` (string): Unique identifier for the asset
- `asset_data` (string): Base64-encoded image data
- `carbon_footprint_g` (float): CO2 emissions in grams
- `generation_time_ms` (integer): Time taken in milliseconds

**Error Response** (500 Internal Server Error):

```json
{
  "success": false,
  "asset_id": "550e8400-e29b-41d4-a716-446655440001",
  "asset_data": null,
  "width": 1024,
  "height": 1024,
  "carbon_footprint_g": 0.0,
  "generation_time_ms": 0,
  "error": "Service bridge error: connection refused"
}
```

### Unity Status

**Endpoint**: `GET /api/v1/unity/status`

**Response** (200 OK):

```json
{
  "status": "ready",
  "version": "0.1.0",
  "supported_formats": ["square", "hd", "portrait", "story"],
  "supported_qualities": ["draft", "standard", "cinematic"],
  "supported_output_types": ["image", "video"]
}
```

---

## Unreal API

### Generate Unreal Asset

**Endpoint**: `POST /api/v1/unreal/generate`

**Description**: Generate blueprints and assets for Unreal Engine

**Request Body**:

```json
{
  "prompt": "sci-fi robot character",
  "output_type": "image",
  "format": "hd",
  "quality": "standard",
  "width": 1920,
  "height": 1080
}
```

**Response** (200 OK):

```json
{
  "success": true,
  "asset_id": "660e8400-e29b-41d4-a716-446655440001",
  "asset_data": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "width": 1920,
  "height": 1080,
  "carbon_footprint_g": 0.38,
  "generation_time_ms": 1856,
  "error": null
}
```

### Unreal Status

**Endpoint**: `GET /api/v1/unreal/status`

**Response** (200 OK):

```json
{
  "status": "ready",
  "version": "0.1.0",
  "blueprint_support": true,
  "sequencer_integration": true,
  "supported_output_types": ["image", "video"]
}
```

---

## Godot API

### Generate Godot Asset

**Endpoint**: `POST /api/v1/godot/generate`

**Description**: Generate scenes and assets for Godot Engine

**Request Body**:

```json
{
  "prompt": "fantasy tavern environment",
  "output_type": "image",
  "format": "square",
  "quality": "draft",
  "width": 1024,
  "height": 1024
}
```

**Response** (200 OK):

```json
{
  "success": true,
  "asset_id": "770e8400-e29b-41d4-a716-446655440002",
  "asset_data": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "width": 1024,
  "height": 1024,
  "carbon_footprint_g": 0.12,
  "generation_time_ms": 892,
  "error": null
}
```

### Godot Status

**Endpoint**: `GET /api/v1/godot/status`

**Response** (200 OK):

```json
{
  "status": "ready",
  "version": "0.1.0",
  "gdscript_support": true,
  "supported_output_types": ["image", "video"]
}
```

---

## Game Learning API

### Get Learning Metrics

**Endpoint**: `GET /api/v1/game-dev/learning/metrics`

**Response** (200 OK):

```json
{
  "metrics": {
    "total_assets_generated": 42,
    "total_generation_time_ms": 94342,
    "average_generation_time_ms": 2246,
    "carbon_footprint_total_g": 18.94
  },
  "timestamp": "2026-11-06T15:22:30.123456Z"
}
```

### Get Learning Insights

**Endpoint**: `GET /api/v1/game-dev/learning/insights`

**Response** (200 OK):

```json
{
  "insights": [
    {
      "domain": "asset_generation",
      "pattern": "cinematic_quality_requires_more_time",
      "confidence": 0.92,
      "recommendation": "Consider draft quality for rapid iteration"
    }
  ],
  "timestamp": "2026-11-06T15:22:30.123456Z"
}
```

### Sync Learning

**Endpoint**: `POST /api/v1/game-dev/learning/sync`

**Response** (200 OK):

```json
{
  "status": "synced",
  "timestamp": "2026-11-06T15:22:30.123456Z"
}
```

---

## cURL Examples

### Generate Unity Asset

```bash
curl -X POST http://127.0.0.1:8090/api/v1/unity/generate \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "procedural enemy character",
    "output_type": "image",
    "format": "square",
    "quality": "standard",
    "custom_width": 1024,
    "custom_height": 1024
  }'
```

### Generate Unreal Blueprint

```bash
curl -X POST http://127.0.0.1:8090/api/v1/unreal/generate \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "futuristic weapon model",
    "output_type": "image",
    "format": "hd",
    "quality": "cinematic"
  }'
```

### Get Health Status

```bash
curl http://127.0.0.1:8090/health
```

---

## Integration with Media Sidecar

The Game Dev Sidecar automatically routes asset generation requests to `rust-media-sidecar:8083` using the DPG (Differentiable Procedural Generation) engine.

**Media Sidecar Endpoint** (internal):

- `POST /api/v1/fusion/dpg/generate`

**Circuit Breaker Pattern**:

- If media-sidecar is unavailable, the sidecar returns a fallback response with `success: false`
- Clients should retry requests or use draft quality for faster responses

---

## Error Handling

### Common Error Scenarios

#### 500 - Media Sidecar Unavailable

```json
{
  "success": false,
  "error": "Service bridge error: connection refused"
}
```

**Resolution**: Ensure rust-media-sidecar is running on port 8083

#### 400 - Invalid Request

```json
{
  "success": false,
  "error": "Invalid request format"
}
```

**Resolution**: Verify request body matches schema

---

## Performance Metrics

### Typical Response Times

- **Draft quality**: 500-1000ms
- **Standard quality**: 1500-2500ms
- **Cinematic quality**: 2500-5000ms

### Carbon Footprint

- **Draft**: ~0.10g CO2
- **Standard**: ~0.30g CO2
- **Cinematic**: ~0.50g CO2

---

## Future Enhancements

- WebSocket support for real-time streaming
- Batch asset generation endpoints
- Advanced game design templates
- Multi-platform deployment configurations

---

Generated: 2026-11-06  
Version: 1.0.0  
ByeBut Game Dev Sidecar Team
