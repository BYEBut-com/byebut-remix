# ByeBut — Deployment Runbook & Rollback Procedures

Consulte la guía completa de despliegue en:
👉 [Guía de Despliegue en Producción](file:///c:/Users/byebu/Desktop/ByeBut%20Remix/docs/DEPLOYMENT.md)

---

## 1. Verificación Pre-Flight

1. Ejecutar type-check de backend:

   ```bash
   cd server && npm run type-check
   ```

1. Ejecutar suite de validación de JWT y autenticación de dispositivos:

   ```bash
   cd server && npm test -- tests/device-jwt-validation.test.ts tests/device-auth-middleware.test.ts
   ```

1. Verificar variables de entorno requeridas en Railway/Vercel:
   - `DATABASE_URL` (con `sslmode=require`)
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `DEVICE_JWT_SECRET`
   - `JWT_SECRET`

---

## 2. Procedimiento de Despliegue (< 15 minutos)

- **Backend (Railway)**: Push a branch `main` o deploy manual via Railway CLI.
- **Frontend (Vercel)**: Push a branch `main` con build de Next.js.
- **Health Check post-deploy**:
  ```bash
  curl -s -f [https://api.byebut.com/health](https://api.byebut.com/health) || exit 1
  ```

---

## 3. Procedimiento de Rollback Inmediato (< 5 minutos)

En caso de fallo en health checks o degradación de latencia (>200ms p50):

1. **Railway**: Ir a _Deployments_ → Seleccionar el deployment anterior estable → Click en **Rollback**.
2. **Vercel**: Ir a _Deployments_ → Seleccionar el commit anterior → Click en **Instant Rollback**.
3. **Base de Datos**: Las migraciones son retrocompatibles. No revertir DDL a menos que exista corrupción comprobada de datos.
