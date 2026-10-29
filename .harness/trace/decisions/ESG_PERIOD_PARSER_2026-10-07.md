# Decision Log: Parser de períodos ESG

**Fecha**: 2026-10-07
**Estado**: Implementado y verificado con tests focalizados.
**Contract**: `ESG_PERIOD_PARSER_2026-10-07.md`

## Contexto

El handler documentaba `YYYY-Qn`, `YYYY-MM` y `YYYY`, pero la expresión regular rechazaba los formatos trimestrales, permitía meses fuera de rango que acababan en 500 y la regla de validación rechazaba años de cuatro dígitos. Además, el cálculo de Q4 construía un mes 13.

## Decisión

Validar explícitamente `Q1..Q4`, `01..12` y año de cuatro dígitos. Calcular inicio y fin en UTC con intervalos semiabiertos `[inicio, fin)`, avanzando por índice de mes para cerrar Q4 en enero del año siguiente.

## Evidencia y límites

- Antes del fix: tests de Q3/Q4 devolvían 400; mes 13 devolvía 500; año simple era rechazado.
- Después: 9 tests PASS para todos los formatos, límites y ownership.
- ESLint focalizado PASS.
- No se validó la consulta contra el schema real de `carbon_logs`; ese drift sigue pendiente de PostgreSQL aislado.
