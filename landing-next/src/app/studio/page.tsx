import { notFound } from 'next/navigation';
import { checkAdminAccess } from '@/lib/admin-access';
import { StudioHub } from '@/components/studio-hub/StudioHub';

/**
 * /studio — Hub unificado de creación (apps, imagen, video, 3D).
 *
 * Gate: checkAdminAccess() — mismo criterio que /admin/internal y /ide.
 * En dev con loopback pasa automático; en prod requiere admin o
 * ENABLE_INTERNAL_IDE=true. Las subrutas existentes (/studio/3d,
 * /studio/generator, /studio/gallery) mantienen su propio acceso.
 */
export const dynamic = 'force-dynamic';

export default async function StudioPage() {
  const access = await checkAdminAccess();
  if (access !== 'allowed') {
    notFound();
  }
  return <StudioHub />;
}
