
J# Credenciales de Mercado Pago

## ByeBut Remix – Bienestar Digital Familiar

**Versión:** 1.0  
**Fecha:** 2026-07-25  
**Fuente:** [Mercado Pago Developers - Credenciales](https://www.mercadopago.com.uy/developers/es/docs/your-integrations/credentials)

---

Las **credenciales** son claves de acceso únicas que utilizamos para identificar una integración en tu cuenta. Están directamente vinculadas a la [aplicación](https://www.mercadopago.com.uy/developers/en/docs/your-integrations/application-details) que creaste para esa integración y te permitirán desarrollar tu proyecto con las mejores medidas de seguridad de Mercado Pago.

---

## Tipos de credenciales

Las credenciales se dividen en dos tipos: **credenciales de producción** y **credenciales de prueba**. A continuación, te explicamos en qué consiste cada una.

### Credenciales de producción

Las **credenciales de producción** son un conjunto de claves que te permiten recibir pagos reales en tiendas y otras aplicaciones. Al acceder a las credenciales de producción, se mostrarán los siguientes pares de credenciales: **Public Key y Access Token**, así como **Client ID y Client Secret**.

#### Public Key y Access Token

Las credenciales de **Public Key** y **Access Token** se utilizan, no necesariamente de forma conjunta, en integraciones realizadas con las soluciones de pago de Mercado Pago. Están directamente vinculadas a la [aplicación](https://www.mercadopago.com.uy/developers/en/docs/your-integrations/application-details) que creaste, por lo que cada par de credenciales es único para cada integración.

| Tipo | Descripción |
|------|-------------|
| **Public Key** | La clave pública de la aplicación se utiliza generalmente en el frontend. Permite, por ejemplo, acceder a información sobre los medios de pago y cifrar los datos de la tarjeta. |
| **Access Token** | Clave privada de la aplicación que siempre debe utilizarse en el backend para generar pagos. Es esencial mantener esta información segura en tus servidores. |

Para más información sobre qué credenciales se necesitarán para tu integración, consulta la [documentación](https://www.mercadopago.com.uy/developers/es/docs) de la solución que se está integrando.

#### Client ID y Client Secret

Las credenciales de **Client ID** y **Client Secret** se utilizan principalmente en integraciones que usan [OAuth](https://www.mercadopago.com.uy/developers/en/docs/security/oauth) como protocolo para obtener información privada de cuentas de Mercado Pago. En particular, se utilizan durante el flujo de **Client Credentials** (_grant type_), que permite acceder a un recurso en nombre propio y obtener un Access Token sin interacción del usuario. También pueden ser requeridas en algunas integraciones más antiguas con plataformas de e-commerce.

| Tipo | Descripción |
|------|-------------|
| **Client ID** | Identificador único que representa tu integración. |
| **Client Secret** | Clave privada utilizada en algunos plugins para generar pagos. Es extremadamente importante mantener esta información segura en tus servidores y no permitir el acceso a ningún usuario del sistema o intruso. |

### Credenciales de prueba

Las credenciales de prueba son un conjunto de claves que se utilizan tanto en la etapa de desarrollo, para garantizar configuraciones seguras, como en la etapa de pruebas, para probar la integración.

> **NOTA**  
> Las credenciales de prueba solo están disponibles para integraciones de [Checkout API](https://www.mercadopago.com.uy/developers/en/docs/checkout-api/landing) y [Checkout Bricks](https://www.mercadopago.com.uy/developers/en/docs/checkout-bricks/landing).

---

Al acceder a las credenciales de prueba, se mostrará el par de credenciales **Public Key y Access Token**.

#### Public Key y Access Token

Las credenciales de **Public Key** y **Access Token** de prueba se utilizan de la misma manera que las credenciales de producción, pero no permitirán realizar transacciones reales. En algunas integraciones, serán requeridas durante la etapa de desarrollo para simular transacciones y verificar que tu integración funciona correctamente.

| Tipo | Descripción |
|------|-------------|
| **Public Key** | La clave pública de la aplicación se utiliza generalmente en el frontend. Permite, por ejemplo, acceder a información sobre los medios de pago y cifrar los datos de la tarjeta. |
| **Access Token** | Clave privada de la aplicación que siempre debe utilizarse en el backend para generar pagos. Es esencial mantener esta información segura en tus servidores. |

> **NOTA**  
> Si al crear una aplicación seleccionaste un producto de Mercado Pago que no requiere credenciales de prueba, no podrás utilizarlas. En su lugar, debes usar las credenciales de producción de una [cuenta de prueba](https://www.mercadopago.com.uy/developers/en/docs/your-integrations/test/accounts) para probar tu integración correctamente.

---

## Obtener credenciales

Las credenciales de Mercado Pago se crean a partir de una aplicación de Mercado Pago. Es decir, están directamente vinculadas a la [aplicación](https://www.mercadopago.com.uy/developers/es/docs/your-integrations/application-details) que creaste a través de Tus Integraciones. A continuación, aprende cómo obtener las credenciales.

1. En la esquina superior derecha de [Mercado Pago Developers](https://www.mercadopago.com.uy/developers/panel/app), haz clic en **Iniciar sesión** y completa los datos requeridos con la información correspondiente a tu cuenta de Mercado Pago. Luego, haz clic en el botón **Tus integraciones** ubicado en la esquina superior derecha.

2. Accede a tu aplicación o crea una si aún no lo has hecho.

3. Encontrarás tus credenciales bajo el título **Prueba > Credenciales de prueba** o **Producción > Credenciales de producción**, en el menú ubicado en el lado izquierdo de la pantalla.

![Cómo acceder a las credenciales de prueba](https://www.mercadopago.com.uy/images/snippets/credentials-test-panel-es.jpg)
![Cómo acceder a las credenciales de producción](https://www.mercadopago.com.uy/images/snippets/credentials-prod-panel-es-v2.jpg)

### Activar credenciales de producción

Para obtener credenciales de producción, debes **activarlas** completando alguna información sobre tu negocio. Sigue los pasos a continuación:

1. Ve a [Tus integraciones](https://www.mercadopago.com.uy/developers/panel/app) y selecciona una aplicación.
2. Ve a la sección **Credenciales de producción** en el menú lateral izquierdo. Encontrarás la **Public Key** y el **Access Token**.
3. En el campo **Industria**, selecciona del menú desplegable la industria o categoría a la que pertenece el negocio que estás integrando.
4. En el campo **Sitio web (requerido)**, completa con la URL del sitio web de tu negocio.
5. Acepta la [Declaración de Privacidad](https://www.mercadopago.com.uy/privacidad) y los [Términos y Condiciones](https://www.mercadopago.com.uy/developers/es/docs/resources/legal/terms-and-conditions). Completa el reCAPTCHA y haz clic en **Activar credenciales de producción**.

Al acceder a las credenciales de producción, se mostrarán los siguientes pares de credenciales: **Public Key y Access Token**, así como **Client ID y Client Secret**.

> **NOTA**  
> Las credenciales de prueba no necesitan activarse. Con solo crear una aplicación, ya puedes usarlas.

---

## Compartir credenciales

Si estás desarrollando para otra persona o recibiendo ayuda en la integración o configuración de tus tiendas, puedes compartir las credenciales de forma segura con otra cuenta de Mercado Pago. Puedes compartir credenciales **hasta un máximo de 10 veces**. Si alcanzas este límite, debes eliminar permisos antiguos, sin afectar las integraciones ya configuradas. Además, si por razones de seguridad ya no deseas compartir tus credenciales, puedes cancelar el acceso.

A continuación, te mostramos cómo compartir credenciales.

1. En la esquina superior derecha de [Mercado Pago Developers](https://www.mercadopago.com.uy/developers/panel/app), haz clic en **Iniciar sesión** e ingresa los datos requeridos con la información correspondiente a tu cuenta de Mercado Pago. Luego, haz clic en el botón **Tus integraciones** ubicado en la esquina superior derecha.
2. Accede a la aplicación de la integración para la cual necesitas compartir las credenciales.
3. Ve a la sección **Prueba** o **Producción**, según el tipo de credencial que desees compartir. Recuerda que para acceder a las credenciales de producción, debes activarlas. Si no sabes cómo activarlas, consulta [Activar credenciales de producción](#activar-credenciales-de-producción).
4. Una vez seleccionadas las credenciales, ve a la sección _Compartir credenciales con un desarrollador_ y haz clic en el botón **Compartir credenciales**.
5. Ingresa la dirección de correo electrónico de la persona a la que deseas otorgar acceso. **Recuerda**: es obligatorio que la dirección de correo esté asociada a una cuenta de Mercado Pago.

![Compartir credenciales](https://www.mercadopago.com.uy/images/snippets/share-credentials-panel-es.jpg)

---

## Renovar credenciales

Puedes renovar tus **credenciales de producción** por razones de seguridad o cualquier otro motivo relevante.

> **ADVERTENCIA**  
> Renovar credenciales ya configuradas en una integración afectará su funcionamiento. Es necesario que **reemplaces las credenciales antiguas por las obtenidas** después del proceso de renovación para seguir operando.

Para renovar un par de credenciales, sigue los pasos a continuación.

1. Accede a tus credenciales de producción a través de [Tus integraciones](https://www.mercadopago.com.uy/developers/panel/app).
2. Selecciona el par de credenciales que deseas renovar. Pueden ser **Public Key** y **Access Token** o **Client ID** y **Client Secret**. Ten en cuenta que ambas credenciales del par que elijas se renovarán.
3. Haz clic en los tres puntos ubicados a la derecha de la credencial que deseas renovar y selecciona **Renovar**. Haz clic en **Renovar ahora** para confirmar el cambio.

![Renovar credenciales](https://www.mercadopago.com.uy/images/snippets/renew-credentials-es.jpg)

Listo, tus credenciales han sido renovadas.

---

## Recomendaciones de seguridad

Al integrar soluciones de Mercado Pago, manejarás datos sensibles que debes proteger de posibles pérdidas o vulnerabilidades, como tus credenciales de acceso a Mercado Pago, las claves que utilizas en tus integraciones o la información de tus clientes. Te mostramos cómo puedes optimizar la seguridad de tus integraciones de forma sencilla y rápida.

### Enviar el Access Token por header

Cada vez que realices llamadas a la API, envía el **Access Token** mediante _header_ en lugar de _query param_. Esto te permitirá protegerlo para que no quede expuesto a nadie fuera de tu integración.

Por ejemplo, si realizas una solicitud **GET** al recurso `/users/me`, sería así:

```curl
curl -H 'Authorization: Bearer {{YOUR_ACCESS_TOKEN}}' \
  https://api.mercadolibre.com/users/me
```

### Usar OAuth para gestionar credenciales de terceros

OAuth es un protocolo de autorización que permite a las aplicaciones acceder de forma segura a cuentas de usuario en servicios HTTP sin requerir que el usuario comparta directamente sus credenciales. Funciona como un intermediario que facilita el acceso controlado a los datos del usuario por parte de aplicaciones de terceros.

Para más información, accede a la [documentación de OAuth](https://www.mercadopago.com.uy/developers/en/docs/security/oauth).

---

## Integración en ByeBut Remix

### Variables de entorno requeridas

| Variable | Descripción |
|----------|-------------|
| `MERCADOPAGO_ACCESS_TOKEN` | Access Token de producción (o prueba) para autenticar llamadas API |
| `MERCADOPAGO_PUBLIC_KEY` | Public Key para el frontend (cifrado de datos de tarjeta) |
| `MERCADOPAGO_WEBHOOK_SECRET` | Secreto para verificar la firma de webhooks entrantes |

### Servicios implementados

La integración con Mercado Pago en ByeBut Remix incluye:

- **Suscripciones recurrentes** (`POST /api/payments/subscription-plan`) — Creación de planes de suscripción mediante `preapproval_plan`
- **Pagos únicos** (`POST /api/payments/checkout`) — Preferencias de checkout para pagos individuales
- **Webhooks** (`POST /api/payments/webhook`) — Receptor de notificaciones de eventos de pago
- **Configuración** (`GET /api/payments/config`) — Expone la clave pública, los tiers de precio y las monedas soportadas

### Archivos relevantes

| Archivo | Descripción |
|---------|-------------|
| `server/services/mercadoPago.ts` | Lógica de negocio: suscripciones, checkout, webhooks, verificación de firmas |
| `server/routes/payments.ts` | Rutas Express para los endpoints de pago |
| `src/components/MercadoPagoCheckout.tsx` | Componente frontend para integrar checkout |
| `.env` | Variables de entorno con las credenciales de Mercado Pago |

### Modo de simulación

Si `MERCADOPAGO_ACCESS_TOKEN` no está configurado, el servicio opera en **modo de simulación**, devolviendo respuestas falsas pero con estructura válida para permitir el desarrollo y pruebas sin credenciales reales.

---

## Historial

| Versión | Fecha | Cambio |
|---------|-------|--------|
| 1.0 | 2026-07-25 | Creación inicial basada en documentación oficial de Mercado Pago Developers |

