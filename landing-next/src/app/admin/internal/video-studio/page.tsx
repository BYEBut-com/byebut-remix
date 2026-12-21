import { notFound } from 'next/navigation';
import { checkAdminAccess } from '@/lib/admin-access';
import NeuralStudioSovereign from '@/components/video/NeuralStudioSovereign';

/**
 * Video Studio es un vertical interno por ahora (ver src/lib/modules.ts):
 * solo admins internos (misma regla que /admin/internal y /ide).
 * Clientes → 404, la ruta no se anuncia.
 */
export default async function DashboardVideoStudioPage() {
  const access = await checkAdminAccess();
  if (access !== 'allowed') notFound();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <NeuralStudioSovereign />
    </div>
  );
}
