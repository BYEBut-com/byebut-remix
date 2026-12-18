# IP Registration — Anti-Hallucination Code Verification Pipeline (BEC P0)

**Date**: 2026-12-18
**Status**: TRADE SECRET — PATENT PENDING (draft para revisión de abogado)
**Confidencialidad**: No divulgar antes de filing.

## Resumen de la innovación

Pipeline de generación de código por agentes que **verifica estructuralmente el output antes de aceptarlo**, atacando la alucinación de dependencias/imports — el modo de falla dominante de LLMs en codegen.

Componentes (commits `e9e53cc4`, `10e2a477`, `f5239d54`, `ea545161`, `5465b51d`):

1. **Import Manifest** (`import_manifest.rs`): resolución del manifiesto de dependencias real del workspace objetivo (package.json + tsconfig paths + Cargo.toml) e inyección como restricción en el prompt del modelo generador.
2. **Verifier nivel 3 — resolución de imports** (`codegen_verifier.rs::unresolved_imports_for`): post-write, valida cada `import`/`require`/`import()` JS-TS y `use` Rust contra deps declaradas, `node_modules`, paths relativos en disco y aliases configurados.
3. **Verifier nivel 4 — typecheck real por proyecto** (`project_typecheck_errors`): agrupa archivos escritos por `tsconfig.json` más cercano y corre `tsc --noEmit` acotado, reportando solo diagnósticos de los archivos generados.
4. **Repair estructurado** (`goal_pipeline.rs`): `repair_errors` JSON `{round, failed_indexes, errors[{step_index,agent,error}]}` — el retry regenera contenido (no reintento determinista) con el error concreto; contenido stale se strippea y el oráculo re-resuelve.
5. **Métrica de hallucination rate**: JSONL por verify run (`codegen_verify_metrics.jsonl`) con denominador — baseline A/B medible.

## Por qué es potencialmente patentable

- La combinación manifest→prompt→post-write verification→structured repair→metric es un **loop cerrado de verificación de codegen** no trivialmente obvio.
- Prior art relevante: sistemas de verificación de LLM (self-consistency, verifier models) NO cubren la resolución estructural de imports contra manifiestos de workspace reales ni el typecheck acotado por proyecto como gate de aceptación.
- Campo CPC sugerido: G06F 8/30 (verificación de programas), G06F 8/70 (software testing), G06N 3/00 / G06N 5/02 (ML + agentes).

## Evidencia deReduction empírica

- Fixture tests: detecta paquete inexistente, path fantasma, alias no configurado, crate inexistente (12/12 tests verdes).
- Motivación medida: 0/11 patches aprobados pre-fix por alucinaciones de imports (auditoría 2026-12-17).

## Pendiente para filing

- [ ] Claim draft formal (abogado).
- [ ] Fecha de primera divulgación pública.
- [ ] Redacción de reivindicaciones sobre: método de verificación post-write + inyección de manifiesto + repair dirigido por error estructurado.
