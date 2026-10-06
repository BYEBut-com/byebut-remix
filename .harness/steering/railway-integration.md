# Railway Integration Guide — ByeBut Ecosystem

**Última actualización**: 2026-10-03  
**Status**: Opción de deployment (alternativa principal: Hetzner + Coolify)  
**Alcance**: Desarrollo, Staging, Producción

> **IMPORTANTE**: Hetzner + Coolify es la alternativa recomendada para producción.
> Ver `docs/HETZNER_COOLIFY_MIGRATION.md` para comparación de costos y migración.
>
> **Costo Railway**: ~$189/mes para stack completo
> **Costo Hetzner + Coolify**: ~$21/mes para stack completo (89% ahorro)

---

## 1. Propósito

Railway es una plataforma de deployment managed que orquesta todos los servicios de ByeUntil:

### Opciones de Deployment

| Plataforma            | Tipo             | Costo Mensual | Setup Time | Ops Work   |
| --------------------- | ---------------- | ------------- | ---------- | ---------- |
| **Railway**           | Managed PaaS     | ~$189         | 5 min      | Cero       |
| **Hetzner + Coolify** | Self-hosted PaaS | ~$21          | 1-2 horas  | Bajo-medio |

**Recomendación**: Usar Hetzner + Coolify para producción (costo predictible, sin límites de crédito). Railway puede usarse para staging o prototipado rápido.

---

## 1.1 Railway (Esta guía)

Railway orquesta los siguientes servicios:

| Servicio         | Tipo        | Puerto | URL                                     | Propósito                                 |
| ---------------- | ----------- | ------ | --------------------------------------- | ----------------------------------------- |
| Express Backend  | Node.js     | 3002   | `https://backend.railway.app`           | API principal (devices, auth, ESG)        |
| Rust Sidecar     | Rust Binary | 8080   | `https://rust-sidecar.railway.app`      | Local-First Intelligence + 5 Superpoderes |
| Next.js Frontend | Node.js     | 3000   | `https://frontend.railway.app` (Vercel) | Landing + Dashboard                       |
| PostgreSQL       | Database    | 5432   | Railway Managed                         | Supabase (o Railway Postgres)             |
| Redis            | Cache       | 6379   | Railway Managed                         | Session cache + Heartbeat buffer          |
| Device Agent     | Python      | N/A    | Ejecuta localmente en device            | Telemetría + Local-First logic            |

---

## 2. Setup de Railway (Paso a Paso)

### 2.1 Crear cuenta y proyecto

