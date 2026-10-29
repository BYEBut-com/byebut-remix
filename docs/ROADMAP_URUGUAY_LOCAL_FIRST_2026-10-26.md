# ByeBut — hoja de ruta Uruguay, local-first

**Actualizado:** 27 de octubre de 2026
**Estado:** plan de ejecución; no afirma que las tareas estén completadas.

## Decisiones de alcance



1. **País inicial: Uruguay.** Los requisitos de cuenta, cobro, moneda, impuestos,
   soporte y comunicación se verifican para Uruguay. No usar Argentina como
   mercado alternativo en este plan.

1. **Organismo: ANII.** La sigla uruguaya es **ANII** (Agencia Nacional de
   Investigación e Innovación; termina en dos íes). No incluir FONSOFT en el
   plan de Uruguay.

1. **Producto propio y local-first.** La lógica del producto y el tratamiento de
   datos de familias deben ejecutarse con el código de ByeBut en el equipo o la
   red del suscriptor, no depender de PostHog, Gemini, Stripe, servicios de IA
   alojados ni otras plataformas para funcionar. El MVP no añadirá esas
   dependencias.

1. **Excepción necesaria: Mercado Pago.** El pago, la renovación y la notificación
   de cobro requieren conectividad con Mercado Pago. Fuera del flujo de
   facturación, la app descargada debe seguir siendo útil localmente. El límite
   entre pago/licencia y operación sin conexión debe probarse antes de vender.

1. **No inventar estado ni métricas.** Toda fixture/mock visible al usuario debe
   llevar `[DEMO]`. Solo un evento de pago verificado permite marcar una
   suscripción como activa.

## Qué encontramos antes de priorizar



- Hay implementación existente del SDK, suscripciones, webhooks y tests de
  Mercado Pago; no es necesario reescribirla desde cero.

- El backend carga el `.env` raíz. El `.env` revisado tiene placeholders para
  Mercado Pago; `.env.local` contiene nombres de claves con formato de
  producción, pero esos valores no se muestran ni se deben usar para desarrollo.

- El arranque aislado `npm run local:start:win` reemplaza las URLs/credenciales
  de datos por configuración local y pone Mercado Pago en simulación por
  defecto. Inicia Rust, Express y Next.js, pero no inicia PostgreSQL ni Supabase
  Auth; ahora valida la conexión PostgreSQL antes de anunciar que Express está
  listo. En modo aislado limpia claves conocidas de proveedores alojados de IA,
  búsqueda, mensajería, Stripe y almacenamiento, y desactiva descargas de
  modelos; Mercado Pago solo sale de simulación al recibir credenciales `TEST-`.
  La lógica sandbox está probada, pero todavía no se validó una transacción
  real. Esto no sustituye una auditoría exhaustiva de egress de cada módulo.

- Este cambio no elimina integraciones alojadas que ya existen en el repositorio.
  Antes de ofrecer una descarga local, hay que comprobar y retirar/aislar cualquier
  ruta de runtime que obligue al suscriptor a usar una plataforma externa. El
  arranque de desarrollo usa servicios locales; no demuestra por sí solo cómo
  funciona el paquete instalado para el usuario.

- Hay una declaración de `JWT_SECRET` en `.env` y una en `.env.local`; no hay
  duplicado dentro de esos archivos. No hay que “arreglar” una duplicación que no
  se confirmó.

- El contrato de facturación del repositorio deja la elegibilidad de la cuenta
  uruguaya y la moneda de liquidación como pendientes; no afirmar USD, precio
  final ni producción hasta confirmarlos.

- La carga de archivos usaba Vercel Blob público desde una ruta sin auth y el
  hook no tenía consumidores en el frontend. Se retiraron esa ruta, helper, hook
  y dependencia en lugar de conservar una carga externa insegura. No reintroducir
  uploads hasta definir almacenamiento local duradero y autorización propia.

- La telemetría de eventos con PostHog y el envío de breadcrumbs/error de Sentry
  se retiraron del runtime. Los endpoints antiguos de captura responden
  `410 ANALYTICS_DISABLED`; los totales de conversión siguen siendo de consulta
  interna, ahora requieren rol administrador y devuelven error si la fuente no
  puede verificarse. La auditoría encontró restos de sus cuatro paquetes en el
  manifiesto raíz, un mock obsoleto en la configuración de Vitest y un header
  CORS de Sentry. Se retiraron esos restos y sus cuatro dependencias del
  manifiesto/lockfile raíz; no queda cliente de PostHog/Sentry en el runtime
  activo.

- Se quitaron del manifiesto npm los aliases de despliegue remoto y se
  bloquearon al inicio los entrypoints de Vercel/Railway/GitHub que podían
  publicar cambios o ejecutar migraciones. Se retiró también el helper de
  variables de Railway porque tenía credenciales literales. El archivo puede
  seguir en el historial Git: esas credenciales deben revocarse/rotarse por el
  titular antes de volver a utilizar servicios relacionados. No se cambió
  ninguna credencial ni se hicieron llamadas remotas.

