# Decision Log: Conversión de reglas compatible con Zod 4

**Fecha**: 2026-10-07
**Estado**: Implementado y verificado con tests focalizados.
**Contract**: `VALIDATION_RULES_ZOD4_2026-10-07.md`

## Contexto

`rulesToZodSchema` accedía a `_shape`, una propiedad privada/ausente en Zod 4.4.3. Los schemas combinados quedaban vacíos: el middleware aceptaba body incompleto y descartaba campos válidos. El helper sirve a body, query y params.

## Decisión

Combinar reglas usando `ZodObject.shape`, API pública de Zod 4. Mantener intactas las reglas y el comportamiento de `validateBody`, `validateQuery` y `validateParams`.

## Evidencia

- Antes: 2 tests fallaron; body válido terminaba como `{}` y body requerido incompleto respondía 200.
- Después: 4 tests PASS para body, query, params y error 400 de campos requeridos.
- No se ejecutó la suite completa del backend ni se cambió la configuración de Zod.
