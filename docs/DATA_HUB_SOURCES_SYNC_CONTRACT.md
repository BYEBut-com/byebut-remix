# Data Hub — contrato de fuentes y sincronización

**Estado:** contrato funcional v1 para implementar. Define límites y semántica; no declara conectores operativos ni crea tablas.

## Evidencia del sistema actual

- En el proyecto Supabase vigente no existen tablas de fuentes/conectores/sync (consulta de solo lectura a `information_schema`).
- Las 13 migraciones de verticales sí están aplicadas: existen las 13 tablas `*_items`, todas con RLS y cuatro políticas `authenticated`. Las políticas verificadas filtran por membresía aceptada; `UPDATE` tiene `USING` y `WITH CHECK`.
- `/api/v1/data` expone exportación y borrado de datos personales, no sincronización de datasets.
- `dataAnalytics` administra suscripciones/uso/benchmarks; no importa datos externos.
- `assetSyncService` agrega estado interno de portfolio, verticales y sidecars; no es un conector de datos del cliente.
- `oauth.ts` gestiona credenciales de plataforma de Mercado Pago. `carbonProviderCredentials.ts` gestiona claves de registries de carbono por organización. Ninguno es un registro genérico de fuentes.
- `landing-next/src/lib/crmIntegration.ts` puede enviar leads a HubSpot/Salesforce desde el navegador. Es un flujo de leads, no una sincronización de datasets; usa `NEXT_PUBLIC_CRM_API_KEY`, por lo que una credencial configurada queda expuesta al cliente. No copiar este patrón: antes de habilitar ese envío, mover la credencial y la llamada a un endpoint server-side.
- Marketing consume campañas y cola; Content lee publicaciones publicadas; Sports y los otros dashboards consultan sus registros de vertical. No se encontró un catálogo genérico de conectores ni un worker de sincronización de fuentes de clientes.

Por lo tanto, Data Hub no debe reutilizar `data_exports`, `data_analytics_subscriptions`, `asset_inventory` ni `*_items` como tablas de conexión o como staging genérico.

## Matriz de integraciones de las 16 pantallas

| Verticales                                                                                                           | Lo que está conectado                                                | Lo que no representa                                                           |
| -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Real-estate, fintech, energy, logistics, sales, service, agro, manufacturing, legal, hospitality, nonprofit, revenue | CRUD persistido por organización en las tablas `*_items`             | No hay conectores ERP/CRM, data warehouse o APIs sectoriales en ese CRUD       |
| Sports                                                                                                               | CRUD y métricas derivadas de registros de `sports_items`, org-scoped | No importa automáticamente calendarios, tickets ni datos de ligas              |
| Marketing                                                                                                            | Campañas y cola de publicaciones disponibles en la API existente     | Encolar no acredita publicación en redes ni sincronización de analytics de ads |
| Content                                                                                                              | Lectura de publicaciones publicadas del CMS                          | No es un conector de ingestión/sync ni ofrece escritura admin desde ese panel  |
| Data                                                                                                                 | Solicitud de exportación de datos personales                         | No es sincronización, enrichment ni deduplicación de fuentes externas          |

El envío de leads a CRM es una integración distinta de las 16 fuentes de datos de cliente y no cambia esta matriz.

## Contrato de dominio

### Fuente

Una fuente representa una conexión autorizada por una organización a un proveedor o archivo.

- Identidad: `source_id` UUID, `org_id` UUID (alineado con `organization_members.org_id`), `provider_key` estable, etiqueta legible y creador.
- Ciclo de vida: `pending_auth`, `active`, `paused`, `reauth_required`, `error`, `revoked`.
- Autenticación: `oauth2`, `api_key` o `file_upload`; el modo debe ser admitido por el adapter.
- Configuración pública: solo opciones validadas por esquema del provider. Tokens, claves y refresh tokens nunca se guardan en JSON de configuración ni se devuelven al cliente; se guardan cifrados o como referencia a un secret manager.
- Una fuente pertenece a una organización, no al usuario que la creó. Su acceso requiere sesión y membership aceptada/ownership de esa organización.
- Revocar una conexión impide nuevos syncs y borra o invalida la credencial según el contrato del proveedor. No implica borrar datos ya sincronizados ni borrar la cuenta externa.

### Ejecución de sincronización

Cada intento es un `sync_run` auditable e inmutable en cuanto a su identidad:

