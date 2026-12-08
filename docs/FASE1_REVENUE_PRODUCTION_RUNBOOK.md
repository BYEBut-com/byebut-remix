# Fase 1 — cierre de revenue y preparación de producción

## Alcance y estado

El checkout usa Mercado Pago Hosted Checkout. La prueba sandbox crea un usuario
real de staging, abre el checkout de Mercado Pago y espera la activación del
webhook. El paso de pago requiere completar la pantalla de Mercado Pago con un
comprador y una tarjeta de prueba; no usar credenciales ni medios de producción.

El backend ya tenía `/health` (liveness) y `/ready` (readiness con base de datos).
El script consulta ambas rutas públicamente y conserva el cuerpo de respuestas
fallidas para diagnóstico; la aceptación depende de que ambas pasen.

## E2E sandbox

Antes de ejecutar:

- Aplicar la migración `20261208000001_revenue_conversion_events.sql` en el
  proyecto Supabase de staging mediante el procedimiento de release aprobado.
- Configurar `E2E_SANDBOX_FRONTEND_URL`, `E2E_BACKEND_URL` y `E2E_SUPABASE_URL`
  para staging.
- Configurar `E2E_SUPABASE_SERVICE_ROLE_KEY` como secreto local/CI. El test
  solo lo usa desde Node para leer el evento final; nunca lo envía al navegador
  ni lo imprime.
- Confirmar que `/api/payments/config` entrega una clave pública `TEST-` y que
  `sandboxMode` es `true` y `simulationMode` es `false` (el backend valida el
  prefijo del access token sin exponerlo).
- Tener a mano el usuario comprador y tarjeta de prueba de Mercado Pago. El
  navegador abre el checkout y espera hasta 10 minutos a que se complete.

Desde la raíz del repo, en PowerShell:

```powershell
$env:E2E_MP_SANDBOX_CONFIRMED = 'true'
npm --prefix landing-next run test:e2e:sandbox -- --headed
```

El test registra un usuario de staging, sigue el onboarding hacia billing,
verifica el checkout sandbox real y espera la suscripción activa. Al confirmar
el webhook, comprueba el importe y el plan de `revenue_conversion_events`.
Usa una cuenta nueva por ejecución; no borra usuarios ni pagos.

**Estado actual:** no ejecutado aquí. Faltan las URLs/secretos de staging y el
acceso al comprador de prueba; la comprobación de la clave `TEST-` evita que la
prueba avance si apunta a credenciales de producción o a simulación.

## Conversión medible

El backend registra una fila `first_paid_conversion` cuando un pago aprobado
activa una referencia `BB-FAM-*`. El importe y la moneda provienen del pago
aprobado de Mercado Pago; el plan es `family-premium`. El índice único por
referencia y tipo hace que reintentos del webhook no dupliquen la primera
conversión. El evento no incluye correo ni otros datos personales.

Verificación de una conversión en Supabase SQL Editor:

```sql
SELECT plan_id, billing_cycle, amount, currency, occurred_at
FROM public.revenue_conversion_events
WHERE external_reference = '<referencia BB-FAM de la prueba>'
  AND event_type = 'first_paid_conversion';
```

No usar `revenue_conversion_events` como sustituto del ledger fiscal ni inferir
conversiones a partir de intentos de checkout.

## Healthcheck público de producción

