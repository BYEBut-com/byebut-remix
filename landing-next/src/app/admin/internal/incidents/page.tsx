import type { Metadata } from 'next';
import IncidentDashboard from './IncidentDashboard';

export const metadata: Metadata = {
  title: 'Incidentes · Incident Command',
  description:
    'Comando de incidentes interno: correlación de deploys, error rate y timelines de triage.',
};

// Consola interna: el layout de /admin/internal ya aplica checkAdminAccess().
export default function IncidentsPage() {
  return <IncidentDashboard />;
}