- Estados: `queued`, `running`, `succeeded`, `partial`, `failed`, `cancelled`.
- Guarda `source_id`, `org_id`, iniciador, motivo (`manual`, `scheduled`, `webhook`), clave de idempotencia, cursor opaco, timestamps, contadores y un `error_code` sanitizado.
- La respuesta a una solicitud de sync es `202 Accepted` con `run_id`; el cliente consulta el estado. Nunca se responde como completado antes de persistir el resultado.
- No se permiten ejecuciones superpuestas para una misma fuente. Reintentos son acotados, respetan `Retry-After` y reutilizan idempotencia.
- El cursor solo avanza después de persistir satisfactoriamente la página correspondiente. Un fallo parcial no se presenta como sync completo.
- La identidad de deduplicación es `(source_id, dataset_key, external_record_id)`. Reprocesar la misma página no duplica filas ni efectos.

### Contrato del adapter

Cada adapter implementado declara una clave estable, capabilities y esquemas de configuración; debe validar credenciales, probar conexión, descubrir datasets permitidos y producir lotes paginados. Cada registro emitido contiene `dataset_key`, `external_record_id`, `source_updated_at` cuando exista y payload validado. El adapter no elige ni amplía la organización de destino.

El adapter no puede hacer escrituras fuera del `org_id` validado por el backend. La persistencia decide la tabla destino mediante un mapping explícito y versionado; no se permite escribir payload arbitrario en tablas de dominio ni ejecutar SQL proporcionado por un proveedor.

### Datos y provenance

- Cada dato derivado debe conservar fuente, identificador externo, instante observado, instante de ingestión y versión del mapping.
- Los campos del proveedor no se sobreescriben con enrichment sin guardar por separado fuente, método y timestamp del enrichment.
- Antes de persistir se declara clasificación (público, interno, confidencial o PII), propósito, base de uso y retención. La retención no se infiere ni se inventa.
- Logs y errores contienen IDs, códigos y conteos; nunca payloads, tokens, datos de menores ni PII.
- V1 no crea un repositorio universal de payloads JSON. Los adapters escriben a destinos aprobados por dominio; cualquier staging genérico requiere contrato separado de acceso, retención, exportación y borrado.

## API propuesta

Base: `/api/v1/data-hub/orgs/:orgId`

| Operación           | Endpoint                       | Resultado                                              |
| ------------------- | ------------------------------ | ------------------------------------------------------ |
| Listar fuentes      | `GET /sources`                 | Fuentes de esa org; secretos excluidos                 |
| Crear fuente        | `POST /sources`                | Validar provider/config y devolver metadata sanitizada |
| Probar conexión     | `POST /sources/:sourceId/test` | Resultado de conexión sin exponer credenciales         |
| Pausar/reanudar     | `PATCH /sources/:sourceId`     | Solo transición permitida del ciclo de vida            |
| Revocar             | `DELETE /sources/:sourceId`    | Revocar y evitar nuevas ejecuciones                    |
| Solicitar sync      | `POST /sources/:sourceId/sync` | `202` + `run_id`                                       |
| Listar ejecuciones  | `GET /sources/:sourceId/runs`  | Historial paginado y org-scoped                        |
| Consultar ejecución | `GET /runs/:runId`             | Estado y contadores de una ejecución de esa org        |

Todas las rutas autentican al usuario y verifican acceso a `orgId` en servidor antes de leer o escribir. El `orgId` enviado por el cliente es un selector, nunca una prueba de autorización. Consultas por `sourceId` o `runId` también deben incluir el scope de organización. La regla debe ser consistente en handler y RLS: membership aceptada, o ownership verificado y representado también en la política; el bypass de RLS de una clave service-role no reemplaza la autorización de la ruta.

## Primera entrega recomendada

1. Implementar primero el contrato de fuente y sync-run, autorización, estado y auditoría; todavía sin providers externos.
2. Primer adapter: importación CSV con preview, mapeo explícito de columnas, validación por fila e idempotencia. Debe escribir solo en destinos de dominio aprobados.
3. Agregar cada integración OAuth/API como adapter separado, con provider, scopes, límites, DPA, campos importados y estrategia de revocación documentados antes de habilitarla.
4. Habilitar recurrencia solo cuando haya worker duradero, límites por organización, reintentos, cancelación, observabilidad y pruebas de recuperación. El contrato no presupone que Redis opcional sea requisito.

## Criterios de aceptación para la implementación

- Pruebas que demuestran aislamiento entre organizaciones y rechazo de memberships no aceptadas.
- Pruebas de idempotencia, cursor, reintento, sync parcial, cancelación y credenciales inválidas/rotadas.
- Ninguna respuesta, log o evento contiene secretos o payload sensible.
- Un sync fallido informa el fallo; no devuelve estado de éxito ni datos inventados.
- Aplicación de migraciones solo después de revisar el esquema objetivo y las políticas RLS; cada tabla expuesta habilita RLS y políticas de ownership/org membership.