Fijar `PRODUCTION_BACKEND_URL` al origen público del servicio backend productivo
que figure en la configuración de Railway; no usar la URL de la landing. El
verificador consulta ambas rutas sin credenciales ni cambios de estado:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/production-setup/verify-production-health.ps1
```

La aceptación requiere HTTP exitoso y `status: ok` en `/health`, y HTTP exitoso
y `status: ready` en `/ready`. Readiness comprueba la conexión de base de datos
y dependencias declaradas como obligatorias. Registrar fecha, salida y quien lo
ejecutó en el canal operativo; no copiar secretos ni datos de usuarios.

**Comprobaciones del 2026-12-08:** desde el origen público de backend de
Railway, `/health` respondió `ok` y `/ready` respondió `not_ready` con la base
de datos `unhealthy` en varias consultas (54–67 ms). El endpoint prueba
`SELECT 1` por el pool PostgreSQL configurado en `DATABASE_URL`; Supabase
reporta el proyecto `ACTIVE_HEALTHY`, pero eso no valida la conexión desde
Railway. El dominio canónico `api.byebut.com` no resolvió por DNS en esta
comprobación, por lo que tampoco se pudo validar readiness por ese hostname.
Producción no pasa la aceptación. El CLI de Railway no está autenticado y no
se pudieron revisar sus logs/configuración para determinar la causa raíz.

## Incidentes y bloqueos P0/P1

No hay evidencia accesible de un incidente P0 activo; eso no equivale a una
verificación del sistema de incidentes de producción.

| Prioridad | Incidente / brecha verificada                                                                                                                                                                                                     | Owner responsable  | Estado                                                                                                                                   |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| P1        | El checkout familiar no vinculaba la referencia del webhook al `user_id` existente; el webhook podía activar una fila sin propietario y dejar al usuario en trial.                                                                | Billing / backend  | Fix local implementado; falta deploy y E2E sandbox.                                                                                      |
| P1        | Conversión real del plan y monto no persistida como evento de primera compra.                                                                                                                                                     | Billing / revenue  | Evento idempotente y migración implementados; falta migrar staging, probar y desplegar.                                                  |
| P1        | `/ready` productivo devolvió `not_ready`, con base de datos `unhealthy` en tres consultas (54–67 ms); `/health` devolvió `ok`. Supabase informa `ACTIVE_HEALTHY`, pero la consulta `SELECT 1` de la app vía `DATABASE_URL` falla. | Platform / DBA     | Abierto; Railway CLI no autenticado. Revisar logs y host/puerto/TLS de `DATABASE_URL` sin exponer credenciales para determinar la causa. |
| P1        | El hostname canónico `api.byebut.com` no resuelve por DNS, así que no sirve como endpoint público del backend en esta comprobación.                                                                                               | Platform / dominio | Abierto; verificar/apuntar DNS y custom domain antes de declarar accesible el API canónico.                                              |
| P1        | Rollback de proveedor no probado desde este entorno.                                                                                                                                                                              | Platform / release | Bloqueado por acceso al dashboard; ejecutar el simulacro de staging antes del release.                                                   |
| P1        | E2E checkout aprobado con test buyer, webhook y licencia activa no ejecutado.                                                                                                                                                     | Billing / QA       | Bloqueado por credenciales de sandbox y URLs de staging. La migración no está aplicada en el único proyecto Supabase accesible.          |

Los owners se expresan como roles porque no se encontró un roster operativo con
nombres. Asignar una persona en el tracker de incidentes antes del release.

## Rollback

### Rollback de aplicación

1. El release owner registra el deployment actual y el anterior de Railway y
   Vercel, además de la hora y el síntoma.
2. Desde el dashboard de Railway, seleccionar el deployment anterior conocido
   como estable y ejecutar **Rollback**. En Vercel, promover el deployment
   anterior estable. No adivinar IDs ni ejecutar un rollback durante una
   transacción en curso.
3. Ejecutar el healthcheck de arriba. Revisar logs de ambos proveedores y
   confirmar que el checkout nuevo quedó retirado.
4. Conciliar webhooks pendientes y pagos aprobados con suscripciones/eventos
   antes de volver a habilitar tráfico de checkout.

### Migración de conversiones

La migración es aditiva: crea una tabla y un índice, sin modificar ni borrar
tablas existentes. Un rollback de aplicación **no** requiere revertirla; la
tabla vacía puede permanecer. No ejecutar `DROP TABLE` en producción. Si se
requiere revertir el esquema, abrir un cambio separado, revisar dependencias y
obtener aprobación del owner de datos.

### Evidencia del simulacro

**No probado en Railway/Vercel desde este entorno.** Para cerrar la aceptación,
el release owner debe hacer el simulacro en staging: promover la versión previa,
verificar `/health` y `/ready`, comprobar que los pagos/activaciones ya
registrados siguen disponibles y volver a desplegar la versión actual. Adjuntar
deployment IDs y salidas de healthcheck al registro de release.
