# Port Architecture - ByeBut Remix

## Overview

This document defines the port allocation for ByeBut Remix services across development and production.

## Development Environment

### Local Ports (Recommended)

| Port     | Service                     | Package         | Command                          | Status        |
| -------- | --------------------------- | --------------- | -------------------------------- | ------------- |
| **3000** | Frontend (React + Vite)     | Root            | `npm run dev`                    | ✅ Primary    |
| **3001** | Backend (Node.js + Express) | Root            | `npm run dev:server`             | ✅ Primary    |
| **3002** | Landing Page (Next.js)      | `landing-next/` | `npm run dev` (in landing-next/) | ⚠️ Deprecated |
| **5432** | PostgreSQL (Local)          | Supabase        | `supabase start`                 | Optional      |
| **6379** | Redis (Local)               | Supabase        | `supabase start`                 | Optional      |
| **8080** | Rust Sidecar                | `rust-sidecar/` | `cargo run`                      | Optional      |

### Running Locally

#### Option 1: Frontend + Backend (Recommended)

````bash
# Terminal 1 - Frontend

npm run dev
# Runs at [http://localhost:3000](http://localhost:3000)

# Terminal 2 - Backend

npm run dev:server
# Runs at [http://localhost:3002](http://localhost:3002)

# Terminal 3 (optional) - Rust Sidecar

cd rust-sidecar
cargo run
# Runs at [http://localhost:8080](http://localhost:8080)

```text
#### Option 2: All Services

```bash
npm run dev:all
# Uses concurrently to run frontend + backend
# Frontend: [http://localhost:3000](http://localhost:3000)
# Backend: [http://localhost:3002](http://localhost:3002)

```text
#### Option 3: With Local DB

```bash
# Terminal 1 - Start Supabase local

supabase start

# Terminal 2 - Frontend

npm run dev

# Terminal 3 - Backend

npm run dev:server

```text
## Production Environment

### Cloud Deployment

| Service          | Host           | Port | URL                       | Status    |
| ---------------- | -------------- | ---- | ------------------------- | --------- |
| **Frontend**     | Vercel         | 443  | [https://byebut.com](https://byebut.com)        | ✅ Active |
| **Backend**      | AWS/Railway    | 443  | [https://api.byebut.com](https://api.byebut.com)    | ✅ Active |
| **Database**     | Supabase Cloud | 5432 | Connected via secure URL  | ✅ Active |
| **Rust Sidecar** | AWS/Railway    | 443  | Via internal service mesh | ✅ Active |

### HTTPS Only

- All production services use HTTPS (port 443)
- Automatic redirects from HTTP (80) to HTTPS (443)
- TLS certificates managed by Vercel/AWS

## Port Conflicts & Resolution

### ❌ Previous Conflict

```Before (August 2026):

- Backend: port 3001
- Landing-next: port 3001 ← CONFLICT!

```text
### ✅ Current (August 2026+)

```After (Resolved):

- Backend: port 3001
- Landing-next: port 3002 ← SEPARATE

```text
### 🗑️ Note

Since `landing-next` is deprecated, port 3002 will eventually be freed up once landing-next is removed.

## Firewall & Network Rules

### Development (Local)

- Localhost only: `127.0.0.1:*`
- No external access by default
- Use `--host=0.0.0.0` for network access

### Production

- CloudFlare DDoS protection enabled
- WAF rules for API endpoints
- Rate limiting on all public endpoints
- IP whitelisting for admin endpoints

## Environment Variables

### Frontend (.env.local)

```bash
VITE_API_URL=[http://localhost:3002](http://localhost:3002)  # Development
VITE_API_URL=[https://api.byebut.com](https://api.byebut.com)  # Production

```text
### Backend (.env)

```bash
FRONTEND_URL=[http://localhost:3000](http://localhost:3000)  # Development
FRONTEND_URL=[https://byebut.com](https://byebut.com)     # Production
RUST_SIDECAR_URL=[http://localhost:8080](http://localhost:8080)  # Development
RUST_SIDECAR_URL=[https://sidecar.api.byebut.com](https://sidecar.api.byebut.com)  # Production

```text
### Rust Sidecar (.env)

```bash
NODE_BACKEND_URL=[http://localhost:3002](http://localhost:3002)  # Development
NODE_BACKEND_URL=[https://api.byebut.com](https://api.byebut.com)  # Production

```text
## Docker Compose (Future)

For containerized local development:

```yaml
services:
  frontend:
    image: byebut-frontend
    ports: ['3000:3000']
  backend:
    image: byebut-remix
    ports: ['3001:3001']
  rust-sidecar:
    image: byebut-sidecar
    ports: ['8080:8080']
  database:
    image: postgres:15
    ports: ['5432:5432']

```text
## Common Issues

### "Port Already in Use"

```bash
# Find process using port 3000

lsof -i :3000

# Kill process (macOS/Linux)

kill -9 <PID>

# Or use different port

npm run dev -- --port=3000

```text
### "Connection Refused"

```bash
# Check if service is running

curl [http://localhost:3002/api/health](http://localhost:3002/api/health)

# Start backend if not running

npm run dev:server

```text
### CORS Errors

- Ensure `FRONTEND_URL` environment variables are correctly set
- Check CORS headers in backend middleware

## Monitoring

### Health Checks

```bash
# Frontend

curl [http://localhost:3000](http://localhost:3000)

# Backend

curl [http://localhost:3002/api/health](http://localhost:3002/api/health)

# Rust Sidecar

curl [http://localhost:8080/health](http://localhost:8080/health)

# Database

psql -h localhost -U postgres -d byebut_db -c "SELECT 1"

```text
## Scaling Considerations

For high-traffic scenarios:

- Frontend: Served via CDN (Vercel edge network)
- Backend: Horizontal scaling with load balancer
- Database: Supabase managed scaling
- Sidecar: Multi-instance deployment via Kubernetes

## References

- Vite Port Configuration: [https://vitejs.dev/config/server-options.html](https://vitejs.dev/config/server-options.html)
- Express Listen Port: [https://expressjs.com/en/api/app.html#app.listen](https://expressjs.com/en/api/app.html#app.listen)
- Next.js Port: [https://nextjs.org/docs/app/api-reference/next-config-js#port](https://nextjs.org/docs/app/api-reference/next-config-js#port)
- Vercel Deployments: [https://vercel.com/docs](https://vercel.com/docs)

## Updated

August 2026

## Approver

Architecture Review Board
````
