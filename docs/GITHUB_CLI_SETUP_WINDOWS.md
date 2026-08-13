# 🔧 GitHub CLI Setup - Windows Manual Guide

**Instalación Completada:** GitHub CLI v2.97.0 instalado en `C:\Program Files\GitHub CLI\gh.exe`

---

## 📋 **PASOS PARA AUTENTICACIÓN MANUAL**

### **PASO 1: Abrir GitHub CLI**
Abre una nueva terminal (PowerShell o CMD) y ejecuta:

```powershell
"C:\Program Files\GitHub CLI\gh.exe" auth login
```

### **PASO 2: Seguir el Interactive Wizard**

**Pregunta 1:** What account do you want to log into?
- **Respuesta:** `GitHub.com`

**Pregunta 2:** What is your preferred protocol for Git operations?
- **Respuesta:** `HTTPS` (recomendado)

**Pregunta 3:** Authenticate Git with your GitHub credentials?
- **Respuesta:** `Yes`

**PASO 4:** Authentication
- Se abrirá un navegador
- Click "Authorize GitHub CLI"
- Regresa a la terminal

**PASO 5:** Verificación
```powershell
"C:\Program Files\GitHub CLI\gh.exe" auth status
```

Debería mostrar:
```
Logged in as byebu-latam (or your username)
GitHub.com: https://github.com/byebut-latam
Git operations: enabled
```

---

## 🚀 **DESPUÉS DE AUTENTICACIÓN**

### **1. Configurar GitHub Secrets**
Una vez autenticado, ejecuta:

```powershell
cd "C:\Users\byebu\Desktop\ByeBut Remix"
npm run setup:secrets
```

### **2. Trigger Deployment Automatizado**
```powershell
npm run deploy:auto
```

---

## 🔧 **ALTERNATIVA: CONFIGURACIÓN MANUAL DE SECRETS**

Si prefieres configurar los secrets manualmente en GitHub:

### **PASO 1: Ir a GitHub**
1. Ve a https://github.com/ByeBut/byebut-remix
2. Click "Settings" → "Secrets and variables" → "Actions"
3. Click "New repository secret"

### **PASO 2: Agregar Secrets**

**Railway:**
- Name: `RAILWAY_TOKEN`
- Value: `7207b598-5988-4e17-9df1-13439da320fd`

**Supabase:**
- Name: `SUPABASE_URL`
- Value: `https://mkshoaosrtjhsxvwskxe.supabase.co`

- Name: `SUPABASE_ANON_KEY`
- Value: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rc2hvYW9zcnRqaHN4dndza3hlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODQ2ODkwODUsImV4cCI6MjEwMDI2NTA4NX0.i4qrHpZOLailDlOT94dgSSXct2HRQ5JNlqy8Ar-7UKQ`

- Name: `SUPABASE_SERVICE_ROLE_KEY`
- Value: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rc2hvYW9zcnRqaHN4dndza3hlIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NDY4OTA4NSwiZXhwIjoyMTAwMjY1MDg1fQ.SDHo14GRiDBiSqsg_6VuIkccE9nZY2TT4ig3Xc_QF0A`

- Name: `SUPABASE_DB_PASSWORD`
- Value: `5HmpA2HNxtVQb`

- Name: `DATABASE_URL`
- Value: `postgresql://postgres.mkshoaosrtjhsxvwskxe:5HmpA2HNxtVQb@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require`

**Vercel (obtener de Vercel dashboard):**
- Name: `VERCEL_TOKEN`
- Value: (obtener de https://vercel.com/account/tokens)

- Name: `VERCEL_ORG_ID`
- Value: (obtener de https://vercel.com/account/settings)

- Name: `VERCEL_PROJECT_ID`
- Value: (obtener de Vercel project settings)

---

## 🎯 **RESUMEN**

**Estado Actual:**
- ✅ GitHub CLI instalado
- ⏳ Autenticación pendiente (manual requerida)
- ⏳ GitHub secrets pendientes

**Próximos Pasos:**
1. Autenticar GitHub CLI manualmente
2. Configurar GitHub secrets (manual o automático)
3. Trigger deployment automatizado

**Instrucciones Detalladas:** Ver arriba para pasos manuales de autenticación y configuración de secrets.