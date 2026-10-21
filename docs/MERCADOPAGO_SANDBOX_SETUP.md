# Guía: Configurar Mercado Pago Sandbox (5 minutos)

Esta guía te ayuda a obtener credenciales de Mercado Pago en modo sandbox para empezar a cobrar YA sin necesidad de cuenta verificada ni tarjeta real.

## Paso 1: Crear cuenta en Mercado Pago Developer

1. Ve a: https://developers.mercadopago.com/developers/es
2. Click en "Crear cuenta" o "Sign up"
3. Regístrate con tu email
4. Verifica tu email (checá inbox/spam)

## Paso 2: Crear una aplicación de prueba

1. En el dashboard, click en "Tus aplicaciones" (Your applications)
2. Click en "Crear tu primera aplicación" (Create your first application)
3. Llená los campos:
   - **Nombre**: "ByeBut Sandbox" (o lo que quieras)
   - **Descripción**: "Plataforma de bienestar digital familiar"
4. Click en "Crear"

## Paso 3: Obtener credenciales de prueba

Una vez creada la aplicación, verás un panel con:

### Credenciales de Prueba (Test Credentials) 🔑

**Para tu archivo `.env`:**

```
MERCADOPAGO_ACCESS_TOKEN=TEST-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
MERCADOPAGO_PUBLIC_KEY=TEST-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
MERCADOPAGO_APP_ID=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
MERCADOPAGO_APP_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

**Cómo obtenerlas:**

1. En tu aplicación, busca la sección "Credenciales de prueba" (Test credentials)
2. Copia el **Access Token** (TEST-...) → `MERCADOPAGO_ACCESS_TOKEN`
3. Copia la **Public Key** (TEST-...) → `MERCADOPAGO_PUBLIC_KEY`
4. Copia el **App ID** → `MERCADOPAGO_APP_ID`
5. Copia el **App Secret** → `MERCADOPAGO_APP_SECRET`

## Paso 4: Configurar webhook (opcional para sandbox)

Para sandbox, el webhook no es crítico pero ideal para testing:

1. En tu aplicación, busca "Webhooks"
2. Click en "Agregar webhook"
3. URL: `https://your-domain.com/api/payments/webhook`
   - Para testing local: usa ngrok o similar
4. Eventos: selecciona `payment`, `preapproval`, `subscription_authorized`

## Paso 5: Actualizar tu archivo `.env`

Abre `C:\Users\byebu\Desktop\ByeBut Remix\.env` (crealo si no existe):

```bash
# Mercado Pago Sandbox
MERCADOPAGO_ACCESS_TOKEN=TEST-tu-access-token-aqui
MERCADOPAGO_PUBLIC_KEY=TEST-tu-public-key-aqui
MERCADOPAGO_APP_ID=tu-app-id-aqui
MERCADOPAGO_APP_SECRET=tu-app-secret-aqui

# Modo sandbox (forzado)
FORCE_SIMULATION_MODE=true
USE_DYNAMIC_MERCADOPAGO_TOKEN=false

# Webhook (opcional para sandbox)
MERCADOPAGO_WEBHOOK_SECRET=tu-webhook-secret
MERCADOPAGO_WEBHOOK_URL=https://tu-dominio.com/api/payments/webhook
```

## Paso 6: Verificar configuración

1. Reinicia el servidor backend:

```bash
cd server
npm run dev
```

2. Test el endpoint de config:

```bash
curl http://localhost:3002/api/payments/config
```

Deberías ver:

```json
{
  "configured": true,
  "productionMode": false,
  "simulationMode": true,
  "publicKey": "TEST-...",
  "familyPlans": { ... }
}
```

## Paso 7: Probar checkout (sin cobro real)

Con sandbox, puedes probar el flujo completo sin cobrar nada:

1. El usuario inicia checkout
2. Mercado Pago muestra checkout de prueba
3. Podés simular pagos aprobados/rechazados
4. El webhook recibe notificaciones
5. La suscripción se activa en tu sistema

## Pasos Siguientes

Una vez que tengas las credenciales configuradas:

1. ✅ Verificar que el backend responde `/api/payments/config`
2. ✅ Crear página de checkout simple en frontend
3. ✅ Test end-to-end del flujo completo
4. ✅ Migrar a producción cuando estés listo para cobrar real

## Migración a Producción

Cuando estés listo para cobrar de verdad:

1. Cuenta MP verificada (requiere CUIT/RUT)
2. Cambiar credenciales a "Credenciales de producción"
3. Configurar webhook real
4. Cambiar `FORCE_SIMULATION_MODE=false`
5. Test con pagos reales de bajo monto

## Soporte

Si tenés problemas:

- Doc oficial: https://www.mercadopago.com.ar/developers/es/docs/integrations-api
- Dashboard: https://developers.mercadopago.com/developers/es
