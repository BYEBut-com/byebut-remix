# Mercado Pago Production Setup Guide

## 📋 Overview

Para procesar pagos reales en producción, es necesario obtener credenciales de producción de Mercado Pago. Actualmente el proyecto usa credenciales de test (APP_USR-*) que no pueden procesar pagos reales.

## 🔴 Estado Actual

- **Modo:** TEST
- **Public Key:** APP_USR-b3d88898-e44b-43ed-bfe3-3ff327ee46c8
- **Access Token:** APP_USR-5967945047782307-060915-7a5c1c35020a7a9508d4bede49b50335-3427916460
- **Estado:** No se pueden procesar pagos reales con estas credenciales

## ✅ Pasos para Obtener Credenciales de Producción

### Paso 1: Acceder a Mercado Pago Developers

1. Ir a https://www.mercadopago.com.ar/developers
2. Iniciar sesión con la cuenta de Mercado Pago de producción
3. Navegar a "Mis credenciales" o "Mis aplicaciones"

### Paso 2: Crear Aplicación de Producción

1. Click en "Crear aplicación"
2. Nombre: "ByeBut Production"
3. Tipo: "Web Application"
4. URL de producción: https://www.byebut.com
5. URL de notificación (webhook): https://api.byebut.com/api/payments/webhook

### Paso 3: Obtener Credenciales de Producción

Una vez creada la aplicación, Mercado Pago generará:

1. **Production Public Key** (para frontend)
   - Formato: `APP_USR-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`
   - Longitud: ~50 caracteres
   - Uso: Frontend (VITE_MERCADOPAGO_PUBLIC_KEY)

2. **Production Access Token** (para backend)
   - Formato: `APP_USR-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx-xxxxxxxxxxxx-xxxxxxxxxxxx`
   - Longitud: ~100 caracteres
   - Uso: Backend (MERCADOPAGO_ACCESS_TOKEN)

### Paso 4: Configurar Webhooks de Producción

1. En la aplicación de producción, configurar webhook:
   - URL: `https://api.byebut.com/api/payments/webhook`
   - Eventos: 
     - `payment`
     - `preapproval`
     - `subscription_preapproval_plan`

2. Guardar el webhook
3. Obtener y guardar el webhook signature (para verificación)

### Paso 5: Actualizar Variables de Entorno

#### En Railway (Producción):

1. Ir al proyecto Railway
2. Seleccionar servicio "backend"
3. Agregar/actualizar variables:

```bash
MERCADOPAGO_PUBLIC_KEY=your_production_public_key_here
MERCADOPAGO_ACCESS_TOKEN=your_production_access_token_here
VITE_MERCADOPAGO_PUBLIC_KEY=your_production_public_key_here
```

4. En el servicio "landing-next" (frontend):

```bash
VITE_MERCADOPAGO_PUBLIC_KEY=your_production_public_key_here
```

#### En .env.local (Desarrollo):

```bash
MERCADOPAGO_PUBLIC_KEY=your_production_public_key_here
MERCADOPAGO_ACCESS_TOKEN=your_production_access_token_here
VITE_MERCADOPAGO_PUBLIC_KEY=your_production_public_key_here
```

### Paso 6: Testing en Sandbox → Producción

1. **Testing inicial:**
   - Usar modo sandbox con credenciales de producción
   - Realizar pagos de prueba
   - Verificar webhooks

2. **Go-live:**
   - Cambiar `test_mode: false` en configuración
   - Realizar primer pago real de prueba (mínimo monto)
   - Verificar flujo completo

3. **Monitoreo:**
   - Verificar logs de webhooks
   - Revisar pagos en dashboard de Mercado Pago
   - Verificar conciliación en base de datos

## 🔐 Security Considerations

- **Nunca** commitear credenciales de producción al repo
- Usar Railway/Vercel secrets para producción
- Rotar credenciales regularmente (cada 90 días)
- Implementar IP whitelisting en Mercado Pago si es posible
- Habilitar 2FA en cuenta de Mercado Pago

## 📊 Testing Checklist

Antes de procesar pagos reales:

- [ ] Credenciales de producción obtenidas
- [ ] Webhook de producción configurado
- [ ] Variables de entorno actualizadas en Railway
- [ ] Test payment completado exitosamente
- [ ] Webhook recibido y procesado correctamente
- [ ] Database actualizada con pago
- [ ] Email de confirmación enviado
- [ ] Dashboard de Mercado Pago muestra el pago
- [ ] Logs de errores revisados

## 🚨 Troubleshooting

### Error: "Invalid credentials"
- Verificar que el access token sea de producción (no test)
- Verificar que el token no haya expirado
- Regenerar el token si es necesario

### Error: "Webhook not received"
- Verificar URL de webhook correcta
- Verificar que el webhook esté habilitado en Mercado Pago
- Revisar logs del backend para errores
- Verificar firewall/reglas de seguridad

### Error: "Payment failed"
- Verificar datos de tarjeta (si es pago con tarjeta)
- Verificar límites de la cuenta de Mercado Pago
- Revisar razón del rechazo en dashboard de Mercado Pago

## 📞 Soporte Mercado Pago

- Email: soporte@mercadopago.com
- Dashboard: https://www.mercadopago.com.ar/developers
- Documentación: https://www.mercadopago.com.ar/developers/es/guides/online-payments/checkout-api/introduction

## ✅ Verificación Final

Una vez configurado:

1. Verificar que `.env` no contenga credenciales de producción
2. Verificar que Railway secrets tengan las credenciales correctas
3. Realizar test payment completo
4. Verificar que el usuario pueda completar el flujo de pago
5. Verificar que el sistema procese el webhook correctamente
6. Verificar que el usuario reciba confirmación

---

**Estado:** ⚠️ REQUIERE CONFIGURACIÓN MANUAL  
**Prioridad:** CRÍTICA - Bloquea revenue  
**Tiempo estimado:** 2-3 horas (incluyendo testing)