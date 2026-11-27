/**
 * Módulos comerciales — fuente de verdad de qué features paga cada cuenta.
 *
 * Estado actual (fase 2 de la reorganización de dashboards):
 * todavía NO existe tabla/endpoint de módulos contratados. Este mapping es
 * el default razonable acordado:
 *
 * - `carbon_esg`: visible para cualquier cuenta con suscripción paga
 *   (decisión comercial: "todos los que paguen algo").
 * - `video_studio`: solo admins internos — es un vertical aparte que aún
 *   no se vende como módulo.
 *
 * Cuando exista la fuente real (columna `modules` en accounts/subscriptions
 * o endpoint de entitlements), reemplazar `resolveModules` por la lectura
 * del entitlement sin tocar la navegación ni las páginas: ambas consumen
 * este mismo contrato.
 */

export type ModuleId = 'carbon_esg' | 'video_studio' | 'valuation_internal';

export interface ModuleContext {
  hasActiveSubscription: boolean;
  isInternalAdmin: boolean;
}

export function resolveModules({
  hasActiveSubscription,
  isInternalAdmin,
}: ModuleContext): ReadonlySet<ModuleId> {
  const modules = new Set<ModuleId>();
  if (hasActiveSubscription) modules.add('carbon_esg');
  if (isInternalAdmin) {
    modules.add('video_studio');
    modules.add('valuation_internal');
  }
  return modules;
}

/** Versión client-safe de isInternalIDEUser: solo mira app_metadata.role.
 *  Los admins por INTERNAL_IDE_ADMIN_IDS no están en esa lista env client-side;
 *  siguen teniendo acceso por URL (el gate server-side los deja pasar). */
export function isInternalAdminRole(
  user: { app_metadata?: Record<string, unknown> } | null
): boolean {
  const role = user?.app_metadata?.role;
  return role === 'admin' || role === 'super_admin';
}
