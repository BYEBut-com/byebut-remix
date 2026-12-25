> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Security Guidelines - ByeBut Project

## Internal API Key Management

### Purpose

The `INTERNAL_API_KEY` is used for service-to-service communication between the Node.js backend and Rust sidecar. This key protects internal endpoints from unauthorized access.

### Best Practices

#### 1. Never Commit Real Keys

**CRITICAL**: Never commit actual API keys to version control. Use placeholder values in `.env.example` files.

```bash
# ✅ CORRECT - Placeholder in .env.example
INTERNAL_API_KEY=dev-internal-key-12345

# ❌ WRONG - Real key in .env.example
INTERNAL_API_KEY=abc123def456ghi789jkl012mno345pq
```

#### 2. Generate Strong Keys in Production

Use OpenSSL to generate cryptographically secure random keys:

```bash
# Generate a 32-byte hex key (recommended)
openssl rand -hex 32

# Example output: 7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b
```

#### 3. Different Keys per Environment

Use different keys for development, staging, and production:

```bash
# Development
INTERNAL_API_KEY=dev-internal-key-12345

# Staging
INTERNAL_API_KEY=staging-internal-key-67890

# Production (generate with openssl rand -hex 32)
INTERNAL_API_KEY=prod-[generated-secure-key]
```

#### 4. Key Rotation Schedule

Rotate internal API keys periodically:

- **Development**: Monthly or when compromised
- **Staging**: Quarterly
- **Production**: Every 6 months or immediately if compromised

#### 5. Environment Variable Configuration

**Node.js Backend (.env):**

```bash
INTERNAL_API_KEY=your-generated-key-here
NODE_BACKEND_URL=http://localhost:3001
```

**Rust Sidecar (.env):**

```bash
INTERNAL_API_KEY=your-generated-key-here
NODE_BACKEND_URL=http://localhost:3001
```

**IMPORTANT**: Both backends must use the same `INTERNAL_API_KEY` for communication to work.

### Implementation Details

#### Current Protected Endpoints

- `POST /api/notifications/connectivity-alert` (Node.js)
- Internal service communication from Rust to Node.js

#### Key Validation

The key is validated via the `X-API-Key` header:

```bash
# Example request from Rust to Node.js
curl -X POST http://localhost:3001/api/notifications/connectivity-alert \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-internal-api-key" \
  -d '{"parentUserId":"123","deviceName":"Phone","status":"offline"}'
```

### Security Checklist

- [ ] Keys are generated using `openssl rand -hex 32`
- [ ] Different keys for each environment (dev/staging/prod)
- [ ] Keys are stored in environment variables, never in code
- [ ] `.env` files are in `.gitignore`
- [ ] Only placeholder values in `.env.example`
- [ ] Key rotation schedule is documented
- [ ] Both backends use the same key for communication
- [ ] Keys are rotated immediately if compromised

### Troubleshooting

#### "Unauthorized" Errors

If you see 401 Unauthorized errors between services:

1. Verify `INTERNAL_API_KEY` matches in both `.env` files
2. Check that the key is passed in the `X-API-Key` header
3. Ensure no whitespace or special characters in the key

#### Connection Issues

If Rust cannot reach Node.js:

1. Verify `NODE_BACKEND_URL` is correct
2. Check that Node.js backend is running
3. Ensure no firewall blocking the connection
4. Verify both services are on the same network

### Monitoring and Alerts

Set up monitoring for:

- Failed authentication attempts (indicates key compromise)
- High rate of internal API calls (indicates potential abuse)
- Connection failures between services

### Incident Response

If a key is compromised:

1. **Immediately** generate a new key using `openssl rand -hex 32`
2. Update `.env` files in both backends
3. Restart both services
4. Investigate the source of the compromise
5. Review logs for unauthorized access attempts
6. Document the incident and improve prevention measures

---

**Last Updated**: 2026-07-30
**Version**: 1.0
**Maintained By**: ByeBut Security Team
