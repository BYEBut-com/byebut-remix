# 🚀 Comandos de Deployment - Mercado Pago

**Fecha:** 19 Agosto 2026  
**Estado:** ✅ LISTO PARA DEPLOYMENT

---

## 📋 Variables de Entorno Configuradas

### Webhook Secret (MISMO para todos los entornos)
```
MERCADOPAGO_WEBHOOK_SECRET=cc8f63db961a8459333469db519064bdd8af1821ab7bdfd00671f705c0af08ce
```

### URLs de Webhook (DIFERENTES por entorno)

**Railway (Backend Principal):**
```
MERCADOPAGO_WEBHOOK_URL=https://www.byebut.com/api/mercado-pago/webhook
```

**Vercel (Landing/Frontend):**
```
MERCADOPAGO_WEBHOOK_URL=https://byebut.vercel.app/api/mercado-pago/webhook
```

---

## 🚂 Railway - Comandos de Configuración

### Opción A: Railway CLI (Recomendado)

```bash
# 1. Login a Railway (si no estás logueado)
railway login

# 2. Link al proyecto (si no está linkeado)
railway link

# 3. Configurar variables
railway variables set MERCADOPAGO_WEBHOOK_SECRET="cc8f63db961a8459333469db519064bdd8af1821ab7bdfd00671f705c0af08ce"

railway variables set MERCADOPAGO_WEBHOOK_URL="https://www.byebut.com/api/mercado-pago/webhook"

# 4. Verificar que se aplicaron
railway variables list | grep MERCADO

# 5. Redesplegar
railway up
```

### Opción B: Railway Dashboard

1. Ir a: https://railway.app
2. Seleccionar proyecto "ByeBut"
3. Ir a pestaña "Variables"
4. Agregar/Editar:
   - `MERCADOPAGO_WEBHOOK_SECRET`: `cc8f63db961a8459333469db519064bdd8af1821ab7bdfd00671f705c0af08ce`
   - `MERCADOPAGO_WEBHOOK_URL`: `https://www.byebut.com/api/mercado-pago/webhook`
5. Guardar y redesplegar automáticamente

---

## ▲ Vercel - Comandos de Configuración

### Opción A: Vercel CLI (Recomendado)

```bash
# 1. Login a Vercel (si no estás logueado)
vercel login

# 2. Link al proyecto (si no está linkeado)
vercel link

# 3. Configurar variables para PRODUCCIÓN
vercel env add MERCADOPAGO_WEBHOOK_SECRET production
# Cuando pregunte, pegar: cc8f63db961a8459333469db519064bdd8af1821ab7bdfd00671f705c0af08ce

vercel env add MERCADOPAGO_WEBHOOK_URL production
# Cuando pregunte, pegar: https://byebut.vercel.app/api/mercado-pago/webhook

# 4. Configurar variables para PREVIEW (opcional)
vercel env add MERCADOPAGO_WEBHOOK_SECRET preview
# Pegar el mismo secret

vercel env add MERCADOPAGO_WEBHOOK_URL preview
# Pegar: https://byebut-preview.vercel.app/api/mercado-pago/webhook (o tu URL de preview)

# 5. Redesplegar
vercel --prod
```

### Opción B: Vercel Dashboard

1. Ir a: https://vercel.com/dashboard
2. Seleccionar proyecto "byebut"
3. Ir a Settings → Environment Variables
4. Agregar/Editar:

**Para Production:**
- Key: `MERCADOPAGO_WEBHOOK_SECRET`
- Value: `cc8f63db961a8459333469db519064bdd8af1821ab7bdfd00671f705c0af08ce`
- Environment: ✅ Production

- Key: `MERCADOPAGO_WEBHOOK_URL`
- Value: `https://byebut.vercel.app/api/mercado-pago/webhook`
- Environment: ✅ Production

5. Guardar
6. Redesplegar desde Git (push) o manualmente desde dashboard

---

## 🔔 Configuración de Webhooks en Mercado Pago

Debes configurar **2 webhooks** en el dashboard de Mercado Pago:

### Webhook 1: Backend Principal (Railway)

1. URL: `https://www.byebut.com/api/mercado-pago/webhook`
2. Eventos: ✅ Todos (payment, subscription, refund, chargebacks)
3. Secret: (el que copiaste - mismo para ambos)
4. Estado: ✅ Activo

### Webhook 2: Vercel (Si el frontend maneja webhooks directamente)

1. URL: `https://byebut.vercel.app/api/mercado-pago/webhook`
2. Eventos: ✅ Todos (payment, subscription, refund, chargebacks)
3. Secret: (el mismo)
4. Estado: ✅ Activo

**⚠️ NOTA:** Si solo el backend de Railway maneja los webhooks, configura solo el Webhook 1.

---

## 🧪 Verificación Post-Deployment

### 1. Verificar Variables en Railway

```bash
railway variables list | grep MERCADO
```

**Salida esperada:**
```
MERCADOPAGO_ACCESS_TOKEN=APP_USR-717239160955...
MERCADOPAGO_PUBLIC_KEY=APP_USR-4ed9b8c9-9cb...
MERCADOPAGO_WEBHOOK_SECRET=cc8f63db961a8459333469db519064bdd8af1821ab7bdfd00671f705c0af08ce
MERCADOPAGO_WEBHOOK_URL=https://www.byebut.com/api/mercado-pago/webhook
FORCE_SIMULATION_MODE=false
```

### 2. Verificar Variables en Vercel

```bash
vercel env ls
```

O revisar en dashboard: Settings → Environment Variables

### 3. Test de Webhook desde Mercado Pago

**Railway:**
1. Dashboard MP → Webhooks → Seleccionar webhook de Railway
2. Click en "Send test" o "Probar webhook"
3. Verificar respuesta `200 OK`

