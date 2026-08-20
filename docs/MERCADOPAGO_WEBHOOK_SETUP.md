# 🔔 Guía de Configuración de Webhooks de Mercado Pago

**Fecha:** Agosto 19, 2026  
**Proyecto:** ByeBut - Integración Mercado Pago Producción  
**Audiencia:** DevOps / Backend Team

---

## 📋 Tabla de Contenidos

1. [Resumen Ejecutivo](#resumen-ejecutivo)
2. [Prerequisitos](#prerequisitos)
3. [Paso a Paso](#paso-a-paso)
4. [Configuración del Webhook Secret](#configuración-del-webhook-secret)
5. [Validación de la Configuración](#validación-de-la-configuración)
6. [Troubleshooting](#troubleshooting)
7. [Seguridad](#seguridad)

---

## 🎯 Resumen Ejecutivo

Los webhooks de Mercado Pago permiten recibir notificaciones automáticas cuando ocurren eventos importantes como:
- ✅ Pagos aprobados
- ❌ Pagos rechazados
- 🔄 Suscripciones renovadas
- 💰 Reembolsos procesados

**Tiempo estimado de configuración:** 10-15 minutos  
**Impacto:** CRÍTICO - Sin webhooks, los pagos no se procesan automáticamente

---

## ✅ Prerequisitos

Antes de comenzar, asegúrate de tener:

- [ ] Acceso al [Dashboard de Mercado Pago](https://www.mercadopago.com.ar/developers/panel)
- [ ] Credenciales de **PRODUCCIÓN** (APP_USR-...) configuradas
- [ ] Backend desplegado en Railway o servidor accesible públicamente
- [ ] URL pública del webhook (ejemplo: `https://www.byebut.com/api/mercado-pago/webhook`)

---

## 📝 Paso a Paso

### 1️⃣ Acceder al Dashboard de Mercado Pago

1. Navega a: https://www.mercadopago.com.ar/developers/panel
2. Inicia sesión con tu cuenta de Mercado Pago
3. Selecciona tu aplicación o crea una nueva si no existe

**Captura recomendada:** Dashboard principal

---

### 2️⃣ Ir a la Sección de Webhooks

1. En el menú lateral, busca **"Webhooks"** o **"Notificaciones IPN"**
2. Haz clic en **"Configurar webhooks"** o **"Nueva webhook"**

**Rutas posibles:**
- `Integraciones → Webhooks`
- `Tu aplicación → Webhooks`
- `Configuración → Notificaciones`

---

### 3️⃣ Configurar la URL del Webhook

**URL del Webhook para ByeBut:**

```
Producción: https://www.byebut.com/api/mercado-pago/webhook
Staging:    https://staging.byebut.com/api/mercado-pago/webhook
```

**Campos a completar:**

| Campo | Valor |
|-------|-------|
| **URL** | `https://www.byebut.com/api/mercado-pago/webhook` |
| **Eventos** | Seleccionar TODOS (payment, subscription, refund, etc.) |
| **Modo** | Producción |
| **Método** | POST |

---

### 4️⃣ Seleccionar Eventos (Topics)

**Eventos recomendados para ByeBut:**

✅ **OBLIGATORIOS:**
- [x] `payment` - Notificaciones de pagos
- [x] `merchant_order` - Órdenes de comercio
- [x] `subscription_preapproval` - Suscripciones recurrentes
- [x] `subscription_preapproval_plan` - Planes de suscripción
- [x] `subscription_authorized_payment` - Pagos autorizados de suscripciones

✅ **RECOMENDADOS:**
- [x] `chargebacks` - Contracargos/disputas
- [x] `point_integration_wh` - Integraciones de Point (si aplica)

❌ **OPCIONAL:**
- [ ] `invoice` - Facturas (si usas facturación)
- [ ] `pos` - Point of Sale (si usas terminales físicas)

---

### 5️⃣ Obtener el Webhook Secret

**IMPORTANTE:** Mercado Pago genera automáticamente un `Webhook Secret` al crear el webhook.

**Cómo obtenerlo:**

1. Después de crear el webhook, Mercado Pago mostrará el **Secret**
2. **CÓPIALO INMEDIATAMENTE** - Solo se muestra una vez
3. Si lo pierdes, deberás regenerarlo

**Formato esperado:**
```
Ejemplo: a3f5c8e9d2b7f1a4c6e8d9b2a5c7e9f1b4d6a8c3e5f7b9d1c3a5e7f9b2d4c6a8
Longitud: 64 caracteres hexadecimales
```

**⚠️ NUNCA compartas este secret públicamente - es como una contraseña**

---

### 6️⃣ Configurar el Secret en el Backend

Una vez que tengas el `Webhook Secret`, actualízalo en tu archivo de entorno:

**Para Railway (Producción):**

```bash
# Desde la terminal con Railway CLI instalado
railway variables set MERCADOPAGO_WEBHOOK_SECRET="<TU_SECRET_AQUI>"

# O desde el dashboard de Railway:
# 1. Ir a Variables
# 2. Editar MERCADOPAGO_WEBHOOK_SECRET
# 3. Pegar el secret
# 4. Guardar y redesplegar
```

**Para .env local (Testing):**

```bash
# Editar .env
MERCADOPAGO_WEBHOOK_SECRET=a3f5c8e9d2b7f1a4c6e8d9b2a5c7e9f1b4d6a8c3e5f7b9d1c3a5e7f9b2d4c6a8
```

---

### 7️⃣ Validar la Configuración

**Opción A: Usar el Dashboard de Mercado Pago**

1. En la sección de Webhooks, busca **"Probar webhook"** o **"Send test"**
2. Mercado Pago enviará un webhook de prueba a tu URL
3. Verifica que el backend responda con `200 OK`

**Opción B: Usar el Script de Validación**

```bash
# Desde la raíz del proyecto
npm run validate:mercadopago

# O directamente
node --import tsx scripts/production-setup/verify-mercadopago-credentials.ts
```

**Salida esperada:**
```
✅ VALIDACIÓN EXITOSA
✅ Webhook Secret configurado correctamente
✅ API conectada exitosamente
```

---

## 🔐 Configuración del Webhook Secret

### Cómo Funciona la Validación

Mercado Pago firma cada webhook con el secret usando **HMAC-SHA256**:

```
Firma = HMAC-SHA256(secret, "id:{data.id};request-id:{x-request-id};ts:{ts};")
```

**Nuestro código valida:**
1. ✅ Firma HMAC (timing-safe comparison)
2. ✅ Timestamp (ventana de 5 minutos para prevenir replay attacks)
3. ✅ Estructura del payload

**Código de validación:** `server/services/mercadoPago/webhooks.ts`

---

### Regenerar Webhook Secret (Si es Necesario)

**Cuándo regenerar:**
- 🔴 Secret comprometido o filtrado
- 🟡 Rotación de seguridad programada (cada 90 días recomendado)
- 🟠 Cambio de entorno (dev → prod)

**Pasos:**

1. Dashboard de Mercado Pago → Webhooks
2. Seleccionar webhook existente
3. Clic en **"Regenerar secret"** o **"Rotate secret"**
4. Copiar nuevo secret
5. Actualizar en Railway/Backend
6. Verificar con test webhook

---

## ✅ Validación de la Configuración

### Checklist Final

Antes de considerar la configuración completa, verifica:

- [ ] URL del webhook configurada en dashboard de Mercado Pago
- [ ] Todos los eventos críticos seleccionados (payment, subscription, etc.)
- [ ] Webhook Secret copiado y guardado de forma segura
- [ ] Secret configurado en Railway (`MERCADOPAGO_WEBHOOK_SECRET`)
- [ ] Backend desplegado y accesible públicamente
- [ ] Test webhook enviado desde dashboard y recibido correctamente
- [ ] Logs del backend muestran webhooks procesados exitosamente
- [ ] Script de validación pasa sin errores

### Comandos de Validación

```bash
# 1. Verificar credenciales y conectividad
npm run validate:mercadopago

# 2. Verificar logs de webhooks en Railway
railway logs --filter "webhook"

# 3. Test manual con curl (requiere webhook real de MP)
curl -X POST https://www.byebut.com/api/mercado-pago/webhook \
  -H "Content-Type: application/json" \
  -H "x-signature: ts=1234567890,v1=..." \
  -H "x-request-id: test-request-id" \
  -d '{"data":{"id":"12345"},"type":"payment"}'
```

---

## 🐛 Troubleshooting

### Problema 1: Webhook devuelve 401 Unauthorized

**Causa:** Secret incorrecto o no configurado

**Solución:**
1. Verificar que `MERCADOPAGO_WEBHOOK_SECRET` esté configurado
2. Comparar secret en Railway con el del dashboard de MP
3. Regenerar secret si es necesario

```bash
# Verificar variable en Railway
railway variables get MERCADOPAGO_WEBHOOK_SECRET
```

---

### Problema 2: Webhook devuelve 400 Bad Request

**Causa:** Payload inválido o timestamp expirado

**Solución:**
1. Verificar que el timestamp del webhook sea reciente (< 5 minutos)
2. Revisar estructura del payload en logs
3. Verificar que `x-signature` y `x-request-id` headers estén presentes

**Logs útiles:**
```bash
railway logs --filter "SECURITY" --tail
```

---

### Problema 3: Webhook devuelve 500 Internal Server Error

**Causa:** Error en procesamiento del webhook

**Solución:**
1. Revisar logs de backend para stack trace
2. Verificar que base de datos esté accesible
3. Verificar que todas las dependencias estén instaladas

```bash
# Revisar logs completos
railway logs --tail 100

# Verificar estado del servicio
railway status
```

---

### Problema 4: No se reciben webhooks

**Causas posibles:**
- ❌ URL incorrecta en dashboard de MP
- ❌ Backend no accesible públicamente (firewall, DNS)
- ❌ Eventos no seleccionados en dashboard

**Solución:**
1. Verificar URL accesible desde internet:
   ```bash
   curl -I https://www.byebut.com/api/mercado-pago/webhook
   # Debe devolver 405 Method Not Allowed (esperado para GET)
   ```
2. Verificar eventos seleccionados en dashboard
3. Enviar test webhook desde dashboard de MP

---

## 🔒 Seguridad

### Mejores Prácticas

1. **✅ NUNCA compartir el Webhook Secret públicamente**
   - No commitear en Git
   - No enviar por email
   - No incluir en logs

2. **✅ Rotar el secret periódicamente**
   - Recomendado: Cada 90 días
   - Después de exposición o brecha de seguridad

3. **✅ Validar SIEMPRE la firma del webhook**
   - Nuestro código usa `crypto.timingSafeEqual()` para prevenir timing attacks
   - Implementado en: `server/services/mercadoPago/webhooks.ts`

4. **✅ Limitar ventana de tiempo**
   - Webhooks con timestamp > 5 minutos son rechazados
   - Previene replay attacks

5. **✅ Usar HTTPS obligatoriamente**
   - Mercado Pago rechaza URLs HTTP
   - Certificado SSL válido requerido

6. **✅ Logging y auditoría**
   - Todos los webhooks se registran en tabla `security_events`
   - Fallos de validación se alertan

---

## 📚 Referencias

**Documentación Oficial de Mercado Pago:**
- [Webhooks](https://www.mercadopago.com/developers/en/docs/your-integrations/notifications/webhooks)
- [Signature Validation](https://www.mercadopago.com/developers/en/docs/your-integrations/notifications/webhooks#signature-validation)
- [Events Reference](https://www.mercadopago.com/developers/en/reference)

**Código Interno:**
- Validación de webhooks: `server/services/mercadoPago/webhooks.ts`
- Tests: `server/services/mercadoPago/webhooks.test.ts`
- Routes: `server/routes/payments.ts` (línea ~500)

---

## 📞 Soporte

**Si tienes problemas:**

1. **Revisa los logs:**
   ```bash
   railway logs --filter "MercadoPago" --tail 50
   ```

2. **Ejecuta el validador:**
   ```bash
   npm run validate:mercadopago
   ```

3. **Contacta al equipo:**
   - Backend Lead: [Tu contacto]
   - DevOps: [Tu contacto]
   - Slack: #backend-support

---

**Última actualización:** Agosto 19, 2026  
**Versión:** 1.0  
**Mantenedor:** ByeBut Backend Team
