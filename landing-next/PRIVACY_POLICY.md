# Información de privacidad de ByeBut

Este resumen describe flujos verificados en el código del sitio y del backend. El tratamiento de datos de una función depende del módulo, el servicio y la configuración elegida. No promete almacenamiento exclusivamente local, ausencia de transferencias o un período de retención universal.

## Sitio público y contenido de la home

- La home puede solicitar contenido publicado a `GET /api/v1/landing/content`, con segmento e idioma. El endpoint entrega secciones con estado `live`; la página recurre a contenido local si el servicio no responde o no hay contenido publicado.
- La solicitud del navegador incluye credenciales de sesión (`credentials: include`). El endpoint sirve el contenido público sin exigir una sesión autenticada.
- El FAQ visible y su JSON-LD se generan desde las mismas entradas validadas. Si no hay contenido publicado, ambos usan el mismo FAQ local.

## Eventos de navegación

- La home envía eventos a `POST /api/v1/landing/intelligence/track`: UUID de sesión, sección, acción y, según el evento, duración, ruta y metadatos agregados como profundidad de scroll, tiempo o clics.
- El UUID se guarda en `sessionStorage` por pestaña. Es seudónimo; no equivale a anonimato.
- El cliente actual no incluye `userId` en estos eventos. La API acepta ese campo opcional para otros consumidores.
- El backend escribe eventos en `landing_navigation_events` y actualiza un resumen por sesión. La solicitud HTTP también transporta metadatos de conexión propios del protocolo; el cuerpo de tracking no envía la dirección IP.
- No se declara aquí un plazo universal de conservación de estos eventos.

## Cuenta, dispositivos y funciones remotas

- Las funciones autenticadas pueden procesar información de cuenta y de dispositivos para entregar el servicio. Los campos y el flujo dependen del módulo; por ejemplo, un heartbeat de dispositivo puede incluir estado, nivel de batería y metadatos.
- El producto ofrece funciones con modos de almacenamiento distintos y el modo predeterminado documentado es `cloud`. No todas las funciones operan exclusivamente en el dispositivo ni sin conexión.
- Algunas funciones de IA pueden comunicarse con proveedores remotos. Antes de enviar información sensible, revisá el alcance y la configuración del módulo que vas a usar.

## Retención, solicitudes y seguridad

- Los períodos de retención, las opciones de eliminación y los controles técnicos deben confirmarse para el servicio concreto. Este resumen no asigna un plazo común a todos los datos.
- Para consultas sobre el tratamiento de datos o solicitudes relacionadas con tu cuenta, contactanos mediante el formulario en `/contact`.
- No se afirma una certificación de privacidad, una auditoría externa ni un algoritmo de cifrado universal en esta página. Las medidas disponibles dependen del servicio y del entorno.

## Cambios

Este resumen debe revisarse cuando cambien los flujos de datos o las funciones públicas de ByeBut.
