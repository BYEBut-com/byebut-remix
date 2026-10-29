# Rust Sidecar Integration - Environment Variables

This document describes the environment variables required for the Rust sidecar integration.

## Backend (Node.js) Variables

### Required for Production

```bash
# Rust Sidecar URL
RUST_SIDECAR_URL=http://localhost:8080

# Backend Server
PORT=3001
NODE_ENV=production

# Frontend URL (for CORS)
FRONTEND_URL=https://your-frontend-url.com

# Database
DATABASE_URL=postgresql://user:password@localhost:5432/byebut_db

# JWT Secret
JWT_SECRET=your-jwt-secret-key
```

### Optional

```bash
# Logging
LOG_LEVEL=info

# CORS Origins (comma-separated)
ALLOWED_ORIGINS=https://your-frontend-url.com,https://another-url.com
```

## Rust Sidecar Variables

### Required

```bash
# Server Configuration
HOST=127.0.0.1
PORT=8080

# Database
DATABASE_URL=postgresql://postgres:password@localhost/byebut_dev

# Security
JWT_SECRET=your-jwt-secret-key
API_KEY=your-api-key
```

### Optional

```bash
# Logging
RUST_LOG=info

# CO2 Tracking
CARBON_INTENSITY_DEFAULT=0.5
CARBON_INTENSITY_LATAM=0.45

# Feature Flags
ENABLE_WEBSOCKET=true
ENABLE_METRICS=true
ENABLE_TRACING=true
ENABLE_SENTIMENT_ANALYSIS=false
ENABLE_FRAUD_DETECTION=true
```

## Integration Flow

1. **Backend starts** → Reads `RUST_SIDECAR_URL` from environment
2. **Backend initializes bridge** → Creates `RustSidecarBridge` instance with timeout
3. **Sidecar starts** → Listens on configured `HOST:PORT`
4. **Health check** → Backend calls `/api/health` on sidecar
5. **Swarm operations** → Backend proxies requests via bridge to sidecar

## Testing Configuration

For local development, use the following minimal configuration:

**Backend (.env):**

```bash
RUST_SIDECAR_URL=http://localhost:8080
PORT=3001
NODE_ENV=development
```

**Sidecar (.env):**

```bash
HOST=127.0.0.1
PORT=8080
JWT_SECRET=dev_jwt_secret_change_in_production
DATABASE_URL=postgresql://postgres:password@localhost/byebut_dev
RUST_LOG=info
```

## Security Notes

- Never commit `.env` files to version control
- Use strong, randomly generated secrets in production
- Rotate JWT secrets regularly
- Use HTTPS in production environments
- Restrict CORS origins to trusted domains only

## Troubleshooting

### Sidecar not responding

- Verify `RUST_SIDECAR_URL` is correct
- Check sidecar logs for startup errors
- Ensure port 8080 is not blocked by firewall

### Bridge timeout errors

- Increase timeout in `RustSidecarBridge` constructor
- Check network latency between backend and sidecar
- Verify sidecar is not under heavy load

### Authentication failures

- Ensure `JWT_SECRET` matches between backend and sidecar
- Check token expiration times
- Verify CORS headers are properly configured
