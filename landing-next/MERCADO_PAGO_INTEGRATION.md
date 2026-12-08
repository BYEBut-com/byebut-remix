# Integracion Mercado Pago

Esta es la guia del flujo implementado actualmente. Las API keys y variables existentes se mantienen sin cambios.

## Archivos del flujo

1. `landing-next/src/app/api/checkout/route.ts`
   - Autentica al usuario con Supabase.
   - Llama al backend para crear la suscripcion familiar.
   - Devuelve `checkout_url` al navegador.
2. `server/routes/payments.ts`
   - Implementa `POST /api/v1/payments/family-subscription`.
   - Implementa `POST /api/v1/payments/webhook`.
   - Expone configuracion y estado de suscripcion.
3. `server/services/mercadoPago.ts`
   - Habla con la API de Mercado Pago.
   - Usa `MERCADOPAGO_ACCESS_TOKEN` y `MERCADOPAGO_PUBLIC_KEY` ya configurados.
4. `server/routes/loader.ts`
   - Monta pagos en `/api/v1/payments`.
   - Mantiene `/api/payments` como alias legacy.
5. `landing-next/src/app/api/mercado-pago/webhook/route.ts`
   - Recibe el webhook publico y lo reenvia al backend.

## Flujo de prueba

1. Arrancar backend y frontend:

   ```powershell
   npm run dev:all
   ```

2. Iniciar sesion en la aplicacion.
3. Iniciar checkout desde la pantalla de suscripcion.
4. El frontend llama a `/api/checkout`.
5. El proxy llama a `/api/v1/payments/family-subscription`.
6. Mercado Pago devuelve `init_point`; el backend lo expone como `plan.initPoint`.
7. El navegador abre `checkout_url`.
8. Mercado Pago envia notificaciones a:

   ```text
   https://<FRONTEND_URL>/api/mercado-pago/webhook
   ```

9. El proxy reenvia la notificacion a `/api/v1/payments/webhook`.

## Comprobaciones rapidas

Con el backend levantado:

```powershell
Invoke-RestMethod http://localhost:3102/api/v1/payments/config
```

Debe devolver `configured`, `productionMode`, `simulationMode` y `familyPlans`.

Pruebas automatizadas:

```powershell
npm run test:mercadopago
```

Smoke test sin operaciones reales:

```powershell
$env:FORCE_SIMULATION_MODE="true"
node server/services/mercadoPago/smoke-tests.js
```

## Variables existentes

No se renombraron ni reemplazaron variables. El servicio lee principalmente:

- `MERCADOPAGO_ACCESS_TOKEN`
- `MERCADOPAGO_PUBLIC_KEY`
- `MERCADOPAGO_WEBHOOK_SECRET`
- `MERCADOPAGO_WEBHOOK_URL` (opcional; si falta, usa la URL del frontend)
- `FORCE_SIMULATION_MODE` (solo para pruebas)

Supabase participa en autenticacion y persistencia de suscripciones; no monta rutas HTTP ni corrige prefijos del backend.

## Nota sobre rutas

`/api/v1/payments` es el prefijo canonico. `/api/payments` sigue funcionando por compatibilidad legacy, pero los proxies server-side usan el prefijo canonico.
