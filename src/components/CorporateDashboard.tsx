/**
 * CorporateDashboard - DEMO - Datos simulados para propósitos de exhibición
 * 
 * Este componente muestra el dashboard corporativo enterprise.
 * Los datos son simulados para propósitos de exhibición.
 */
import { useState, useEffect, useRef } from 'react';
import { Building2, Loader2, AlertCircle, CheckCircle2, Plus, Sparkles, TrendingUp, Zap, ShieldCheck } from 'lucide-react';
import { useOrganization } from '../hooks/useOrganization';
import { organizationsApi, carbonApi, type Organization, type CarbonCredentials, type CarbonReport } from '../lib/api';

interface CorporateDashboardProps {
  userName?: string;
  companyName?: string;
}

export default function CorporateDashboard({ companyName }: CorporateDashboardProps) {
  const { organizations, loading, error, createOrganization } = useOrganization();
  const [carbonCredentials, setCarbonCredentials] = useState<CarbonCredentials | null>(null);
  const [carbonReport, setCarbonReport] = useState<CarbonReport | null>(null);
  const [showCreateOrgModal, setShowCreateOrgModal] = useState(false);
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgSlug, setNewOrgSlug] = useState('');
  const [isLoaded, setIsLoaded] = useState(false);
  const [hoveredCard, setHoveredCard] = useState<string | null>(null);
  const dashboardRef = useRef<HTMLDivElement>(null);

  // Animate on mount
  useEffect(() => {
    setIsLoaded(true);
  }, []);

  const organization = organizations.length > 0 ? organizations[0] : null;

  // Load carbon data when organization is available
  useEffect(() => {
    if (organization) {
      loadCarbonData();
    }
  }, [organization]);

  const loadCarbonData = async () => {
    try {
      // Fetch carbon credentials
      const credsResponse = await carbonApi.getCredentials();
      if (!credsResponse.error && credsResponse.data?.credentials) {
        setCarbonCredentials(credsResponse.data.credentials);
      }

      // Fetch carbon report
      const reportResponse = await carbonApi.getReport('30d');
      if (!reportResponse.error && reportResponse.data?.report) {
        setCarbonReport(reportResponse.data.report);
      }
    } catch (err) {
      console.error('Failed to load carbon data:', err);
    }
  };

  const handleCreateOrganization = async () => {
    if (!newOrgName.trim()) return;
    
    const result = await createOrganization({
      name: newOrgName.trim(),
      slug: newOrgSlug.trim() || undefined,
    });
    
    if (result) {
      setShowCreateOrgModal(false);
      setNewOrgName('');
      setNewOrgSlug('');
    }
  };

  if (loading) {
    return (
      <div className={`bg-[#0a0a0a] min-h-screen font-sans text-white relative overflow-hidden ${isLoaded ? 'opacity-100' : 'opacity-0'} transition-opacity duration-700`}>
        {/* Animated background gradient */}
        <div className="fixed inset-0 pointer-events-none overflow-hidden">
          <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl animate-pulse" />
          <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }} />
        </div>
        
        <header className="sticky top-0 z-40 bg-[#0a0a0a]/95 backdrop-blur-md border-b border-slate-800 px-6 py-4 relative z-10">
          <div className="max-w-7xl mx-auto">
            <div className="flex items-center gap-3 group cursor-pointer transition-transform hover:scale-105">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-teal-600 to-teal-500 flex items-center justify-center font-black text-white text-base shadow-lg shadow-teal-500/30 group-hover:shadow-teal-500/50 transition-all duration-300">
                <Sparkles className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-white">Panel Corporativo</h1>
                <p className="text-xs text-slate-500 group-hover:text-teal-400 transition-colors">Cargando...</p>
              </div>
            </div>
          </div>
        </header>
        <main className="max-w-7xl mx-auto px-6 py-8 relative z-10">
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 className="w-12 h-12 text-teal-600 animate-spin mx-auto mb-6" />
            <p className="text-slate-400">Cargando datos del panel corporativo...</p>
          </div>
        </main>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`bg-[#0a0a0a] min-h-screen font-sans text-white relative overflow-hidden ${isLoaded ? 'opacity-100' : 'opacity-0'} transition-opacity duration-700`}>
        {/* Animated background gradient */}
        <div className="fixed inset-0 pointer-events-none overflow-hidden">
          <div className="absolute top-0 left-1/4 w-96 h-96 bg-red-500/10 rounded-full blur-3xl animate-pulse" />
          <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-orange-500/10 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }} />
        </div>
        
        <header className="sticky top-0 z-40 bg-[#0a0a0a]/95 backdrop-blur-md border-b border-slate-800 px-6 py-4 relative z-10">
          <div className="max-w-7xl mx-auto">
            <div className="flex items-center gap-3 group cursor-pointer transition-transform hover:scale-105">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-red-600 to-orange-500 flex items-center justify-center font-black text-white text-base shadow-lg shadow-red-500/30 group-hover:shadow-red-500/50 transition-all duration-300">
                <AlertCircle className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-white">Panel Corporativo</h1>
                <p className="text-xs text-slate-500 group-hover:text-red-400 transition-colors">Error</p>
              </div>
            </div>
          </div>
        </header>
        <main className="max-w-7xl mx-auto px-6 py-8 relative z-10">
          <div className="flex flex-col items-center justify-center py-20 text-center animate-fadeInUp">
            <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-6 animate-bounce" />
            <h2 className="text-2xl font-bold text-white mb-3">Error al cargar datos</h2>
            <p className="text-slate-400 max-w-md mb-8">{error}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-medium transition-all hover:scale-105 hover:shadow-lg hover:shadow-teal-500/20"
            >
              Reintentar
            </button>
          </div>
        </main>
      </div>
    );
  }

  // Empty state - no organization
  if (!organization && !loading) {
    return (
      <div className="bg-[#0a0a0a] min-h-screen font-sans text-white">
        <header className="sticky top-0 z-40 bg-[#0a0a0a]/95 backdrop-blur-md border-b border-slate-800 px-6 py-4">
          <div className="max-w-7xl mx-auto">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-teal-600 to-teal-500 flex items-center justify-center font-black text-white text-base">
                B!
              </div>
              <div>
                <h1 className="text-lg font-bold text-white">Panel Corporativo</h1>
                <p className="text-xs text-slate-500">Sin organización</p>
              </div>
            </div>
          </div>
        </header>
        <main className="max-w-7xl mx-auto px-6 py-8">
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <Building2 className="w-16 h-16 text-slate-600 mx-auto mb-6" />
            <h2 className="text-2xl font-bold text-white mb-3">No tiene una organización</h2>
            <p className="text-slate-400 max-w-md mb-8">
              Cree una organización para comenzar a gestionar métricas de bienestar digital, créditos de carbono y reportes ESG.
            </p>
            <button
              onClick={() => setShowCreateOrgModal(true)}
              className="px-6 py-3 bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-medium transition-colors flex items-center gap-2"
            >
              <Plus className="w-5 h-5" />
              Crear Organización
            </button>
          </div>
        </main>

        {/* Create Organization Modal */}
        {showCreateOrgModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-md w-full mx-4">
              <h3 className="text-xl font-bold text-white mb-4">Crear Organización</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1">Nombre de la organización</label>
                  <input
                    type="text"
                    value={newOrgName}
                    onChange={(e) => setNewOrgName(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                    placeholder="Ej: Mi Empresa S.A."
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-1">Slug (opcional)</label>
                  <input
                    type="text"
                    value={newOrgSlug}
                    onChange={(e) => setNewOrgSlug(e.target.value)}
                    className="w-full px-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                    placeholder="mi-empresa"
                  />
                </div>
              </div>
              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setShowCreateOrgModal(false)}
                  className="flex-1 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg font-medium transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleCreateOrganization}
                  disabled={!newOrgName.trim()}
                  className="flex-1 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Crear
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const orgName = organization?.name || companyName || 'Empresa';

  return (
    <div 
      ref={dashboardRef}
      className={`bg-[#0a0a0a] min-h-screen font-sans text-white relative overflow-hidden ${isLoaded ? 'opacity-100' : 'opacity-0'} transition-opacity duration-700`}
    >
      {/* Animated background gradient */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl animate-pulse" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }} />
        <div className="absolute top-1/2 left-1/2 w-64 h-64 bg-purple-500/10 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '2s' }} />
      </div>
      
      <header className="sticky top-0 z-40 bg-[#0a0a0a]/95 backdrop-blur-md border-b border-slate-800 px-6 py-4 relative z-10">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 group cursor-pointer transition-transform hover:scale-105">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-teal-600 to-teal-500 flex items-center justify-center font-black text-white text-base shadow-lg shadow-teal-500/30 group-hover:shadow-teal-500/50 transition-all duration-300">
                <Sparkles className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-white">{orgName}</h1>
                <p className="text-xs text-slate-500 group-hover:text-teal-400 transition-colors">Panel corporativo</p>
              </div>
            </div>
            <div className="flex items-center gap-2 group cursor-pointer">
              <div className="p-2 rounded-xl bg-emerald-900/30 border border-emerald-600/30 group-hover:bg-emerald-900/50 group-hover:border-emerald-600/50 transition-all">
                <CheckCircle2 className="w-5 h-5 text-green-400 group-hover:animate-bounce" />
              </div>
              <span className="text-xs text-green-400 font-medium group-hover:text-green-300 transition-colors">Conectado</span>
            </div>
          </div>
        </div>
      </header>
      
      {/* DEMO Badge */}
      <div className="max-w-7xl mx-auto px-6 py-4 relative z-10">
        <div className="bg-slate-900 border-2 border-slate-700 rounded-2xl p-4 flex items-center justify-center gap-3">
          <div className="px-3 py-1 bg-rose-600 text-white text-xs font-bold rounded-full uppercase tracking-wider">
            DEMO
          </div>
          <p className="text-sm text-slate-300">
            Versión demostrativa - Los datos enterprise son simulados para propósitos de exhibición
          </p>
        </div>
      </div>
      
      <main className="max-w-7xl mx-auto px-6 py-8 relative z-10">

        {/* Organization Info */}
        <div className="mb-8 p-6 bg-slate-900/50 border border-slate-800 rounded-xl animate-fadeInUp relative overflow-hidden group hover:border-teal-600/50 transition-all hover:shadow-xl hover:shadow-teal-500/10">
          {/* Shimmer effect on hover */}
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-teal-500/5 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
          
          <div className="relative z-10">
            <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-teal-400" />
              Información de la Organización
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="group/item cursor-pointer">
                <p className="text-xs text-slate-500 mb-1 group-hover/item:text-teal-400 transition-colors">Industria</p>
                <p className="text-sm font-medium text-white capitalize group-hover/item:text-teal-300 transition-colors">{organization?.industry || 'N/A'}</p>
              </div>
              <div className="group/item cursor-pointer">
                <p className="text-xs text-slate-500 mb-1 group-hover/item:text-teal-400 transition-colors">Tamaño</p>
                <p className="text-sm font-medium text-white group-hover/item:text-teal-300 transition-colors">{organization?.size || 0} empleados</p>
              </div>
              <div className="group/item cursor-pointer">
                <p className="text-xs text-slate-500 mb-1 group-hover/item:text-teal-400 transition-colors">País</p>
                <p className="text-sm font-medium text-white uppercase group-hover/item:text-teal-300 transition-colors">{organization?.country || 'N/A'}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Carbon Credentials */}
        {carbonCredentials && (
          <div className="mb-8 p-6 bg-gradient-to-br from-green-900/20 to-emerald-900/20 border border-green-800/30 rounded-xl animate-fadeInUp animate-delay-100 relative overflow-hidden group hover:shadow-xl hover:shadow-green-500/10 transition-all">
            {/* Shimmer effect on hover */}
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-green-500/10 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
            
            <div className="relative z-10">
              <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-green-400 animate-pulse" />
                Créditos de Carbono
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="group/item cursor-pointer p-3 rounded-lg hover:bg-green-900/20 transition-all">
                  <p className="text-xs text-slate-400 mb-1 group-hover/item:text-green-400 transition-colors">Créditos Totales</p>
                  <p className="text-2xl font-bold text-green-400 group-hover/item:scale-110 transition-transform">{carbonCredentials.total_credits}</p>
                </div>
                <div className="group/item cursor-pointer p-3 rounded-lg hover:bg-emerald-900/20 transition-all">
                  <p className="text-xs text-slate-400 mb-1 group-hover/item:text-emerald-400 transition-colors">Disponibles</p>
                  <p className="text-2xl font-bold text-emerald-400 group-hover/item:scale-110 transition-transform">{carbonCredentials.available_credits}</p>
                </div>
                <div className="group/item cursor-pointer p-3 rounded-lg hover:bg-blue-900/20 transition-all">
                  <p className="text-xs text-slate-400 mb-1 group-hover/item:text-blue-400 transition-colors">Verificados</p>
                  <p className="text-2xl font-bold text-blue-400 group-hover/item:scale-110 transition-transform">{carbonCredentials.verified_credits}</p>
                </div>
                <div className="group/item cursor-pointer p-3 rounded-lg hover:bg-teal-900/20 transition-all">
                  <p className="text-xs text-slate-400 mb-1 group-hover/item:text-teal-400 transition-colors">CO2 Evitado (kg)</p>
                  <p className="text-2xl font-bold text-teal-400 group-hover/item:scale-110 transition-transform">{carbonCredentials.co2_avoided_kg.toFixed(1)}</p>
                </div>
              </div>
              <div className="mt-4 pt-4 border-t border-green-800/30">
                <p className="text-xs text-slate-400 mb-1">Nivel de Certificación</p>
                <p className="text-sm font-medium text-white capitalize flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-green-400" />
                  {carbonCredentials.certification_level}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Carbon Report */}
        {carbonReport && (
          <div className="mb-8 p-6 bg-slate-900/50 border border-slate-800 rounded-xl animate-fadeInUp animate-delay-200 relative overflow-hidden group hover:border-teal-600/50 transition-all hover:shadow-xl hover:shadow-teal-500/10">
            {/* Shimmer effect on hover */}
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-teal-500/5 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
            
            <div className="relative z-10">
              <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                <Zap className="w-5 h-5 text-orange-400 animate-pulse" />
                Reporte de Impacto (Últimos 30 días)
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="group/item cursor-pointer p-3 rounded-lg hover:bg-orange-900/20 transition-all">
                  <p className="text-xs text-slate-500 mb-1 group-hover/item:text-orange-400 transition-colors">Créditos Ganados</p>
                  <p className="text-xl font-bold text-orange-400 group-hover/item:scale-110 transition-transform">{carbonReport.period_stats.credits_earned}</p>
                </div>
                <div className="group/item cursor-pointer p-3 rounded-lg hover:bg-teal-900/20 transition-all">
                  <p className="text-xs text-slate-500 mb-1 group-hover/item:text-teal-400 transition-colors">CO2 Evitado (kg)</p>
                  <p className="text-xl font-bold text-teal-400 group-hover/item:scale-110 transition-transform">{carbonReport.period_stats.co2_avoided_kg.toFixed(1)}</p>
                </div>
                <div className="group/item cursor-pointer p-3 rounded-lg hover:bg-blue-900/20 transition-all">
                  <p className="text-xs text-slate-500 mb-1 group-hover/item:text-blue-400 transition-colors">Transacciones</p>
                  <p className="text-xl font-bold text-blue-400 group-hover/item:scale-110 transition-transform">{carbonReport.period_stats.transaction_count}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Empty State if no carbon data */}
        {!carbonCredentials && !carbonReport && (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Building2 className="w-12 h-12 text-slate-600 mx-auto mb-4" />
            <h3 className="text-lg font-bold text-white mb-2">Sin datos de carbono</h3>
            <p className="text-slate-400 max-w-md">
              Configure su organización para ver datos reales
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
