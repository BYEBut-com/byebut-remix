# Decisión — cierre parcial de auditoría de integridad Wave 2

**Fecha:** 2026-10-27  
**Estado:** parcial; no equivale a aprobación de la capacidad familiar.

## Decisión

Cerrar la investigación y reportar los hallazgos pendientes, sin ampliar cambios de producto. Se preserva el único fix comprobado del manifest PWA. No se toca la integración PostHog server-side ni `/conversion`; esa línea queda en el alcance paralelo del usuario.

## Evidencia

- `landing-next/src/test/manifest-routes.test.ts`: 12/12 pruebas pasaron al apuntar el shortcut a `/dashboard/devices`.
- `landing-next/src/test/family-integrity.test.ts`: 3 fallos confirman ausencia de rewrite Express para `/api/v1/child-profiles`, consumer usando el path legacy, y falta de estado visible de error en fallos de API.
- El cierre de auditoría no valida build, lint, servicios remotos ni migraciones remotas.

## Límites

No se modificaron auth, schema, RLS ni endpoints del backend. Los PUT/DELETE familiares que usan `supabaseAdmin` y filtran solo por `id` requieren ownership explícito; queda bloqueado para una decisión/cambio de autorización separado. No se editan los archivos de analytics indicados por el usuario.
