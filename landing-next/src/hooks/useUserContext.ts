import { useState, useEffect } from 'react';
import { contextApi } from '@/lib/api';

export type UserContextType = 
  | 'Family'
  | 'EnterpriseSoftware'
  | 'EnterpriseRemote'
  | 'EnterpriseOffice'
  | 'EnterpriseCallCenter'
  | 'EnterpriseFinancial'
  | 'School'
  | 'Government';

export interface UserContext {
  context_type: UserContextType;
  context_name: string;
  dashboard_config: {
    available_features: string[];
    kpi_categories: string[];
    theme: string;
  };
}

export function useUserContext() {
  const [context, setContext] = useState<UserContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadUserContext();
  }, []);

  const loadUserContext = async () => {
    try {
      // En producción, esto vendría del user profile
      // Por ahora, simulamos leyendo de localStorage o usando un valor por defecto
      const savedContext = localStorage.getItem('user_context_type');
      
      if (savedContext) {
        const response = await contextApi.getDashboardConfig(savedContext);
        setContext({
          context_type: savedContext as UserContextType,
          context_name: getContextName(savedContext as UserContextType),
          dashboard_config: response.data || {
            available_features: [],
            kpi_categories: [],
            theme: 'default',
          },
        });
      } else {
        // Default a Family si no hay contexto guardado
        const response = await contextApi.getDashboardConfig('Family');
        setContext({
          context_type: 'Family',
          context_name: 'Familia',
          dashboard_config: response.data || {
            available_features: [],
            kpi_categories: [],
            theme: 'default',
          },
        });
      }
    } catch (err) {
      setError('Failed to load user context');
      console.error('Error loading user context:', err);
    } finally {
      setLoading(false);
    }
  };

  const setContextType = async (contextType: UserContextType) => {
    try {
      const response = await contextApi.getDashboardConfig(contextType);
      localStorage.setItem('user_context_type', contextType);
      setContext({
        context_type: contextType,
        context_name: getContextName(contextType),
        dashboard_config: response.data || {
          available_features: [],
          kpi_categories: [],
          theme: 'default',
        },
      });
    } catch (err) {
      setError('Failed to set user context');
      console.error('Error setting user context:', err);
    }
  };

  return {
    context,
    loading,
    error,
    setContextType,
    isEnterprise: context?.context_type?.startsWith('Enterprise') || false,
    isFamily: context?.context_type === 'Family',
    isSchool: context?.context_type === 'School',
    isGovernment: context?.context_type === 'Government',
  };
}

function getContextName(contextType: UserContextType): string {
  switch (contextType) {
    case 'Family':
      return 'Familia';
    case 'EnterpriseSoftware':
      return 'Productividad';
    case 'EnterpriseRemote':
      return 'Trabajo Remoto';
    case 'EnterpriseOffice':
      return 'Oficina Corporativa';
    case 'EnterpriseCallCenter':
      return 'Call Center';
    case 'EnterpriseFinancial':
      return 'Financiera/Aseguradora';
    case 'School':
      return 'Escuela';
    case 'Government':
      return 'Gobierno';
    default:
      return 'Desconocido';
  }
}
