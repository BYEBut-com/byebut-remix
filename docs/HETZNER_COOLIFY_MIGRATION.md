# Hetzner + Coolify Migration Guide — ByeBut Ecosystem

**Última actualización**: 2026-10-03
**Status**: Plan de migración listo
**Prioridad**: ALTA - Desbloqueo de deployment

---

## 📋 Resumen Ejecutivo

### ¿Por qué migrar?

| Problema Railway                        | Solución Hetzner + Coolify                |
| --------------------------------------- | ----------------------------------------- |
| Trials que vencen (30 días)             | Sin límites de tiempo                     |
| Límites de crédito ($5-20 crédito)      | Precio fijo mensual, sin credit limits    |
| Pricing por uso (escalable a $500+/mes) | Precio plano ($6-35/mes para TODO)        |
| Bloqueo cuando se agota crédito         | Servicio nunca se detiene por crédito     |
| 4 regiones fijas                        | Cualquier región con Hetzner (EU, US, SG) |

### Costos Comparativos (Octubre 2026)

#### Railway (Estimado para ByeBut Stack)

| Servicio                         | Railway Pricing | Costo Mensual    |
| -------------------------------- | --------------- | ---------------- |
| Express Backend (1 vCPU, 1 GB)   | ~$30/mo         | $30              |
| Rust Sidecar (1 vCPU, 2 GB)      | ~$40/mo         | $40              |
| PostgreSQL (2 vCPU, 4 GB, 50 GB) | ~$87/mo         | $87              |
| Redis (1 vCPU, 1 GB)             | ~$30/mo         | $30              |
| Bandwidth (estimated 50 GB)      | $0.05/GB        | $2.50            |
| **TOTAL**                        |                 | **~$189.50/mes** |

#### Hetzner + Coolify (Estimado para ByeBut Stack)

| Servicio                             | Hetzner Pricing | Costo Mensual |
| ------------------------------------ | --------------- | ------------- |
| CPX22 (2 vCPU, 4 GB RAM, 80 GB NVMe) | €19.49/mo       | ~$21          |
| PostgreSQL (incluido en Coolify)     | GRATIS          | $0            |
| Redis (incluido en Coolify)          | GRATIS          | $0            |
| Bandwidth (20 TB incluido)           | GRATIS          | $0            |
| Coolify (self-hosted)                | GRATIS          | $0            |
| **TOTAL**                            |                 | **~$21/mes**  |

### Ahorro: ~$168.50/mes (89% menos)

---

## 🎯 Arquitectura Target

### Servicios en un solo VPS

