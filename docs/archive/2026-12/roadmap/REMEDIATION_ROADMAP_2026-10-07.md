> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Roadmap de remediación verificable

**Corte de auditoría**: 2026-10-07  
**Cobertura**: device-token, heartbeat de dispositivos, Generator, ESG, Predictions y gobernanza del harness. No es una auditoría completa del monorepo.

Este documento organiza hallazgos confirmados contra código, schema, tests y manifests. No convierte documentos históricos en política, no promete “cero deuda” y no asigna fechas futuras sin una dependencia y un responsable confirmados.

## Estado al corte

| Área | Estado | Evidencia / pendiente |
| --- | --- | --- |
| Device-token | **Corregido** | `server/routes/auth.ts` deriva el sujeto de `req.user.id`; override distinto devuelve 403 y se audita. Test de ruta: 2 PASS. Contract y decisión separados. |
| Generator `features` | **Corrección aplicada; integración pendiente** | El handler pasa el array a `pg`; test de ruta: 2 PASS. Falta ejecutar el INSERT contra PostgreSQL aislado. Contract separado, sin tocar schema ni `ACTIVE.md`. |
| Validación Zod | **Corregido** | El conversor usaba `_shape` inexistente en Zod 4 y dejaba vacíos los schemas de body/query/params. Test focalizado: 4 PASS. |
| ESG ownership | **Corregido; integración pendiente** | El claim ya no acepta `user_id` ajeno y usa `req.user.id`; 2 tests PASS. La consulta sigue teniendo drift contra las migraciones versionadas y falta DB aislada. |
| Gobernanza de Kiro | **Corregida parcialmente** | El hook PreToolUse está desactivado; permisos y steering ya no lo describen como enforcement activo. El scanner tiene tests conectados a `claims`, `strict` y `all`. |
| CI simple | **Criterios estáticos satisfechos en el diff local** | YAML válido; lint hace checkout antes de instalar; artifact check usa `.next`, consistente con Next config. No se ejecutó GitHub Actions remoto. |
| Heartbeat de dispositivo | **Corregido con ruta firmada** | Python usa `/api/child-devices/:device_id/heartbeat`; firma actividad opcional dentro de telemetry. Node valida JWT/skew/nonce/Ed25519 y persiste metadata después de validar. 9 tests Python + 15 tests Node PASS. |
| ESG ownership/períodos | **Corregidos; schema pendiente** | El claim cross-user se rechaza; los formatos `YYYY`, `YYYY-MM` y `YYYY-Qn` usan límites UTC correctos. Tests ESG: 9 PASS. El drift de `carbon_logs` frente a migraciones requiere PostgreSQL aislado y decisión de ownership/unidades. |
| Predictions | **Drift de rutas confirmado por composición estática; sin cambio** | El prefijo Express y el scope del sidecar parecen producir una URL distinta de la montada. Falta test del path efectivo y definir cómo reportar fallos de motores sin éxito aparente. |
| Type-check server | **Corregido** | El tipo `ChecksumRequest` preserva `Request['file']`; `npm --prefix server run type-check` termina en PASS. Contract independiente. |

## Lotes y criterios de salida

### Lote 1 - Autorización de device-token: COMPLETADO

Contract: `.harness/trace/contracts/DEVICE_TOKEN_OWNER_BINDING_2026-10-07.md`.

- [x] Reproducir un usuario A solicitando el `user_id` de B.
- [x] Rechazar el override antes de consultar o firmar.
- [x] Verificar emisión propia y rechazo cross-user con tests de ruta.
- [x] Preservar el contract activo del IDE y el schema.

### Lote 1B - Validación Zod 4: COMPLETADO

Contract: `.harness/trace/contracts/VALIDATION_RULES_ZOD4_2026-10-07.md`.

- [x] Cambiar el acceso privado `_shape` por la API pública `.shape`.
- [x] Probar body, query, params y rechazo de campos requeridos.
- [x] Cubrir el defecto sin tocar reglas de negocio de los endpoints.

### Lote 1C - Ownership ESG certificate-claim: COMPLETADO

Contract: `.harness/trace/contracts/ESG_CERTIFICATE_OWNER_BINDING_2026-10-07.md`.

- [x] Rechazar `user_id` distinto del sujeto autenticado antes de consultar.
- [x] Auditar el intento bajo la identidad autenticada.
- [x] Probar rechazo cross-user y flujo de propietario.

### Lote 1D - Parser de períodos ESG: COMPLETADO

Contract: `.harness/trace/contracts/ESG_PERIOD_PARSER_2026-10-07.md`.

- [x] Aceptar año, mes y trimestre en formatos documentados.
- [x] Calcular límites UTC semiabiertos; Q4 cierra en enero del año siguiente.
- [x] Rechazar meses y trimestres fuera de rango con 400 antes de consultar.

### Lote 1E - Tipos de ChecksumRequest: COMPLETADO

Contract: `.harness/trace/contracts/CHECKSUM_REQUEST_TYPES_2026-10-07.md`.

- [x] Preservar el tipo Multer de Express y `Readable` sin incompatibilidad de extensión.
- [x] Type-check de `server` PASS.

