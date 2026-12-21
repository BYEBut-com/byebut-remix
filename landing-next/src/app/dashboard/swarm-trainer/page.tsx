import { redirect } from 'next/navigation';

/**
 * Movido a /admin/internal/swarm-trainer — las herramientas internas
 * del swarm viven consolidadas en el área admin/internal.
 * Este stub preserva links viejos (/dashboard/swarm-trainer).
 */
export default function DashboardSwarmTrainerRedirect() {
  redirect('/admin/internal/swarm-trainer');
}
