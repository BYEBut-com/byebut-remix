# Decision Log: Ownership de ESG certificate-claim

**Fecha**: 2026-10-07
**Estado**: Implementado y verificado con tests de ruta mockeados.
**Contract**: `ESG_CERTIFICATE_OWNER_BINDING_2026-10-07.md`

## Contexto

La ruta permitía que el body seleccionara `user_id` para consultar CO₂ y emitir un certificado mediante el cliente Supabase admin. Con Zod corregido y período mensual válido, la prueba reprodujo un 201 para usuario B solicitado por usuario A.

## Decisión

Derivar el sujeto de `req.user.id`. Si el body contiene otro `user_id`, auditar bajo el usuario autenticado y devolver 403 antes de cualquier consulta o inserción.

## Evidencia y límites

- Reproducción anterior al fix: A envía `user_id: B`, el handler devuelve 201.
- Después del fix: 2 tests PASS, incluyendo que el flujo propio consulta e inserta con A.
- Supabase está mockeado; no se consultó remoto ni se verificó la cadena de migraciones.
- El schema `carbon_logs` y el parser `YYYY-Qn` permanecen como tareas independientes.