- El código de pagos todavía no está alineado a Uruguay: el checkout de pago
  único y sus órdenes toman `ARS` como moneda por defecto
  (`server/routes/payments.ts`, `server/services/mercadoPago.ts` y
  `server/services/mercadoPago/orders.ts`); el checkout familiar expone precios
  en USD y usa USD como valor por defecto. No cambiar esos importes a UYU por
  sustitución literal: eso cobraría el mismo número en otra moneda. La
  normalización de moneda y precio uruguayo es un bloqueante antes de habilitar
  checkout a clientes y requiere confirmar el precio/currency de la cuenta.

- Auditoría de base/migraciones (27 de octubre, solo lectura): las 142
  migraciones SQL de `supabase/migrations/` contienen 17 grupos con versiones
  repetidas (22 archivos por encima de una versión única). No se deben renumerar
  ni reescribir hasta comparar el historial real de la base; hacerlo podría
  cambiar qué migraciones se consideran aplicadas. No hay `supabase/config.toml`
  ni directorio declarativo `supabase/schemas/`, y no se ejecutó ni consultó una
  base remota. Además, el conjunto activo consulta `public.user_consents` pero
  no contiene una migración activa que cree esa tabla; una copia histórica
  fuera de `supabase/migrations/` usa `is_active` y los tipos
  `privacy_policy`/`terms_of_service`/`parental_consent`/`data_sharing`.
  `storageConsent.ts` usa ese mismo contrato; el RPC de registro ya fue alineado
  con esos nombres, pero sigue sin probarse contra PostgreSQL y el endpoint
  montado usa `registerDevice`, no `registerDeviceAtomic`. Por lo tanto, el
  registro atómico nuevo no está en el flujo activo y una instalación desde cero
  no se puede declarar reproducible todavía.

## Fase inmediata — Mercado Pago de prueba, sin exponer claves


**Objetivo:** habilitar de forma explícita una prueba contra el sandbox uruguayo,
sin permitir accidentalmente tokens de producción en desarrollo.


1. Mantener `BYEBUT_MERCADOPAGO_MODE=simulation` como valor local por defecto.
2. Solo para sandbox, configurar en el `.env` raíz credenciales de prueba con
   prefijo `TEST-`, incluyendo clave pública y secreto webhook.

1. Iniciar PostgreSQL local con Docker Compose y una `POSTGRES_PASSWORD`
   URL-safe. Luego ejecutar `npm run local:start:win`; el supervisor aborta si
   `/ready` no confirma PostgreSQL. Supabase Auth local sigue pendiente, por lo
   que este paso todavía no valida signup/onboarding.

1. Verificar la creación de checkout, estado pendiente, notificación verificada,
   idempotencia, activación/cancelación y conciliación con pruebas locales.

1. Usar los tests actuales para validar lógica; no presentarlos como cobro real.
   Para una llamada webhook real, esperar a que el backend propio tenga una URL
   HTTPS alcanzable. No agregar túneles SaaS.

1. Confirmar habilitación de cuenta uruguaya, moneda aceptada/liquidada y costos
   desde la cuenta antes de escribir precios públicos o cambiar a producción.

1. Diseñar el derecho de uso como licencia verificable por el código propio,
   con operación local y una política explícita de renovación/gracia sin conexión;
   no agregar telemetría ni validación SaaS permanente.

1. Reemplazar defaults regionales implícitos en los endpoints de checkout por la
   moneda y el precio aprobados para Uruguay, manteniendo explícita la moneda
   nativa en órdenes, suscripciones, webhooks y ledger. Agregar pruebas que
   fallen si se vuelve a crear un checkout familiar con moneda incorrecta.

Detalle operativo: [MERCADOPAGO_SANDBOX_SETUP.md](./MERCADOPAGO_SANDBOX_SETUP.md).

## Semana 1 — Base local verificable



- Arrancar frontend, backend y sidecar con `npm run local:start:win`; anotar
  qué servicios efectivamente pasan health check.

- Mantener DB y servicios de datos locales. No autorizar endpoints remotos para
  que la demo funcione.

- Revisar JWT y secretos por **presencia, origen y longitud**, sin publicarlos.
  Rotar un secreto solo si es débil/expuesto; no duplicar variables para “arreglar”
  un problema inexistente.

- Completar la prueba de sandbox de Mercado Pago de la fase inmediata.
- Conectar Family Dashboard al endpoint real disponible. Mientras no exista
  fuente real, mostrar `[DEMO]` junto a cada métrica simulada.

- Hacer que `/families` describa funciones existentes y un precio uruguayo solo
  después de confirmar moneda/impuestos/costos; CTA “Empezar gratis” debe llevar
  al onboarding, no a una promesa de checkout no probada.

- Retirar `/casino` de navegación y sitemap tras confirmar rutas públicas reales;
  conservar funciones internas no relacionadas hasta revisar dependencias.

## Semana 2 — Primer ciclo familiar y cobro



