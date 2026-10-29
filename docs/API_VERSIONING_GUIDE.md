# ByeBut API Versioning Guide

## Overview

This API uses semantic versioning with a clear migration path between versions.

## Versioning Strategy

### Current Versions

- **v1** (Stable): Current production-ready API
- **v2** (Beta): Advanced features for early adopters
- **Legacy** (Deprecated): Original endpoints (will be removed Dec 2026)

### URL Structure

````/api/v1/{resource} # Stable version (recommended)
/api/v2/{resource}      # Beta features (opt-in)
/api/{resource}         # Legacy (deprecated, use /api/v1)

```text
## Version Features

### v1 (Current Stable)

- Authentication & authorization
- Device management
- Payments (Mercado Pago + Stripe)
- Organizations
- Basic analytics
- Webhooks

### v2 (Beta - Coming Soon)

- Advanced filtering
- Batch operations
- Real-time WebSocket endpoints
- Enhanced analytics
- Custom workflows

## Migration Guide

### From Legacy to v1

**Before (Deprecated):**

```http
GET /api/organizations
POST /api/devices

```text
**After (v1):**

```http
GET /api/v1/organizations
POST /api/v1/devices

```text
### Deprecation Timeline

- **Now**: Legacy routes show deprecation headers
- **Q4 2026**: Legacy routes will be removed
- **Q1 2027**: v2 becomes stable

## Deprecation Headers

Legacy routes return these headers:

```X-API-Deprecation: true
X-API-Deprecation-Date: 2026-12-31
X-API-Migrate-To: /api/v1{path}

```text
## Rate Limiting by Version

- **v1**: Standard rate limits (100 req/min)
- **v2**: Higher limits for beta testing (200 req/min)
- **Legacy**: Reduced limits (50 req/min to encourage migration)

## Breaking Changes Policy

- Breaking changes only in major version bumps
- 6-month deprecation notice for breaking changes
- Migration guides provided for all breaking changes
- Backward compatibility maintained when possible

## Best Practices

1. **Always use versioned endpoints**: `/api/v1/...` instead of `/api/...`
2. **Pin API version in production**: Don't auto-upgrade without testing
3. **Monitor deprecation headers**: Update clients when warned
4. **Test beta features**: Use v2 endpoints for new features

## Client Libraries

Official libraries automatically handle versioning:

- **JavaScript**: `byebut-js` (defaults to v1)
- **Python**: `byebut-python` (defaults to v1)
- **Go**: `byebut-go` (defaults to v1)

Configure version:

```javascript
const client = new ByeButClient({
  apiVersion: 'v1', // or 'v2' for beta features
  apiKey: 'your-api-key',
});

```text
## Version Detection

To detect API version programmatically:

```http
GET /api/version

```text
Response:

```json
{
  "stable": "v1",
  "beta": "v2",
  "deprecated": "legacy",
  "latest": "v1"
}

```text
## Error Responses

Version-specific errors include version information:

```json
{
  "error": "VERSION_MISMATCH",
  "message": "This endpoint requires API v2",
  "current_version": "v1",
  "required_version": "v2",
  "migration_guide": "[https://docs.byebut.com/api/v2-migration"](https://docs.byebut.com/api/v2-migration")
}

```text
## Support Policy

- **v1**: Full support until 2027-12-31
- **v2**: Community support (beta), full support after stable release
- **Legacy**: Security patches only until deprecation date

## Documentation

- v1 docs: [https://docs.byebut.com/api/v1](https://docs.byebut.com/api/v1)
- v2 docs: [https://docs.byebut.com/api/v2](https://docs.byebut.com/api/v2)
- Migration guides: [https://docs.byebut.com/migration](https://docs.byebut.com/migration)
````
