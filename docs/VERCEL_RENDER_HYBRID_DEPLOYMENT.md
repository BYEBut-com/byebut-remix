# Vercel + Render Hybrid Deployment Guide

**ByeBut Ecosystem - Free Tier Deployment**

**Costo**: $0/mes
**Fecha**: 2026-10-09
**Status**: Ready to deploy

---

## 📋 Arquitectura

````┌─────────────────────────────────────────────────────────┐
│                    ByeBut Ecosystem                      │
│                                                          │
│  ┌──────────────────────────────────────────────────┐  │
│  │  Vercel (Frontend)                               │  │
│  │  - Next.js 16                                     │  │
│  │  - www.byebut.com                                │  │
│  │  - Global CDN, Edge functions                    │  │
│  │  - FREE (sin límites)                            │  │
│  └──────────────────────────────────────────────────┘  │
│                          │                              │
│                          ▼                              │
│  ┌──────────────────────────────────────────────────┐  │
│  │  Render (Backend Services)                       │  │
│  │  ├─ Express Backend (free, cold boot)            │  │
│  │  ├─ Rust Sidecar (free, cold boot)               │  │
│  │  ├─ PostgreSQL (free, 90 days)                   │  │
│  │  └─ Redis (free, 90 days)                        │  │
│  └──────────────────────────────────────────────────┘  │
│                                                          │
│  ┌──────────────────────────────────────────────────┐  │
│  │  Supabase (Auth + Storage)                       │  │
│  │  - Authentication                               │  │
│  │  - File Storage                                  │  │
│  │  - Already configured                           │  │
│  └──────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────┘

