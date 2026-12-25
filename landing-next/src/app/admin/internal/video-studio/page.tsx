import NeuralStudioSovereign from '@/components/video/NeuralStudioSovereign';

/**
 * Video Studio es un vertical interno por ahora (ver src/lib/modules.ts):
 * solo admins internos (misma regla que /admin/internal y /ide).
 * Clientes → 404, la ruta no se anuncia.
 *
 * El layout de /admin/internal ya aplica checkAdminAccess() — repetirlo acá
 * mete una API dinámica (cookies/headers) en un segmento prerenderizado
 * estático y rompe el render con DYNAMIC_SERVER_USAGE (React #441 / 503).
 */
export default function DashboardVideoStudioPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <NeuralStudioSovereign />
    </div>
  );
}