1. Ve a [https://railway.app](https://railway.app)
2. Sign up con GitHub (sincroniza automáticamente repos)
3. Crea un proyecto nuevo: `ByeBut-Remix`
4. Conecta tu repo: `github.com/USER/ByeBut-Remix`

### 2.2 Generar API Token

1. Ir a **Settings** → **Account** → **API Tokens**
2. Crear nuevo token: `Kiro-CI-CD`
3. Copiar el token (se muestra una sola vez): `ba0f0a8b-dc5d-4d84-9202-fa44cd9dcb54`
4. **NO commitear**. Agregar a GitHub Secrets:
   - Repository Settings → Secrets and variables → Actions
   - Nombre: `RAILWAY_TOKEN`
   - Valor: `ba0f0a8b-dc5d-4d84-9202-fa44cd9dcb54`

### 2.3 Obtener IDs de proyecto y servicios

```bash
# En Railway CLI (instalado: npm install -g @railway/cli)
railway login  # Usa el token anterior
railway projects list  # Obtén PROJECT_ID
railway services list --project <PROJECT_ID>  # Obtén SERVICE_IDs
```

Guarda en `.env` (NO en `.env.example`):

```env
RAILWAY_PROJECT_ID=abc123def456
RAILWAY_BACKEND_SERVICE_ID=svc_backend_xyz
RAILWAY_RUST_SIDECAR_SERVICE_ID=svc_rust_xyz
```

---

## 3. Servicios de Railway

### 3.1 Express Backend (Node.js)

**Archivo**: `.railway/backend.json`

```json
{
  "name": "byebut-backend",
  "runtime": "node:22",
  "startCommand": "npm run build && npm start",
  "buildCommand": "npm install && npm run build",
  "rootDirectory": "server",
  "envFile": ".env.production",
  "healthCheck": {
    "path": "/health",
    "interval": 30,
    "timeout": 10
  }
}
```

**Variables de Railway** (vía UI o CLI):

```bash
NODE_ENV=production
PORT=3002
DATABASE_URL=${{Postgres.INTERNAL_CONNECTION_STRING}}
REDIS_URL=${{Redis.INTERNAL_CONNECTION_STRING}}
SUPABASE_URL=https://bcnlkieshcjseyyqnrwx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<from Supabase>
DEVICE_JWT_SECRET=<32+ bytes hex>
```

**Deploy**: Push a `main` → GitHub Actions triggers `railway up --service backend`

---

### 3.2 Rust Sidecar (Cargo)

**Archivo**: `.railway/rust-sidecar.json`

```json
{
  "name": "byebut-rust-sidecar",
  "runtime": "rust:latest",
  "startCommand": "cargo run --release",
  "buildCommand": "cargo build --release",
  "rootDirectory": "rust-sidecar",
  "healthCheck": {
    "path": "/api/health",
    "interval": 30,
    "timeout": 10
  },
  "resources": {
    "cpu": "2",
    "memory": "2Gi"
  }
}
```

**Variables**: Hereda `DATABASE_URL`, `RUST_SIDECAR_PORT=8080`

**Deploy**: Manual o flag `--deploy-rust=true` en workflow

---

### 3.3 PostgreSQL (Railway Managed)

**Setup automático**: Al crear servicio PostgreSQL en Railway, obtiene:

- `INTERNAL_CONNECTION_STRING`: Para conectar desde otros servicios (recomendado)
- `EXTERNAL_CONNECTION_STRING`: Para conexiones externas (ej: pgAdmin)
- User: `postgres`
- Password: Generada y guardada por Railway

**En `.env.production`**:

```bash
DATABASE_URL=${{Postgres.INTERNAL_CONNECTION_STRING}}
```

**Migraciones**: Ejecutan automáticamente en build con:

```bash
# En server/package.json > build script
"build": "npm run migrate && tsc"
```

---

### 3.4 Redis (Railway Managed)

**Setup automático**: Al agregar servicio Redis:

- `INTERNAL_CONNECTION_STRING`: Uso interno
- Puerto: 6379

**En `.env.production`**:

```bash
REDIS_URL=${{Redis.INTERNAL_CONNECTION_STRING}}
```

**Heartbeat buffer**:

```typescript
// server/services/redisCache.ts
const redis = new Redis(process.env.REDIS_URL);
await redis.set(`heartbeat:${device_id}`, telemetry, 'EX', 3600); // 1h
```

---

## 4. GitHub Actions Integration

### 4.1 Workflow optimizado para Railway + Vercel

**Archivo**: `.github/workflows/railway-vercel-deploy.yml`

```yaml
name: Deploy to Railway + Vercel

on:
  push:
    branches: [main]

env:
  RAILWAY_TOKEN: ${{ secrets.RAILWAY_TOKEN }}
  VERCEL_TOKEN: ${{ secrets.VERCEL_TOKEN }}

jobs:
  # 1. Backend a Railway
  deploy-backend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
      - run: npm ci
      - run: npm run type-check && npm run lint
      - run: npm install -g @railway/cli
      - run: railway login
      - run: railway up --service backend
      - run: sleep 30 && curl -f ${{ secrets.RAILWAY_BACKEND_URL }}/health

  # 2. Rust Sidecar a Railway (opcional)
  deploy-rust:
    if: contains(github.event.head_commit.message, '[rust]')
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions-rs/toolchain@v1
        with:
          toolchain: stable
      - run: npm install -g @railway/cli && railway login
      - run: railway up --service rust-sidecar

  # 3. Frontend a Vercel
  deploy-frontend:
    needs: deploy-backend
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: amondnet/vercel-action@v25
        with:
          vercel-token: ${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: ${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: ${{ secrets.VERCEL_PROJECT_ID }}
          vercel-args: '--prod --env NEXT_PUBLIC_API_URL=${{ secrets.RAILWAY_BACKEND_URL }}'
          working-directory: ./landing-next
```

---

## 5. Environment Variables Strategy

### 5.1 Desarrollo local

```bash
# .env (NO commitear)
RAILWAY_TOKEN=ba0f0a8b-dc5d-4d84-9202-fa44cd9dcb54
RAILWAY_PROJECT_ID=abc123def456
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/byebut_db
REDIS_URL=redis://localhost:6379
NODE_ENV=development
```

### 5.2 Staging (Railway)

```bash
Railway UI → Settings → Variables
NODE_ENV=staging
DATABASE_URL=${{Postgres.INTERNAL_CONNECTION_STRING}}
REDIS_URL=${{Redis.INTERNAL_CONNECTION_STRING}}
SUPABASE_URL=https://staging-project.supabase.co
```

### 5.3 Producción (Railway)

```bash
Railway UI → Settings → Variables
NODE_ENV=production
DATABASE_URL=${{Postgres.INTERNAL_CONNECTION_STRING}}
REDIS_URL=${{Redis.INTERNAL_CONNECTION_STRING}}
SUPABASE_URL=https://bcnlkieshcjseyyqnrwx.supabase.co
ENABLE_ADMIN_DASHBOARD=false
BYEBUT_STORAGE_MODE=cloud
```

---

## 6. Monitoreo y Observability

### 6.1 Logs en Railway

```bash
# Ver logs de un servicio
railway logs --service backend --tail

# Ver logs del Rust Sidecar
railway logs --service rust-sidecar --follow
```

### 6.2 Métricas

Railway proporciona:

- CPU & Memory usage
- Network I/O
- Restart events
- Deployment history

Accesor vía Railway UI o API:

```bash
curl -H "Authorization: Bearer $RAILWAY_TOKEN" \
  https://api.railway.app/graphql \
  -d '{"query": "{ deployments { id status } }"}'
```

### 6.3 Alertas

Integrar con Slack (opcional):

```bash
# Railway UI → Integrations → Slack
# Configure canal #alerts
```

---

## 7. Scalability & Optimization

### 7.1 Recursos

```json
{
  "backend": {
    "cpu": "1", // 1 vCPU
    "memory": "1Gi" // 1 GB RAM
  },
  "rust-sidecar": {
    "cpu": "2",
    "memory": "2Gi"
  },
  "postgres": {
    "cpu": "1",
    "memory": "2Gi" // DB necesita más RAM
  }
}
```

### 7.2 Auto-scaling (futuro)

Railway soporta replicas:

```bash
railway service scale --replicas 3
```

---

## 8. Rollback & Disaster Recovery

### 8.1 Revertir deployment

```bash
# Ver deployment history
railway deployments list --service backend

# Ir a versión anterior
railway deployments rollback <deployment-id>
```

### 8.2 Backup de DB

```bash
# Backup manual
pg_dump $DATABASE_URL > backup.sql

# Restaurar
psql $DATABASE_URL < backup.sql
```

---

## 9. Cost Optimization

### 9.1 Railway pricing (Oct 2026)

- **Compute**: $0.000417/hour per GB (on-demand)
- **Postgres**: $5/month base + $0.10 per GB
- **Redis**: $2/month base + $0.10 per GB
- **Bandwidth**: $0.10 per GB egress

### 9.2 Reducir costos

1. **Development**: Usar SQLite local + Redis local en máquina
2. **Staging**: Usar tier menor de DB/Redis
3. **Production**: Mantener replicas mínimas (1-2)
4. **Cleanup**: Borrar deployments viejos & logs archivados

---

## 10. Checklists

### Pre-deployment

- [ ] Token RAILWAY_TOKEN guardado en GitHub Secrets
- [ ] PROJECT_ID y SERVICE_IDs obtenidos
- [ ] `.env.production` con vars correctas
- [ ] Health checks configurados (80+ status)
- [ ] Migraciones de DB lista para correr

### Post-deployment

- [ ] Backend responde en `/health` ✅
- [ ] Rust Sidecar responde en `/api/health` ✅
- [ ] Frontend conecta a `RAILWAY_BACKEND_URL` ✅
- [ ] Redis cache funcionando ✅
- [ ] Logs sin errores críticos ✅

---

## 11. Troubleshooting

| Problema                      | Solución                                                |
| ----------------------------- | ------------------------------------------------------- |
| `401 Unauthorized`            | Verificar `RAILWAY_TOKEN` en secrets                    |
| `Build failed: npm ERR`       | Revisar lockfile, ejecutar `npm ci`                     |
| `Health check timeout`        | Aumentar timeout a 30s, revisar startup logs            |
| `Database connection refused` | Usar `INTERNAL_CONNECTION_STRING` (no PUBLIC)           |
| `Out of memory`               | Aumentar recursos: `railway service scale --memory 2Gi` |

---

## 12. Roadmap (Próximas semanas)

- [ ] **Sem 1 (Oct 1-7)**: Backend LIVE en Railway
- [ ] **Sem 2 (Oct 8-14)**: Rust Sidecar deployable (optional)
- [ ] **Sem 3 (Oct 15-21)**: Auto-scale + alertas Slack
- [ ] **Sem 4 (Oct 22-28)**: Device Agent CI/CD (Python builds)

---

_Fuente de verdad de Railway Integration. Actualizar cuando haya cambios en URLs, IDs, o arquitectura._