````text
┌─────────────────────────────────────────────────────────┐
│  Hetzner CPX22 (2 vCPU, 4 GB RAM, 80 GB NVMe)          │
│                                                          │
│  ┌──────────────────────────────────────────────────┐  │
│  │  Coolify v4.1.1 (Port 8000)                     │  │
│  │  - Git-based deployments                        │  │
│  │  - Auto SSL (Let's Encrypt)                     │  │
│  │  - Reverse proxy (Traefik)                      │  │
│  └──────────────────────────────────────────────────┘  │
│                                                          │
│  ┌──────────────────────────────────────────────────┐  │
│  │  Applications (Docker Containers)               │  │
│  │  ├─ Express Backend (Port 3002)                  │  │
│  │  ├─ Rust Sidecar (Port 8080)                    │  │
│  │  └─ Next.js Frontend (Port 3000)                │  │
│  └──────────────────────────────────────────────────┘  │
│                                                          │
│  ┌──────────────────────────────────────────────────┐  │
│  │  Databases (Coolify One-Click)                  │  │
│  │  ├─ PostgreSQL 18 (Port 5432)                   │  │
│  │  └─ Redis (Port 6379)                           │  │
│  └──────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────┘

```text
### Dominios y Routing

| Servicio          | Dominio            | Puerto (interna) | Puerto (externa) |
| ----------------- | ------------------ | ---------------- | ---------------- |
| Express Backend   | api.byebut.com     | 3002             | 443 (SSL)        |
| Rust Sidecar      | rust.byebut.com    | 8080             | 443 (SSL)        |
| Next.js Frontend  | www.byebut.com     | 3000             | 443 (SSL)        |
| Coolify Dashboard | coolify.byebut.com | 8000             | 443 (SSL)        |

---

## 🚀 Plan de Migración (4 Fases)

### FASE 1: Preparación (Día 1)

#### 1.1 Crear cuenta Hetzner

1. Ve a <[https://console.hetzner.com>](https://console.hetzner.com>)
2. Sign up con email
3. Verifica identidad (KYC requerido)
4. Agregar método de pago (PayPal o tarjeta)

#### 1.2 Crear VPS

**Recomendación**: CPX22 (2 vCPU, 4 GB RAM, 80 GB NVMe)

```bash
# En Hetzner Console

1. Servers → Add Server
2. Location: Helsinki (fsn1) o Falkenstein (nbg1)
3. Image: Ubuntu 24.04 LTS
4. Type: CPX22 (2 vCPU, 4 GB RAM, 80 GB NVMe)
5. SSH Key: Agregar tu clave pública SSH
6. Firewall: Crear firewall para puertos 22, 80, 443, 8000
7. Name: byebut-prod-1
8. Costo: €19.49/mo (~$21)

```text
#### 1.3 Preparar servidor

```bash
# SSH al servidor

ssh root@<SERVER_IP>

# Actualizar sistema

apt update && apt upgrade -y

# Instalar Docker y Docker Compose

curl -fsSL [https://get.docker.com](https://get.docker.com) -o get-docker.sh
sh get-docker.sh
usermod -aG docker $USER

# Instalar Coolify

curl -fsSL [https://cdn.coollabs.io/coolify/install.sh](https://cdn.coollabs.io/coolify/install.sh) | bash

# Coolify se instala en /data/coolify
# Acceso: [http://<SERVER_IP>:8000](http://<SERVER_IP>:8000)

```text
#### 1.4 Configurar DNS

**En Cloudflare (u otro proveedor DNS)**:

```text
A records:
api.byebut.com → <SERVER_IP>
rust.byebut.com → <SERVER_IP>
www.byebut.com → <SERVER_IP>
coolify.byebut.com → <SERVER_IP>

Proxy: Enable (para Cloudflare SSL)

```text
---

### FASE 2: Configurar Coolify (Día 1-2)

#### 2.1 Primer login en Coolify

1. Acceder a [http://<SERVER_IP>:8000](http://<SERVER_IP>:8000)
2. Crear cuenta admin
3. Agregar GitHub App:
   - Settings → Sources → Add → GitHub
   - Crear app: `coolify-byebut-prod`
   - Autorizar repo `ByeBut-Remix`

#### 2.2 Conectar servidor a Coolify

```bash
# En Coolify Dashboard

1. Servers → Add Server
2. SSH Private Key: Copiar tu clave privada
3. IP Address: <SERVER_IP>
4. Port: 22 (o 2222 si cambiaste SSH)
5. User: root (Coolify necesita root para escribir configs)
6. Click "Validate Connection"

```text
#### 2.3 Crear proyecto

```bash

1. Projects → New Project
2. Name: ByeBut-Remix
3. Description: Fullstack parental control system

```text
---

### FASE 3: Deploy Servicios (Día 2-3)

#### 3.1 Deploy PostgreSQL

```bash

1. Project: ByeBut-Remix
2. Add Resource → Database → PostgreSQL
3. Server: byebut-prod-1
4. Network: default
5. Image: PostgreSQL 18 (postgres:18-alpine)
6. Start

# Copiar Internal URL para apps
# postgresql://postgres:<password>@postgres:5432/postgres

```text
#### 3.2 Deploy Redis

```bash

1. Project: ByeBut-Remix
2. Add Resource → Database → Redis
3. Server: byebway-prod-1
4. Network: default
5. Start

# Copiar Internal URL
# redis://redis:6379

```text
#### 3.3 Deploy Express Backend

```bash

1. Project: ByeBut-Remix
2. Add Resource → Application
3. Source: GitHub → ByeBut-Remix
4. Branch: main
5. Base Directory: /server
6. Build Pack: Nixpacks (auto-detect Node.js)
7. Port: 3002
8. Environment Variables:
   NODE_ENV=production
   PORT=3002
   DATABASE_URL=<PostgreSQL Internal URL>
   REDIS_URL=<Redis Internal URL>
   SUPABASE_URL=[https://bcnlkieshcjseyyqnrwx.supabase.co](https://bcnlkieshcjseyyqnrwx.supabase.co)
   SUPABASE_SERVICE_ROLE_KEY=<from .env>
   DEVICE_JWT_SECRET=<32+ chars hex>

1. Domain: api.byebut.com
2. Deploy

```text
#### 3.4 Deploy Rust Sidecar

```bash

1. Project: ByeBut-Remix
2. Add Resource → Application
3. Source: GitHub → ByeBut-Remix
4. Branch: main
5. Base Directory: /rust-sidecar
6. Build Pack: Dockerfile (crear Dockerfile en rust-sidecar/)
7. Port: 8080
8. Environment Variables:
   RUST_SIDECAR_PORT=8080
   DATABASE_URL=<PostgreSQL Internal URL>

1. Domain: rust.byebut.com
2. Deploy

```text
**Dockerfile para Rust Sidecar** (crear en `rust-sidecar/Dockerfile`):

```dockerfile
FROM rust:1.82-slim as builder
WORKDIR /app
COPY . .
RUN cargo build --release

FROM debian:bookworm-slim
WORKDIR /app
COPY --from=builder /app/target/release/rust-sidecar /usr/local/bin/rust-sidecar
EXPOSE 8080
CMD ["rust-sidecar"]

```text
#### 3.5 Deploy Next.js Frontend

```bash

1. Project: ByeBut-Remix
2. Add Resource → Application
3. Source: GitHub → ByeBut-Remix
4. Branch: main
5. Base Directory: /landing-next
6. Build Pack: Nixpacks (auto-detect Next.js)
7. Port: 3000
8. Environment Variables:
   NODE_ENV=production
   NEXT_PUBLIC_API_URL=[https://api.byebut.com](https://api.byebut.com)
   NEXT_PUBLIC_SUPABASE_URL=[https://bcnlkieshcjseyyqnrwx.supabase.co](https://bcnlkieshcjseyyqnrwx.supabase.co)
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<from .env>
   NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=4a5a54881d3c5d7a5b6f54ae4a1c834c

1. Domain: www.byebut.com
2. Deploy

```text
---

### FASE 4: Verificación y Cutover (Día 3-4)

#### 4.1 Health Checks

```bash
# Test backend

curl [https://api.byebut.com/health](https://api.byebut.com/health)

# Test rust sidecar

curl [https://rust.byebut.com/api/health](https://rust.byebut.com/api/health)

# Test frontend

curl [https://www.byebut.com](https://www.byebut.com)

```text
#### 4.2 Migration de Datos

```bash
# Export desde Railway PostgreSQL

pg_dump $RAILWAY_DATABASE_URL > backup.sql

# Import a Coolify PostgreSQL

psql $COOLIFY_POSTGRES_URL < backup.sql

```text
#### 4.3 DNS Cutover

```bash
# Cambiar DNS de Railway a Hetzner
# api.byebut.com → <HETZNER_IP>
# www.byebut.com → <HETZNER_IP>

```text
#### 4.4 Decommission Railway

```bash
#
1. Railway UI → Project → Delete
2. Eliminar Railway API Token de GitHub Secrets
3. Actualizar documentación

```text
---

## 🔧 Dockerfiles Necesarios

### Rust Sidecar Dockerfile

Crear `rust-sidecar/Dockerfile`:

```dockerfile
# Build stage

FROM rust:1.82-slim as builder

WORKDIR /app

# Install dependencies

RUN apt-get update && apt-get install -y \
    pkg-config \
    libssl-dev \
    && rm -rf /var/lib/apt/lists/*

# Copy source

COPY . .

# Build release

RUN cargo build --release

# Runtime stage

FROM debian:bookworm-slim

WORKDIR /app

# Install runtime dependencies

RUN apt-get update && apt-get install -y \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Copy binary

COPY --from=builder /app/target/release/rust-sidecar /usr/local/bin/rust-sidecar

# Expose port

EXPOSE 8080

# Run

CMD ["rust-sidecar"]

```text
### Express Backend Dockerfile (opcional)

Si Nixpacks falla, crear `server/Dockerfile`:

```dockerfile
FROM node:22-alpine

WORKDIR /app


COPY package*.json ./
RUN npm ci --only=production


COPY . .

# Build TypeScript

RUN npm run build


EXPOSE 3002


CMD ["npm", "start"]

```text
---

## 📊 Comparación Detallada

### Feature Comparison

| Feature               | Railway          | Hetzner + Coolify        |
| --------------------- | ---------------- | ------------------------ |
| **Setup time**        | 5 min            | 1-2 horas                |
| **Git-based deploy**  | ✅               | ✅                       |
| **Auto SSL**          | ✅               | ✅ (Let's Encrypt)       |
| **Managed databases** | ✅               | ✅ (one-click)           |
| **Logs UI**           | ✅               | ✅                       |
| **Metrics**           | ✅               | ✅ (Docker stats)        |
| **Auto-scaling**      | ✅               | ❌ (manual resize)       |
| **Multi-region**      | 4 regions        | Cualquier región Hetzner |
| **Support**           | Email/ticket     | Community/GitHub         |
| **SLA**               | 99.9% (informal) | No formal SLA            |
| **Learning curve**    | Baja             | Media                    |
| **Ops work**          | Cero             | Bajo-medio               |

### Cost Breakdown Anual

| Platform          | Costo Mensual | Costo Anual     |
| ----------------- | ------------- | --------------- |
| Railway           | ~$189.50      | ~$2,274         |
| Hetzner + Coolify | ~$21          | ~$252           |
| **Ahorro**        |               | **~$2,022/año** |

---

## ⚠️ Consideraciones y Trade-offs

### Ventajas Hetzner + Coolify

1. **Costo predictible**: Pago fijo mensual, sin sorpresas
2. **Sin límites de crédito**: Servicio nunca se detiene
3. **Control total**: Acceso root al servidor
4. **Open-source**: Coolify es Apache 2.0, sin vendor lock-in
5. **280+ one-click services**: PostgreSQL, Redis, MongoDB, etc.
6. **Bandwidth incluida**: 20 TB/mo en CPX22
7. **Multi-servidor**: Un solo VPS para TODOS los servicios

### Desventajas Hetzner + Coolify

1. **Ops work**: Necesitas mantener el servidor (actualizaciones, seguridad)
2. **No auto-scaling**: Scaling manual (cambiar plan)
3. **No SLA formal**: Hetzner no publica SLA
4. **Setup inicial**: 1-2 horas vs 5 min en Railway
5. **Backup manual**: Necesitas configurar backups automáticos
6. **Support limitado**: Solo community/GitHub, no phone support

### Cuándo elegir Railway

- Si presupuesto NO es problema
- Si necesitas auto-scaling automático
- Si quieres cero ops work
- Si necesitas SLA formal
- Si el equipo es pequeño sin DevOps

### Cuándo elegir Hetzner + Coolify

- Si presupuesto es prioridad
- Si toleras ops work básico
- Si quieres control total
- Si planeas escalar muchos servicios
- Si el equipo tiene DevOps o está dispuesto a aprender

---

## 🛠️ Troubleshooting

### Problema: Coolify no conecta al servidor

**Solución**:

```bash
# Verificar Docker corriendo

ssh root@<SERVER_IP>
docker ps

# Verificar puerto SSH abierto

ufw allow 22
ufw allow 80
ufw allow 443
ufw allow 8000

```text
### Problema: Rust build falla en Coolify

**Solución**:

```bash
# Aumentar límite de memoria en Coolify
# Settings → Application → Build → Memory: 2GB

```text
### Problema: PostgreSQL connection refused

**Solución**:

```bash
# Verificar que ambas apps están en la misma red Docker
# En Coolify: Application → Network → Destination: default

```text
### Problema: SSL certificate no se genera

**Solución**:

```bash
# Verificar DNS apunta al IP correcto

dig api.byebut.com

# Esperar 5-10 min para propagación DNS
# Coolify generará cert automáticamente

```text
---

## 📚 Recursos

- [Coolify Docs]([https://coolify.io/docs](https://coolify.io/docs))
- [Hetzner Cloud Docs]([https://docs.hetzner.com](https://docs.hetzner.com))
- [Coolify GitHub]([https://github.com/coollabsio/coolify](https://github.com/coollabsio/coolify))
- [Coolify Discord]([https://discord.gg/coollabsio](https://discord.gg/coollabsio))

---

## ✅ Checklist de Migración

### Pre-migración

- [ ] Cuenta Hetzner creada y verificada
- [ ] VPS CPX22 provisionado
- [ ] Docker instalado en VPS
- [ ] Coolify instalado y accesible
- [ ] DNS configurado (Cloudflare)
- [ ] GitHub App conectado a Coolify

### Deploy servicios

- [ ] PostgreSQL deployado y healthy
- [ ] Redis deployado y healthy
- [ ] Express Backend deployado y healthy
- [ ] Rust Sidecar deployado y healthy
- [ ] Next.js Frontend deployado y healthy
- [ ] SSL certificates generados

### Verificación

- [ ] Health checks pasan (/health endpoints)
- [ ] Frontend conecta a backend
- [ ] Backend conecta a PostgreSQL
- [ ] Backend conecta a Redis
- [ ] Rust Sidecar accesible
- [ ] Logs sin errores críticos

### Cutover

- [ ] DNS apunta a Hetzner IP
- [ ] Railway services desactivados
- [ ] GitHub Secrets actualizados
- [ ] Documentación actualizada
- [ ] Backup automático configurado

---

## 🎯 Próximos Pasos

1. **Inmediato**: Crear cuenta Hetzner y provisionar VPS
2. **Día 1**: Instalar Coolify y configurar GitHub App
3. **Día 2**: Deploy PostgreSQL + Redis + Express Backend
4. **Día 3**: Deploy Rust Sidecar + Next.js Frontend
5. **Día 4**: Verificación completa + DNS cutover
6. **Día 7**: Decommission Railway (si todo OK)

---

**Preguntas o dudas?** Revisa `.harness/steering/railway-integration.md` para comparación con Railway, o abre issue en GitHub.
````
