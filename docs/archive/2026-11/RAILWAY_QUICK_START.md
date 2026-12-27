# 🚀 Railway Quick Start — ByeBut (5 minutos)

**Tu API Token ya está listo**: `ba0f0a8b-dc5d-4d84-9202-fa44cd9dcb54`

---

## 1️⃣ Setup Local (2 min)

### Windows (PowerShell)
```powershell
npm install -g @railway/cli
.\scripts\setup-railway.ps1
```

### macOS/Linux (Bash)
```bash
npm install -g @railway/cli
bash scripts/setup-railway.sh
```

El script:
- ✅ Verifica Railway CLI
- ✅ Te pide que confirmes el token (cópialo: `ba0f0a8b-dc5d-4d84-9202-fa44cd9dcb54`)
- ✅ Obtiene Project ID y Service IDs
- ✅ Crea `.env.production`

---

## 2️⃣ Crear Proyecto en Railway UI (2 min)

1. Ve a **https://railway.app/dashboard**
2. Click **New Project**
3. Selecciona **Deploy from GitHub**
4. Conecta el repo `ByeBut-Remix`

Railway detectará automáticamente:
- `server/` → Express backend
- `rust-sidecar/` → Rust service
- `landing-next/` → Next.js (no necesario en Railway, va a Vercel)

---

## 3️⃣ Agregar Servicios (1 min)

En Railway UI:

### PostgreSQL
- Click **+ New Service**
- Busca "Postgres" → **Deploy**
- Automático ✅

### Redis
- Click **+ New Service**
- Busca "Redis" → **Deploy**
- Automático ✅

---

## 4️⃣ GitHub Secrets (mira tu email)

Ir a tu repo GitHub → **Settings** → **Secrets and variables** → **Actions**

Agregar un secret:
- **Name**: `RAILWAY_TOKEN`
- **Value**: `ba0f0a8b-dc5d-4d84-9202-fa44cd9dcb54`

Opcional (para frontend):
- **VERCEL_TOKEN**: (obtén de https://vercel.com/account/tokens)
- **VERCEL_ORG_ID**: (de Vercel dashboard)
- **VERCEL_PROJECT_ID**: (de Vercel dashboard)

---

## 5️⃣ Deploy

### Opción A: Manual (desde tu máquina)
```bash
railway login
railway up --service backend
```

### Opción B: Automático (con GitHub push)
```bash
git add .
git commit -m "chore: integrate railway"
git push main
```

GitHub Actions ejecuta automáticamente:
1. ✅ Type check + Lint
2. ✅ Deploy Backend a Railway
3. ✅ Deploy Frontend a Vercel
4. ✅ Health checks

---

## 📊 URLs después del Deploy

| Servicio    | URL                                              |
|-------------|--------------------------------------------------|
| Backend     | `https://byebut-backend.railway.app`             |
| Rust        | `https://byebut-rust-sidecar.railway.app`        |
| Frontend    | `https://byebut-frontend.vercel.app`             |

---

## 🔍 Ver Logs

```bash
railway logs --service backend --follow
```

---

## 📚 Documentación Completa

- **Setup detallado**: `RAILWAY_SETUP.md`
- **Arquitectura**: `.harness/steering/railway-integration.md`
- **Variables de entorno**: `.env.example` + `.env.production`

---

## ⚡ Comandos Útiles

```bash
# Login
railway login

# Listar servicios
railway services list

# Deploy
railway up --service backend

# Ver logs
railway logs --service backend --tail

# Ver status
railway status

# Ver variables
railway variables get
```

---

## ✅ Checklist Rápido

- [ ] Token guardado en `.env` (ya está: `ba0f0a8b-...`)
- [ ] Setup script ejecutado
- [ ] Proyecto creado en Railway
- [ ] PostgreSQL + Redis agregados
- [ ] GitHub Secrets configurados
- [ ] Variables de `.env.production` llenadas
- [ ] Deploy completado
- [ ] Health check en `/health` ✅
- [ ] Logs sin errores ✅

---

**¿Listo?** Ejecuta el script y sigue los pasos. ¡Tú controlas todo! 🎉
