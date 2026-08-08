import { useEffect, useState } from 'react';
import FamilyDashboard from './FamilyDashboard';
import SchoolAdminDashboard from './school/SchoolAdminDashboard';
import { Loader2 } from 'lucide-react';

type UserObjective = 'family' | 'personal' | 'school' | 'enterprise' | null;

export default function ObjectiveDashboard() {
  const [objective, setObjective] = useState<UserObjective>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Leer objetivo del usuario desde localStorage
    const savedObjective = localStorage.getItem('userObjective') as UserObjective;
    setObjective(savedObjective || 'family'); // Default a family si no hay objetivo
    setLoading(false);
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
      </div>
    );
  }

  // Adaptar dashboard según objetivo
  switch (objective) {
    case 'school':
      // Para escuelas, mostrar dashboard escolar (si existe) o adaptar familiar
      return <SchoolAdminDashboard />;
    
    case 'enterprise':
      // Para empresas, mostrar dashboard corporativo (si existe) o adaptar familiar
      // Por ahora, usar FamilyDashboard con features específicas ocultas
      return (
        <div className="p-4">
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6">
            <p className="text-sm text-amber-800">
              <strong>Dashboard Corporativo</strong> - En desarrollo. Mostrando dashboard familiar adaptado.
            </p>
          </div>
          <FamilyDashboard userName="Usuario Corporativo" />
        </div>
      );
    
    case 'personal':
      // Para uso personal, mostrar dashboard familiar sin features de control parental
      return (
        <div className="p-4">
          <FamilyDashboard userName="Usuario Personal" showParentalControls={false} />
        </div>
      );
    
    case 'family':
    default:
      // Para familias, mostrar dashboard familiar completo
      return <FamilyDashboard userName="María" />;
  }
}