- Onboarding familiar de 3 pasos: cuenta adulta, perfil familiar/dispositivo y
  reglas iniciales; permitir salir y continuar después.

- Suscripción Family Basic con Mercado Pago solamente. Precio/currency en una
  única fuente de verdad; no fijar `$9.99 USD` hasta confirmar que Uruguay y la
  cuenta aceptan esa moneda y condiciones.

- Probar webhooks firmados e idempotentes, cancelación, rechazo, reintento y
  revocación/renovación de licencia.

- Mantener servicios propios y persistencia local en el flujo de uso del producto.
  La app no debe depender de un proveedor de analítica ni de modelos externos.

- Montar una vista simple de certificados ESG solo si los datos se pueden
  verificar; los resultados simulados permanecen como `[DEMO]`.

## Semana 3 — Demo comprobable



- Validar device-agent en un dispositivo real con consentimiento y controles
  visibles; registrar únicamente métricas locales necesarias para la demo.

- Neural Media Studio: primero validar generación con código/modelos ejecutables
  localmente. No pedir `GEMINI_API_KEY` ni presentar imágenes generadas por IA
  externa como requisito.

- Publicar `/schools` con funcionalidades y estado demostrables, sin claims no
  soportados.

- Limpiar archivos generados/duplicados solo tras comprobar que no son fuente,
  backup requerido ni trabajo pendiente de otra persona.

## Semana 4 — Material para ANII y primeras familias



- Preparar un 1-pager para **ANII** con métricas medidas, fecha, dispositivo,
  muestra y limitaciones; no inventar resultados ni presentar proyecciones como
  datos reales.

- Preparar un borrador de lanzamiento/comunicación y material de demo; no afirmar
  que Product Hunt ni otra plataforma externa sea requisito de producto.

- Reclutar 3–5 familias beta con consentimiento y soporte definido.
- Mantener telemetría apagada por defecto. Si más adelante se necesita analítica,
  preferir conteos locales/exportables y definir consentimiento/retención antes
  de agregar cualquier servicio externo.

- No habilitar Vercel Blob, PostHog, Sentry, Google Analytics ni Vercel Analytics
  como parte del runtime de la app. Se retiraron los SDK de uso frontend/backend
  que se comprobaron en esta pasada; Vercel sigue presente como configuración de
  hosting y Supabase como dependencia activa de auth/datos, pendientes de una
  decisión de despliegue local propio. El proxy Next.js ya no tiene un fallback
  implícito a Railway: usa `127.0.0.1:3002` si no se configura otro backend.

- Docker Compose ahora limita sus puertos publicados a loopback y exige
  contraseñas locales para PostgreSQL y Redis. Compose y el supervisor usan la
  misma base (`byebut_staging`), usuario (`postgres`) y `POSTGRES_PASSWORD`;
  los contenedores conectan a `db` en su red y no heredan `DATABASE_URL` del
  entorno. El supervisor espera `/ready` del backend y aborta en 60 segundos si
  PostgreSQL no está listo. No inicia ni comprueba Supabase Auth local.

- El esquema de `local/migrations/` crea usuarios propios con `password_hash` y
  no incluye `auth.users` ni RLS; no es equivalente al esquema Supabase que usa
  el backend para auth/datos. Signup/autenticación local aún no están
  implementados como un ciclo verificable; no declarar completo el onboarding
  hasta resolver esa incompatibilidad.

- Se desactivaron los workflows que desplegaban a Vercel/Railway o aplicaban
  migraciones remotas; quedaron preservados con extensión `.disabled`. Los
  workflows activos no contienen jobs de esos despliegues/migraciones. El
  `rollbackManager` conserva comandos Vercel/Railway, pero no se encontraron
  consumidores; no ejecutarlo hasta decidir el mecanismo local de rollback.

## Criterios de salida antes de cobrar a una familia



- Signup → onboarding → dispositivo registrado → regla de horario activo →
  reporte generado; verificar cada paso con una familia/dispositivo de prueba.

- Todos los datos demo llevan `[DEMO]`; las mediciones reales tienen origen y
  fecha comprobables.

- Pago aprobado verificado por webhook y visible en el ledger; cancelar/reembolsar
  y revocar acceso también están probados.

- El programa instalado funciona sin analítica, generación remota de IA ni
  servicios SaaS; documentar qué requiere conexión (pago/renovación).

- El monto, la moneda y las condiciones visibles corresponden a la cuenta
  uruguaya de Mercado Pago y a la oferta real de ByeBut.

## Fuera de alcance de esta etapa



- Stripe, dLocal, PIX, PostHog, Gemini u otra plataforma como requisito de
  lanzamiento.

- Incorporar una nueva herramienta de túnel o plataforma de despliegue para
  simular webhooks.

- Presentar ANII/FONSOFT como equivalentes o volver a priorizar Argentina.
- Declarar que las credenciales presentes en un archivo local fueron verificadas
  contra Mercado Pago o que existe una transacción real sin evidencia autorizada.
