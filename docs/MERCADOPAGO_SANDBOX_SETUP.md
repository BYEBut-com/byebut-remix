# Mercado Pago en Uruguay: configuración local y prueba segura

## Alcance


Mercado Pago es el único proveedor externo del flujo de cobro que se contempla para
el MVP uruguayo. El checkout y la confirmación del pago requieren conexión con
Mercado Pago; el funcionamiento principal de ByeBut debe permanecer en código y
servicios propios/locales. No se requiere Stripe, dLocal, PostHog, Gemini ni un
túnel de terceros para el desarrollo local.

La integración de suscripciones de Mercado Pago está disponible para Uruguay:
[documentación oficial de Suscripciones]([https://www.mercadopago.com.uy/developers/es/docs/subscriptions/overview](https://www.mercadopago.com.uy/developers/es/docs/subscriptions/overview)).
La moneda, liquidación, requisitos de cuenta y costos aplicables deben confirmarse
en la cuenta uruguaya de ByeBut antes de publicar precios o activar cobros reales.

## Estado comprobado en el repositorio



- El backend ya tiene el SDK `mercadopago`, creación de suscripciones y manejo de
  webhooks en `server/services/mercadoPago/` y `server/routes/payments.ts`.

- La ruta del webhook del backend es `/api/payments/webhook`.
- El archivo raíz `.env` es el que lee el backend y contiene placeholders para las
  claves de Mercado Pago. Las claves de `.env.local` no se cargan automáticamente
  en ese proceso.

- `npm run local:start:win` aísla los servicios de datos y fuerza simulación por
  defecto. No envía solicitudes de pago reales.

- Los tests de integración existentes usan dobles/mock y no prueban una
  transacción real ni demuestran que la cuenta esté habilitada para Uruguay.

- El chequeo local encontró una sola declaración de `JWT_SECRET` en cada uno de
  `.env` y `.env.local`; no encontró una declaración duplicada dentro de ninguno.

No se deben imprimir, pegar en tickets ni copiar a documentación los valores de
ninguna clave. El `.env.local` actual parece contener claves de producción; no
las uses para desarrollo ni las envíes a herramientas externas.

## 1. Mantener el modo seguro por defecto


El arranque local usa `BYEBUT_MERCADOPAGO_MODE=simulation`. Para ejecutarlo:

```powershell
npm run local:start:win
```text
En este modo el arranque reemplaza las credenciales Mercado Pago heredadas por
valores locales de simulación. El backend no debe intentar cobrar ni usar claves
reales. Los datos de prueba o simulados deben etiquetarse como `[DEMO]`; nunca se
deben presentar como pagos confirmados.

## 2. Activar una prueba contra el sandbox de Mercado Pago


Solo si ya tienes credenciales **de prueba** creadas en la cuenta uruguaya:


1. En el `.env` raíz (ignorado por Git), completa `MERCADOPAGO_ACCESS_TOKEN`,
   `MERCADOPAGO_PUBLIC_KEY` y `MERCADOPAGO_WEBHOOK_SECRET` con credenciales de
   prueba. El token y la clave pública deben comenzar con `TEST-`.

1. Establece `BYEBUT_MERCADOPAGO_MODE=test`.
2. Ejecuta `npm run local:start:win`. El arranque local rechaza credenciales
   `APP_USR-`, claves incompletas y modos distintos de `simulation` o `test`;
   mantiene DB/Supabase local y deshabilita el modo simulado solo para claves
   `TEST-`.

1. Comprueba el endpoint local de configuración en
   `[http://127.0.0.1:<puerto-backend>/api/payments/config`.](http://127.0.0.1:<puerto-backend>/api/payments/config`.) El puerto asignado se
   imprime al iniciar. Comprueba que informe modo no simulado y que no exponga el
   access token ni el secreto del webhook.

1. Ejecuta las pruebas automatizadas locales existentes:

   ```powershell
   npm run test:mercadopago
   ```

   Estas pruebas verifican la lógica con mocks; no equivalen a un cobro real.

No uses credenciales `APP_USR-` en la ejecución local. No copies credenciales de
`.env.local` a `.env` ni las compartas con terceros.

## 3. Webhooks sin túneles de terceros


El webhook recibe notificaciones en `/api/payments/webhook`, verifica la firma y
procesa los cambios de suscripción. Mercado Pago no puede llamar a `localhost`
desde Internet. Para probar una notificación enviada por Mercado Pago se necesita
una URL HTTPS públicamente alcanzable que ejecute el código propio de ByeBut; no
se debe sustituir esto por un túnel SaaS. Mientras no haya ese endpoint propio,
usa los tests locales de firma y procesamiento, y deja la prueba del webhook real
como pendiente explícito.

Una redirección de checkout al navegador no confirma un pago. La suscripción solo
se activa con un evento verificado y persistido correctamente.

## 4. Habilitación de producción: lista de salida


Antes de poner cobros en producción:


- Confirmar que la cuenta de vendedor y el producto de suscripción están
  habilitados para Uruguay.

- Confirmar moneda aceptada, moneda de liquidación, precio final, impuestos y
  costos directamente en la cuenta uruguaya. No asumir USD ni copiar un precio
  pensado para otro país.

- Resolver los defaults actuales de checkout (`ARS` en pagos únicos/órdenes y
  precios familiares denominados en USD) con importes y moneda confirmados para
  Uruguay. No reemplazar la etiqueta de moneda sin conversión y precio aprobados.

- Configurar el webhook sobre el servidor HTTPS propio; guardar el secreto solo
  en el entorno del servidor y comprobar la firma.

- Usar credenciales de producción únicamente en el entorno productivo protegido,
  nunca en `.env.local` de desarrollo ni en pruebas locales.

- Ejecutar un cobro controlado solo con autorización del titular de la cuenta,
  verificar el evento, conciliación, cancelación y reembolso antes de habilitar a
  suscriptores.

Hasta completar estos puntos, el estado es **sandbox/local**, no “Mercado Pago
configurado para producción”.