```text
---

## 🚀 Plan de Deployment

### FASE 1: Preparación (30 min)

#### 1.1 Crear cuenta Render

1. Ve a [https://render.com](https://render.com)
2. Sign up con GitHub
3. Autoriza repositorio ByeBut-Remix

#### 1.2 Crear cuenta Vercel

1. Ve a [https://vercel.com](https://vercel.com)
2. Sign up con GitHub
3. Autoriza repositorio ByeBut-Remix

#### 1.3 Configurar Upstash Redis (gratis 10k commands/día)

1. Ve a [https://upstash.com](https://upstash.com)
2. Sign up (free tier)
3. Crear database:
   - Name: byebut-redis
   - Region: us-east-1
1. Copiar REST URL y REST Token

---

### FASE 2: Deploy Backend en Render (1 hora)

#### 2.1 Deploy PostgreSQL

1. Render Dashboard → New → PostgreSQL
2. Name: byebut-postgres
3. Database: byebut
4. User: byebut_user
5. Plan: Free (90 days)
6. Region: Oregon (us-west)
7. Create
8. **Copiar Internal Connection String**

#### 2.2 Deploy Redis

1. Render Dashboard → New → Redis
2. Name: byebut-redis
3. Plan: Free (90 days)
4. Region: Oregon (us-west)
5. Create
6. **Copiar Internal Connection String**

#### 2.3 Deploy Express Backend

1. Render Dashboard → New → Web Service
2. Connect GitHub → ByeBut-Remix
3. Root Directory: /server
4. Build Command: `npm install && npm run build`
5. Start Command: `npm start`
6. Environment Variables:
   ```   NODE_ENV=production
   PORT=3002
   DATABASE_URL=<PostgreSQL Internal URL>
   REDIS_URL=<Redis Internal URL o Upstash REST URL>
   SUPABASE_URL=[https://bcnlkieshcjseyyqnrwx.supabase.co](https://bcnlkieshcjseyyqnrwx.supabase.co)
   SUPABASE_SERVICE_ROLE_KEY=<from .env>
   DEVICE_JWT_SECRET=<generate random 32+ chars>
````

1. Plan: Free
2. Create Web Service
3. **Copiar Service URL** (ej: [https://byebut-backend.onrender.com](https://byebut-backend.onrender.com))

#### 2.4 Deploy Rust Sidecar

1. Render Dashboard → New → Web Service
2. Connect GitHub → ByeBut-Remix
3. Root Directory: /rust-sidecar
4. Docker Context: /rust-sidecar
5. Environment Variables:

   ```RUST_SIDECAR_PORT=8080
   DATABASE_URL=<PostgreSQL Internal URL>
   ```

6. Plan: Free
7. Create Web Service
8. **Copiar Service URL** (ej: [https://byebut-rust-sidecar.onrender.com](https://byebut-rust-sidecar.onrender.com))

---

### FASE 3: Deploy Frontend en Vercel (30 min)

#### 3.1 Deploy Next.js

1. Vercel Dashboard → Add New Project
2. Import: ByeBut-Remix
3. Root Directory: /landing-next
4. Framework Preset: Next.js
5. Environment Variables:

   ```NODE_ENV=production
   NEXT_PUBLIC_API_URL=[https://byebut-backend.onrender.com](https://byebut-backend.onrender.com)
   NEXT_PUBLIC_RUST_SIDECAR_URL=[https://byebut-rust-sidecar.onrender.com](https://byebut-rust-sidecar.onrender.com)
   NEXT_PUBLIC_SUPABASE_URL=[https://bcnlkieshcjseyyqnrwx.supabase.co](https://bcnlkieshcjseyyqnrwx.supabase.co)
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<from .env>
   NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=4a5a54881d3c5d7a5b6f54ae4a1c834c
   ```

6. Deploy
7. **Copiar Deployment URL** (ej: [https://byebut-landing.vercel.app](https://byebut-landing.vercel.app))

---

### FASE 4: Verificación (30 min)

#### 4.1 Health Checks

````bash
# Test backend

curl [https://byebut-backend.onrender.com/health](https://byebut-backend.onrender.com/health)

# Test rust sidecar

curl [https://byebut-rust-sidecar.onrender.com/api/health](https://byebut-rust-sidecar.onrender.com/api/health)

# Test frontend

curl [https://byebut-landing.vercel.app](https://byebut-landing.vercel.app)

```text
#### 4.2 Conectividad

- Frontend → Backend: Test desde browser console
- Backend → PostgreSQL: Check logs
- Backend → Redis: Check logs
- Backend → Rust Sidecar: Test endpoint bridge

---

## ⚠️ Limitaciones del Free Tier

### Render Free Tier

- **Cold boot**: Services se duermen después de 15 min inactividad
- **Primer request**: Toma 30-60 segundos en cold boot
- **PostgreSQL**: Gratis solo 90 días, después requiere upgrade
- **Redis**: Gratis solo 90 días, después requiere upgrade
- **RAM**: 512MB (puede ser insuficiente para Rust build)

### Vercel Free Tier

- **Sin límites**: Frontend nunca se duerme
- **Edge functions**: 100k invocations/mes (suficiente)
- **Bandwidth**: 100GB/mes (suficiente)

### Upstash Free Tier

- **Commands**: 10k commands/día
- **Storage**: 256MB
- **Connections**: 256

---

## 🔄 Workarounds para Cold Boot

### 1. Keep-alive script (cron job)

```bash
# Agregar cron job en Vercel o GitHub Actions
# Cada 10 min: curl [https://byebut-backend.onrender.com/health](https://byebut-backend.onrender.com/health)
# Cada 10 min: curl [https://byebut-rust-sidecar.onrender.com/api/health](https://byebut-rust-sidecar.onrender.com/api/health)

```text
### 2. Database alternatives

- **Railway PostgreSQL**: $5/mo (no cold boot)
- **Neon PostgreSQL**: Free tier hasta 0.5GB
- **Supabase PostgreSQL**: Ya lo tienes, usarlo como primary

### 3. Redis alternatives

- **Upstash**: 10k commands/día gratis
- **Redis Cloud**: 30MB gratis
- **Railway Redis**: $5/mo (no cold boot)

---

## 📊 Cost Breakdown

| Servicio        | Costo Mensual | Tiempo Gratis |
| --------------- | ------------- | ------------- |
| Vercel Frontend | $0            | Por siempre   |
| Render Backend  | $0            | Por siempre   |
| Render Rust     | $0            | Por siempre   |
| Render Postgres | $0            | 90 días       |
| Render Redis    | $0            | 90 días       |
| Upstash Redis   | $0            | Por siempre   |
| Supabase        | $0            | Free tier     |
| **TOTAL**       | **$0**        | -             |

**Después de 90 días:**

- Migrar PostgreSQL a Supabase (gratis)
- Migrar Redis a Upstash (gratis 10k commands/día)

---

## 🎯 Próximos Pasos

1. **Inmediato**: Crear cuentas Render + Vercel
2. **Día 1**: Deploy backend services en Render
3. **Día 1**: Deploy frontend en Vercel
4. **Día 2**: Verificación y testing
5. **Día 3**: Configurar keep-alive scripts
6. **Día 7**: Migrar a Supabase PostgreSQL (si necesario)

---

## 🆘 Troubleshooting

### Backend no responde (cold boot)

- Esperar 30-60 segundos
- Verificar logs en Render Dashboard
- Configurar keep-alive script

### Rust build falla (memoria insuficiente)

- Upgrade a Starter plan ($7/mo)
- O usar pre-built binary
- O migrar a Railway ($5/mo)

### PostgreSQL connection refused

- Verificar DATABASE_URL correcto
- Verificar que DB está en estado "Available"
- Check Render logs

---

## 📚 Recursos

- [Render Docs]([https://render.com/docs](https://render.com/docs))
- [Vercel Docs]([https://vercel.com/docs](https://vercel.com/docs))
- [Upstash Docs]([https://upstash.com/docs](https://upstash.com/docs))
- [Supabase Docs]([https://supabase.com/docs](https://supabase.com/docs))

---

**Estado**: _____ (En progreso / Completado)
**Fecha inicio**: _____
**Fecha fin**: _____
**Notas**: _____________________________
````
