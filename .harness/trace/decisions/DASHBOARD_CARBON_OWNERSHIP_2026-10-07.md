# Decision — Dashboard Carbon account ownership

**Fecha**: 2026-10-07  
**Contract**: [DASHBOARD_CARBON_OWNERSHIP_2026-10-07.md](../contracts/DASHBOARD_CARBON_OWNERSHIP_2026-10-07.md)  
**Estado**: COMPLETE_WITH_BLOCKERS

## Decisión

Se añadió una comprobación local de membership antes de los handlers de `dashboard-config`. El account ID autorizado se toma del query para GET y del body para PUT, evitando autorizar un ID distinto al que el handler consume. Se mantuvo el endpoint Rust `CarbonUpdate` sin cambios de protocolo; el widget vuelve a consultar el agregado autenticado al recibirlo.

La consulta Carbon usa `carbon_stats.total_co2_saved_kg`, columna definida por la migración vigente. Los errores de esas dos lecturas responden 500 explícito en lugar de convertirse silenciosamente en cero.

## Evidencia y validación

- Las pruebas focalizadas cubren 403 de GET config, GET stats y PUT widgets; discrepancia entre query/body en PUT; y DTO semanal/mensual desde `total_co2_saved_kg`: 5 PASS.
- Tests del widget para endpoint, Bearer JWT, refresh al recibir `CarbonUpdate` y respuesta fallida sin ceros ficticios: 2 PASS.
- Type-check landing, ESLint focalizado y diagnósticos de los archivos del slice: PASS.
- Type-check global server bloqueado por TS2430 en `server/middleware/checksumValidation.ts`, fuera del alcance.
- `cargo check --bin byebut-sidecar`: PASS con wrapper serial. El test de ruta en `--bin` ejecutó 0 tests; el test correcto `--lib` no compila por dos errores en `cicd_prediction_agent.rs`, archivo modificado que corresponde a otro contract activo.

## Pendientes / bloqueos

- Los endpoints `/api/co2` están montados sin autenticación en el `App`; el bind de producción usa `0.0.0.0`. `batch_process` acepta `organization_id` y eventos del cliente sin validar ownership; `calculate_esg_metrics` suma el mapa global de ahorros sin filtrar por organización. No se eligió una frontera de autorización (gateway privado vs JWT y membership por organización) ni se cambió el contrato del sidecar.
- `cargo audit` encontró 10 advisories y 14 warnings en 847 dependencias bloqueadas. `lopdf 0.32.0` tiene advisory high de stack overflow; `pdf_extract::extract_text` lo llama en `byebut_notebook/sources.rs`, pero no se encontró caller desde una ruta/runtime. No se actualizó ninguna dependencia. `cargo-outdated` y Gitleaks no están instalados.
- `NoOpEnforcement` solo aparece bajo `rust-sidecar/agent`, un árbol sin manifest/bin registrado; su `core::run` tampoco llama `apply_policy`. No se demostró que sea runtime.
- Predictions card/list/stats e IDE completo, además de marketplace, onboarding, finance, privacy, public y migrations restantes, no quedaron auditados exhaustivamente.

La ola termina para el Dashboard Carbon corregido; la auditoría global permanece abierta.