**Vercel:**
1. Dashboard MP → Webhooks → Seleccionar webhook de Vercel
2. Click en "Send test" o "Probar webhook"
3. Verificar respuesta `200 OK`

### 4. Revisar Logs

**Railway:**
```bash
railway logs --filter "webhook" --tail 50
railway logs --filter "MercadoPago" --tail 50
```

**Vercel:**
```bash
vercel logs --filter "webhook"
```

O desde dashboard: Deployments → Select deployment → Logs

---

## 🔄 Deploy Workflow Completo

### Paso 1: Commit y Push

```bash
# Asegúrate de que todos los cambios estén commiteados
git status

# Si hay cambios pendientes
git add .
git commit -m "feat: Mercado Pago production ready - refunds + webhooks configured"

# Push a main (deploys automáticamente a Railway y Vercel)
git push origin main
```

### Paso 2: Monitorear Deployments

**Railway:**
```bash
railway status
railway logs --tail
```

**Vercel:**
```bash
vercel ls
vercel inspect <deployment-url>
```

### Paso 3: Verificar Funcionalidad

1. ✅ Backend responde en `https://www.byebut.com/health`
2. ✅ Frontend carga en `https://byebut.vercel.app`
3. ✅ Webhooks reciben test correctamente
4. ✅ No hay errores en logs

---

## 🚨 Troubleshooting

### Error: "Webhook Secret inválido"

**Causa:** Secret no configurado o mal copiado

**Solución:**
```bash
# Railway
railway variables set MERCADOPAGO_WEBHOOK_SECRET="cc8f63db961a8459333469db519064bdd8af1821ab7bdfd00671f705c0af08ce"

# Vercel
vercel env rm MERCADOPAGO_WEBHOOK_SECRET production
vercel env add MERCADOPAGO_WEBHOOK_SECRET production
# Pegar el secret cuando pregunte
```

### Error: "Webhook 401 Unauthorized"

**Causa:** Secret no coincide entre MP dashboard y variables de entorno

**Solución:**
1. Verificar secret en dashboard de Mercado Pago
2. Comparar con variable de entorno
3. Si son diferentes, regenerar secret en MP y actualizar variables

### Error: "Webhook 404 Not Found"

**Causa:** URL incorrecta o ruta no existe

**Solución:**
1. Verificar URL en dashboard de MP
2. Verificar que la ruta `/api/mercado-pago/webhook` existe en tu código
3. Verificar logs de deployment

### Webhook no llega al backend

**Causa:** Firewall, DNS, o URL incorrecta

**Solución:**
```bash
# Test manual con curl
curl -X POST https://www.byebut.com/api/mercado-pago/webhook \
  -H "Content-Type: application/json" \
  -d '{"test": true}'

# Debe devolver error 401 (esperado sin signature válida)
# Si devuelve 404, la ruta no existe
# Si timeout, problema de DNS o firewall
```

---

## 📊 Checklist de Deployment

### Pre-Deployment

- [x] ✅ Webhook secret configurado localmente (.env.railway.production)
- [x] ✅ Tests de integración pasando (5/5)
- [x] ✅ Credenciales de producción validadas
- [x] ✅ Reembolsos implementados y testeados
- [x] ✅ Documentación completa

### Deployment Railway

- [ ] ⏳ Variables actualizadas en Railway
- [ ] ⏳ Deploy ejecutado
- [ ] ⏳ Health check pasando
- [ ] ⏳ Logs sin errores

### Deployment Vercel

- [ ] ⏳ Variables actualizadas en Vercel
- [ ] ⏳ Deploy ejecutado
- [ ] ⏳ Frontend cargando
- [ ] ⏳ Logs sin errores

### Post-Deployment

- [ ] ⏳ Webhook configurado en dashboard MP (Railway)
- [ ] ⏳ Webhook configurado en dashboard MP (Vercel, si aplica)
- [ ] ⏳ Test webhook desde MP dashboard
- [ ] ⏳ Monitoreo activo primeras 24h

---

## 🎯 Comandos Rápidos (Copy-Paste)

### Railway - Setup Completo

```bash
railway login
railway link
railway variables set MERCADOPAGO_WEBHOOK_SECRET="cc8f63db961a8459333469db519064bdd8af1821ab7bdfd00671f705c0af08ce"
railway variables set MERCADOPAGO_WEBHOOK_URL="https://www.byebut.com/api/mercado-pago/webhook"
railway variables list | grep MERCADO
railway up
railway logs --tail
```

### Vercel - Setup Completo

```bash
vercel login
vercel link
vercel env add MERCADOPAGO_WEBHOOK_SECRET production
# Pegar: cc8f63db961a8459333469db519064bdd8af1821ab7bdfd00671f705c0af08ce

vercel env add MERCADOPAGO_WEBHOOK_URL production
# Pegar: https://byebut.vercel.app/api/mercado-pago/webhook

vercel --prod
vercel logs
```

### Git Deploy

```bash
git add .
git commit -m "feat: Mercado Pago production ready"
git push origin main
```

---

## 📞 Referencias Rápidas

- **Dashboard Railway:** https://railway.app
- **Dashboard Vercel:** https://vercel.com/dashboard
- **Dashboard Mercado Pago:** https://www.mercadopago.com.ar/developers/panel
- **Documentación Webhooks:** `docs/MERCADOPAGO_WEBHOOK_SETUP.md`
- **Tests Integración:** `scripts/production-setup/test-mercadopago-integration.ts`

---

**Última actualización:** 19 Agosto 2026  
**Estado:** ✅ LISTO PARA DEPLOYMENT  
**Webhook Secret:** ✅ Configurado
