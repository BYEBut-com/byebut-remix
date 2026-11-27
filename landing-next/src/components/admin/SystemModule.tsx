'use client';

/**
 * System Module — centro de control del sistema embebido en /admin.
 * Mismo componente que /dashboard/system (coexistencia): SystemControlCenter.
 * El acceso ya fue verificado por /api/admin/access en la página padre.
 */

import { SystemControlCenter } from '@/components/dashboard/SystemControlCenter';

export function SystemModule() {
  return <SystemControlCenter isAdmin />;
}
