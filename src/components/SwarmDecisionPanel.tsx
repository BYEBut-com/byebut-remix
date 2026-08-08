/**
 * SwarmDecisionPanel — Re-export de compatibilidad
 *
 * El componente real vive en `./archived/SwarmDecisionPanel`.
 * Este archivo existe para mantener compatibilidad con:
 *   - Tests unitarios que importan desde `../components/SwarmDecisionPanel`
 *   - Referencias legacy en vitest.config.ts y documentación
 *
 * No eliminar este archivo sin actualizar primero:
 *   - src/test/familyLoop.test.tsx
 *   - vitest.config.ts (coverage include)
 */
export { default } from './archived/SwarmDecisionPanel';
export type { } from './archived/SwarmDecisionPanel';
