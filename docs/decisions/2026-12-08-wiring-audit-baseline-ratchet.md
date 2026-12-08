# Decisión propuesta — Baseline ratchet del wiring-audit

**Fecha**: 2026-12-08 · **Estado**: propuesta — decisión final del humano
**Alcance**: `scripts/wiring-contract/baseline.json` + gate en audit/CI

## Contexto

`scripts/wiring-contract/baseline.json` (2026-11-18) mide la salud del wiring: 2.231 rutas Express, 1.943 sin llamada desde frontend, 7.307 órfanos Rust, 267 env vars faltantes, 17 dead-file candidates. La auditoría ya detectó y arregló 3 bugs de falso positivo (2026-12-02) y la deuda real **bajó** (uncalled 3073→1634), pero el gate sigue en FAIL por ruido (`rust_orphans` +447, `env_vars` +14, `dead_files` +8).

**Problema**: no hay regla de no-regresión. Cualquier sesión puede empeorar el wiring y nadie se entera hasta la próxima auditoría manual.

## Opciones evaluadas

**A) Baseline estático congelado**: comparar contra el baseline.json actual y fallar si empeora cualquier métrica. Problema: métricas ruidosas (`rust_orphans` incluye falsos positivos) generarían fails crónicos → el gate se desactivaría por fastidio.

**B) Ratchet por métricas estables (recomendado)**: congelar solo las métricas que son señal limpia, ignorar las ruidosas hasta depurarlas.

**C) Ratchet total con tolerancia**: permitir +X% de ruido por métrica. Más simple pero consagra la deuda.

## Propuesta B — qué congelar y cómo

**Métricas que SÍ van al ratchet** (señal limpia, accionable):
- `express_routes_uncalled_by_frontend` — rutas backend que nadie llama (hoy ~1.634 post-fix; baseline viejo dice 1.943 — hay que regenerar baseline primero)
- `frontend_calls_missing_backend` — frontend llamando endpoints inexistentes (hoy **0** — este es el ratchet más importante: nunca puede subir de 0)
- `dead_file_candidates` — archivos muertos en repo

**Métricas que quedan FUERA hasta depurar falsos positivos**:
- `rust_orphans_total` / `rust_dead_*` — detector ruidoso (+447 de ruido documentado)
- `env_vars_missing/default_only` — 267/265, mezcla reales con opcionales

**Regla**:
1. Regenerar `baseline.json` con el detector ya arreglado (`--update` ahora es defendible — la deuda real bajó).
2. En `session:check` o un check semanal: correr audit-wiring y **falla solo si** `frontend_calls_missing_backend > 0` o `express_routes_uncalled` sube más de +2% vs baseline o `dead_file_candidates` sube.
3. `--update` del baseline solo permitido con justificación en el commit (bajar deuda es válido; subir requiere explicación).

## Pasos si se aprueba

1. `node scripts/wiring-contract/audit-wiring.mjs --update` (regenera baseline limpio).
2. Agregar check `wiring:ratchet` en `package.json` + integrarlo a `session:check` (warn, no fail, por 2 semanas) → después fail.
3. Documentar la regla en `docs/KEEP_HONEST.md` o AGENTS.md §verificación.

## Riesgos

- Bajo: es un gate de medición, no toca producto. El único costo es disciplina de regenerar baseline con motivo.
