> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 🔧 GitHub CLI Setup - Windows Manual Guide

**Instalación Completada:** GitHub CLI v2.97.0 instalado en `C:\Program Files\GitHub CLI\gh.exe`

---

## 📋 **PASOS PARA AUTENTICACIÓN MANUAL**

### **PASO 1: Abrir GitHub CLI**

Abre una nueva terminal (PowerShell o CMD) y ejecuta:

````powershell
"C:\Program Files\GitHub CLI\gh.exe" auth login

```text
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

```text
Debería mostrar:

```Logged in as byebu-latam (or your username)
GitHub.com: [https://github.com/byebut-latam](https://github.com/byebut-latam)
Git operations: enabled

```text
---

## 🚀 **DESPUÉS DE AUTENTICACIÓN**

### **1. Configurar GitHub Secrets**

Una vez autenticado, ejecuta:

```powershell
cd "C:\Users\byebu\Desktop\ByeBut Remix"
npm run setup:secrets

```text
### **2. Trigger Deployment Automatizado**

```powershell
npm run deploy:auto

```text
---

## 🔧 **ALTERNATIVA: CONFIGURACIÓN MANUAL DE SECRETS**

Si prefieres configurar los secrets manualmente en GitHub:

### **PASO 1: Ir a GitHub**

1. Ve a [https://github.com/ByeBut/byebut-remix](https://github.com/ByeBut/byebut-remix)
2. Click "Settings" → "Secrets and variables" → "Actions"
3. Click "New repository secret"

### **PASO 2: Agregar Secrets**

**Railway:**

- Name: `RAILWAY_TOKEN`
- Value: `7207b598-5988-4e17-9df1-13439da320fd`

**Supabase:**

- Name: `SUPABASE_URL`
- Value: `<SET_IN_RAILWAY_SECRETS>`

- Name: `SUPABASE_ANON_KEY`
- Value: `<SET_IN_RAILWAY_SECRETS>`

- Name: `SUPABASE_SERVICE_ROLE_KEY`
- Value: `<SET_IN_RAILWAY_SECRETS_CRITICAL>`

- Name: `SUPABASE_DB_PASSWORD`
- Value: `<SET_IN_RAILWAY_SECRETS>`

- Name: `DATABASE_URL`
- Value: `postgresql://postgres.bcnlkieshcjseyyqnrwx:<DB_PASSWORD>@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=require`

**Vercel (obtener de Vercel dashboard):**

- Name: `VERCEL_TOKEN`
- Value: (obtener de [https://vercel.com/account/tokens](https://vercel.com/account/tokens))

- Name: `VERCEL_ORG_ID`
- Value: (obtener de [https://vercel.com/account/settings](https://vercel.com/account/settings))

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
````
