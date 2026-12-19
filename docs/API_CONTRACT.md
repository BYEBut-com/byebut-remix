# Contrato API vigente

Este documento reemplaza el snapshot legado de PWA/Flutter fechado el 2026-09-02. Las rutas de ese snapshot no deben usarse como endpoints vigentes.

## Fuentes de verdad

1. Los routers y sus mounts en `server/routes/loader.ts`, `server/index.ts` y `server/routes/`.
2. El spec fuente de operaciones seleccionadas en `server/openapi.ts` y su exportación en [`docs/api/openapi.json`](./api/openapi.json).
3. El resumen heurístico por dominio en [`docs/API_SURFACE.md`](./API_SURFACE.md). No es un inventario ruta-a-ruta ni reemplaza la verificación de autenticación en middleware.

La documentación OpenAPI y Swagger se sirve en `/api/openapi.json`, `/api/docs`, `/api/v1/docs` y `/api-docs`; esas rutas requieren acceso de administrador.

## Flujo público de la home

### Contenido publicado

`GET /api/v1/landing/content?segment=*&locale=es`

- Público; `optionalAuth` no exige sesión.
- Devuelve solo contenido `live`; el contenido específico del segmento prevalece sobre `*`.
- La respuesta contiene `success`, `segment`, `locale`, `sections`, `meta` y `generated_at`.
- La home consume `sections.faq.faqs` cuando está disponible. Tanto el FAQ visible como `FAQPage` JSON-LD usan el mismo validador y la misma respuesta; ambos recurren al FAQ local si no hay contenido live.

### Analítica de navegación

`POST /api/v1/landing/intelligence/track`

- Público; la home no envía `userId`.
- El cliente manda `sessionId` (UUID seudónimo guardado en `sessionStorage`), `section`, `action` y metadatos de interacción; según el evento, incluye ruta, profundidad de scroll, duración, clics o destino.
- `action`: `view`, `scroll`, `click`, `hover`, `form_submit` o `abandon`.
- Responde `200` al registrar el evento, `400` ante un cuerpo inválido y `500` si falla el registro en el servicio.
- El UUID es seudónimo, no una garantía de anonimato. El envío del evento no bloquea la navegación.

La home también lee contenido publicado desde la API. Sus llamadas de red pueden incluir cookies de sesión del navegador; el endpoint de contenido no las requiere para servir secciones públicas.

## Oráculos y predicciones

Las rutas canónicas del ensemble y del Oracle Grid se exponen por Express bajo `/api/v1/predictions`; el secreto de acceso al sidecar permanece del lado del servidor.

| Ruta | Acceso | Comportamiento |
|---|---|---|
| `GET /api/v1/predictions/oracles/status` | JWT | Devuelve registry habilitado, pendientes por oráculo/dominio, estadísticas y último ciclo. |
| `POST /api/v1/predictions/oracles/run` | JWT de admin/super_admin/owner | Ejecuta un ciclo; puede consultar proveedores elegibles y persiste resultados/pending. Respeta cadencia, health gate y límites por oráculo. |
| `POST /api/v1/predictions/ensemble/predict` | JWT | Ejecuta backends registrados; `horizons` es opcional y la respuesta puede declarar `insufficient_evidence`. |
| `GET /api/v1/predictions/ensemble/weights` | JWT | Consulta pesos aprendidos por dominio/backend. |
| `GET /api/v1/predictions/ensemble/drift` | JWT | Consulta métricas de drift del ensemble. |
| `GET /api/v1/predictions/ml/status` | JWT | Consulta modelos y metadatos de entrenamiento registrados. |
| `GET /api/v1/predictions/calibration/latest` | JWT | Consulta el reporte de calibración más reciente y sus referencias de verificación. |

El endpoint manual de ciclo no es una sonda inocua: para comprobar solo conectividad, usar `GET /oracles/status`; reservar `POST /oracles/run` para una corrida operativa autorizada.

## Versionado y alias

La API canónica está bajo `/api/v1`. El mount `/api` conserva un alias de compatibilidad y añade `X-API-Deprecation`, `X-API-Deprecation-Date` y `X-API-Migrate-To` a rutas no versionadas. Los nuevos consumidores deben usar la ruta versionada.


---

## Auditoría de frescura — 2026-12-13 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-09-02
> - Último commit del archivo: 2026-12-08
> - Commits del repo en la ventana de auditoría: 437
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-13T16-49-39Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.


---

## Auditoría de frescura — 2026-12-14 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-09-02
> - Último commit del archivo: 2026-12-08
> - Commits del repo en la ventana de auditoría: 422
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-14T00-03-06Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.


---

## Auditoría de frescura — 2026-12-16 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-09-02
> - Último commit del archivo: 2026-12-14
> - Commits del repo en la ventana de auditoría: 414
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-16T03-04-03Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.


---

## Auditoría de frescura — 2026-12-17 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-09-02
> - Último commit del archivo: 2026-12-16
> - Commits del repo en la ventana de auditoría: 411
> - Reporte completo: `C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-17T00-38-13Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.


---

## Auditoría de frescura — 2026-12-18 (DocFreshnessAgent)

> Generado automáticamente (`apply_addendums`). No reescribe contenido histórico.
>
> - Última fecha declarada en el doc: 2026-09-02
> - Último commit del archivo: 2026-12-17
> - Commits del repo en la ventana de auditoría: 396
> - Reporte completo: `\\?\C:\Users\byebu\Desktop\ByeBut Remix\reports\doc-freshness-2026-12-18T00-09-23Z.json`
>
> Este documento probablemente está desactualizado respecto al código. Revisar y agregar addendum manual con el estado real.