### Lote 1F - Heartbeat firmado del agente: COMPLETADO

Contract: `.harness/trace/contracts/DEVICE_HEARTBEAT_SIGNED_ROUTE_2026-10-07.md`.

- [x] Alinear URL y DTO Python con la ruta Ed25519 existente.
- [x] Firmar campos de actividad como parte de telemetry; persistirlos solo después de verificar.
- [x] Mantener compatibilidad con telemetry antigua que contiene solo campos base.
- [x] Validar tests del agente y route handler.

### Lote 2 - Persistencia de Generator: PARCIAL

Contract: `.harness/trace/contracts/GENERATOR_FEATURES_TEXT_ARRAY_2026-10-07.md`.

- [x] Pasar `features` como array JavaScript para el `TEXT[]` vigente.
- [x] Cubrir array no vacío y vacío en test de ruta.
- [ ] Aplicar el DDL relevante en una instancia efímera, sin volumen persistente, e insertar/leer ambos valores.
- [x] Repetir type-check del server después del contract ChecksumRequest: PASS.

**Desbloqueo**: disponer de Docker operativo o PostgreSQL local descartable. No usar Supabase remoto ni el compose del stack completo.

### Lote 3 - Contrato de heartbeat: COMPLETADO

- [x] Especificar un DTO único para solicitud y respuesta, alineado con el agente Python y la ruta realmente montada.
- [x] Verificar firma, timestamp y nonce en la ruta que consume el agente; no asumir que la ruta unificada protege el endpoint nuevo.
- [x] Añadir tests para payload válido/extendido, firma inválida/replay y respuesta de estado/comandos.
- [x] Ejecutar tests del agente y del handler con dependencias aisladas.

### Lote 4 - ESG y ownership/schema: PENDIENTE

- [ ] Definir columna canónica de ownership y unidad de CO₂ en `carbon_logs` a partir de migraciones vigentes y consumidores.
- [x] Rechazar `user_id` del body si no coincide con el sujeto autenticado; cubrir lectura y emisión de certificado (Lote 1C).
- [x] Corregir el parser anual/mensual/trimestral y cubrir límites en un contract separado (Lote 1D).
- [ ] Alinear migración, consulta, DTO y UI; comprobar errores devueltos por persistencia.
- [ ] Verificar cálculo del proof/Merkle, no solo que el campo exista.
- [ ] Aplicar la cadena relevante y probar handlers contra PostgreSQL aislado antes de inferir el estado remoto.

### Lote 5 - Predicciones: PENDIENTE

- [ ] Probar la URL exacta llamada por `predictionsIntegration` y compararla con el path montado en Rust.
- [ ] Añadir test de contrato para cada engine y el path consumido por Generator.
- [ ] Distinguir fallo de engine de análisis válido con confianza cero; no presentar un fallo como análisis completado.
- [ ] Mantener separada la API del panel IDE de la API de predicción del Generator.

### Lote 6 - Documentación y harness: PENDIENTE

- [ ] Mantener `AGENTS.md` como guía portable y adaptadores de plataforma subordinados.
- [ ] Corregir docs vivas solo tras verificar consumidores, rutas y estado actual.
- [ ] Clasificar snapshots fechados y roadmaps incompatibles como históricos cuando se demuestre que no dirigen trabajo activo; no borrarlos por antigüedad.
- [ ] Resolver el selector de contracts para que un contract independiente no requiera sobrescribir `ACTIVE.md` de otra tarea.
- [ ] Revisar CI para que los tests de seguridad/protocolo que se declaren obligatorios estén realmente incluidos.

## Reglas de seguimiento

- Cada lote que cambie código recibe su contract nombrado; no sustituye un `ACTIVE.md` ajeno.
- Los estados `[x]` requieren salida observable de una prueba o comando. “Inspeccionado” no equivale a “validado”.
- Los gaps de ambiente y los errores preexistentes se registran como bloqueos, no como PASS.
- No se levantan servicios que no necesite la aceptación, no se aplican migraciones remotas y no se modifican procesos existentes sin autorización.

## Verificación integrada 2026-10-07

- `npm --prefix server test -- server/middleware/validation.test.ts server/routes/auth.device-token.test.ts server/routes/esg.certificate-claim.test.ts server/routes/generator.features.test.ts`: 17/17 PASS.
- Regresión amplia `npm --prefix server test -- server/routes server/middleware`: 21 archivos y 222 tests PASS.
- `npm --prefix server run type-check`: PASS.
- `npx eslint server/middleware/checksumValidation.ts server/middleware/validation.ts server/routes/auth.ts server/routes/esg.ts server/routes/generator.ts`: PASS.
- Heartbeat firmado: 9 tests Python y 15 tests Node PASS; Pylance syntax check sin errores.
- PostgreSQL aislado: no ejecutado; no hay Docker ni herramientas PostgreSQL locales. No usar una DB remota como sustituto.
- Contract CI activo: YAML parseado; checkout/orden y `.next` verificados localmente. Sin corrida remota ni deploy.
