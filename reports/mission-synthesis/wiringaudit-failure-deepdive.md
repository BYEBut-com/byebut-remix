# Mission synthesis: wiringaudit-failure-deepdive

> Generado por InsightsAgent (PanelRagAgent mode=llm) vía context_from_results — swarm autónomo.
> Task: 22d90255-2792-45c7-bda4-92048bffa179 — 2026-12-02T02:50:55.602Z

---

Basado en la inspección del repositorio y el contexto canónico de ByeBut Remix para el agente **`WiringAuditAgent`** (`rust-autonomous-sidecar/src/subagents/wiring_audit_agent.rs` y `server/routes/wiringAudit.ts`), aquí tenés el análisis técnico de causa raíz y la propuesta de remediación.

---

### 1. Análisis de Causa Raíz del ~20% de Fallos

Descartando el problema de autenticación dual (ya resuelto mediante el header `x-sidecar-key == SIDECAR_API_KEY`), las hipótesis de fallo en el margen restante se originan en los siguientes vectores identificados en código y contratos:

1. **Ausencia o asincronía en la generación del reporte previo (`reports/wiring-audit-*.json`)**:
   - El script de contrato (`scripts/wiring-contract/build-contract.mjs`) y el propio `WiringAuditAgent` esperan encontrar archivos de reporte estáticos bajo la carpeta `reports/`.
   - Si el sidecar intenta ejecutar la auditoría y el script subyacente (`audit-wiring.mjs`) no termina dentro del timeout establecido o el archivo no se genera con el schema JSON exacto esperado por el parser de Rust, el agente retorna un fallo de parseo o un resultado nulo.

2. **Tipado estricto y desajuste de Tasks (`task_type`)**:
   - El swarm delega tareas basándose en el registro de routing (`wiring`, `wiring_audit`, `wiring-contract`). Si una tarea ingresa con variaciones semánticas que no matchean exactamente con los patrones esperados por el dispatcher en `subagents/mod.rs`, el agente recibe payloads con estructuras vacías o campos faltantes (`gaps`, `critical`, etc.), rompiendo la deserialización en Rust.

3. **Secciones faltantes en el JSON de salida**:
   - El parser de `WiringAuditAgent` asume la presencia de claves fijas (`services`, `routes`, `gaps`). Si la auditoría parcial de Node.js falla al inspeccionar alguna ruta de Express o Next.js (por ejemplo, rutas con sintaxis dinámica no contempladas), el JSON se emite incompleto y el sidecar rechaza el payload.

---

### 2. Evidencia del Código

- **Ruta Express de soporte**: `server/routes/wiringAudit.ts` valida la clave de servicio pero depende de la salud del proceso Node/Rust subyacente.
- **Implementación en Rust**: `rust-autonomous-sidecar/src/subagents/wiring_audit_agent.rs` procesa la lectura de archivos de reporte. Ante un error de I/O o estructura JSON inválida, no realiza un _fallback_ seguro, sino que propaga el error de ejecución del subagente.

---

### 3. Fix Concreto Propuesto

Para llevar la tasa de éxito del agente al umbral óptimo (>95%):

1. **Robustecer el parser en Rust (`wiring_audit_agent.rs`)**:
   - Implementar deserialización tolerante a fallos (`serde` con campos opcionales o valores por defecto) para evitar que la falta de una sección menor rompa toda la auditoría.
2. **Fallback automático**:
   - Si el archivo `reports/wiring-audit-*.json` no existe o está corrupto, hacer que el agente dispare una ejecución síncrona de emergencia del script de auditoría o devuelva un estado degradado controlado en lugar de un fallo craso (`success = false`).
3. **Ampliación de aliases de ruteo**:
   - Registrar variantes adicionales en `subagents/mod.rs` para capturar tareas mal tipadas relacionadas con wiring.

### Esfuerzo Estimado

- **Complejidad**: Baja / Media.
- **Tiempo de implementación**: ~2 a 3 horas de desarrollo y pruebas unitarias en el sidecar de Rust.
