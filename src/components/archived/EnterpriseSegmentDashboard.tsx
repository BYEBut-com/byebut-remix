import { useState, useEffect } from 'react';
import { AppSegmentType, EnterpriseBrandClient, CorporateQuickStartConfig } from '../types';
import { Language, translations } from '../data/i18n';
import { organizationsApi, enterpriseMetricsApi, type Organization } from '../lib/api';
import { Building2, Activity, ShieldAlert, Award, Play, CheckCircle2, HeartPulse, Landmark, Briefcase, Zap, Sparkles, Download, FileText, Sliders, Globe2, ShieldCheck, Leaf, Star, AlertCircle } from 'lucide-react';
import confetti from 'canvas-confetti';
import EnterpriseReportModal from './EnterpriseReportModal';
import CorporateQuickStartWizard from './CorporateQuickStartWizard';
import WellbeingMetricsModule from './WellbeingMetricsModule';
import SentimentPulse from './SentimentPulse';
import PredictiveBurnoutRiskPanel from './PredictiveBurnoutRiskPanel';
import SSOConfigurationModule from './SSOConfigurationModule';
import LocaleComplianceConfig from './LocaleComplianceConfig';
import EnterpriseRoleManagement from './EnterpriseRoleManagement';
import EnterpriseAlertCenterWidget from './EnterpriseAlertCenterWidget';
import GlobalComplianceHeatmap from './GlobalComplianceHeatmap';
import GuidedSetupTourOverlay from './GuidedSetupTourOverlay';
import EnterpriseSlaUptimeMonitor from './EnterpriseSlaUptimeMonitor';
import SubOrganizationManager from './SubOrganizationManager';
import BenchmarkingInsights from './BenchmarkingInsights';
import PrivacyComplianceDashboard from './PrivacyComplianceDashboard';
import IncidentResponseProtocol from './IncidentResponseProtocol';
import CarbonFootprintImpactModule from './CarbonFootprintImpactModule';
import CarbonImpactTracker from './CarbonImpactTracker';
import EnvironmentalImpactPanel from './EnvironmentalImpactPanel';
import EsgSustainabilityReportsModule from './EsgSustainabilityReportsModule';
import CarbonSavingsAlert from './CarbonSavingsAlert';
import EsgCertificationWorkflow from './EsgCertificationWorkflow';
import InstitutionalPolicyGenerator from './InstitutionalPolicyGenerator';
import EsgComplianceExporter from './EsgComplianceExporter';
import CarbonNeutralityProgress from './CarbonNeutralityProgress';
import GlobalImpactForecast from './GlobalImpactForecast';

interface EnterpriseSegmentDashboardProps {
  currentLang: Language;
  onOpenCheckoutWithSegment?: (segment: AppSegmentType) => void;
}

export default function EnterpriseSegmentDashboard({
  currentLang,
  onOpenCheckoutWithSegment
}: EnterpriseSegmentDashboardProps) {
  const t = translations[currentLang].segments;

  // Selected Segment View
  const [activeSegment, setActiveSegment] = useState<AppSegmentType>('enterprise');
  const [dashboardTab, setDashboardTab] = useState<'overview' | 'tokenomics' | 'esg' | 'compliance'>('overview');

  // Development banner state
  const [dismissedDevBanner, setDismissedDevBanner] = useState(false);

  // Modal states
  const [isReportModalOpen, setIsReportModalOpen] = useState<boolean>(false);
  const [isQuickStartOpen, setIsQuickStartOpen] = useState<boolean>(false);

  // Loading and error states
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Enterprise clients from real API
  const [enterpriseClients, setEnterpriseClients] = useState<EnterpriseBrandClient[]>([]);

  // Load real organizations from API
  useEffect(() => {
    loadOrganizations();
  }, []);

  const loadOrganizations = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await organizationsApi.list();
      
      if (response.error) {
        setError(response.error);
        return;
      }

      if (response.data?.organizations) {
        // Map API organizations to EnterpriseBrandClient format with real metrics
        const mappedClients: EnterpriseBrandClient[] = await Promise.all(
          response.data.organizations.map(async (org: Organization) => {
            // Load real metrics for each organization
            let activeFocusHours = 0;
            let burnoutReductionRate = 0;
            let ergonomicPausasCompleted = 0;
            let complianceIndex = 100;

            try {
              const [wellbeingRes, burnoutRes, complianceRes] = await Promise.all([
                enterpriseMetricsApi.getWellbeing(org.id),
                enterpriseMetricsApi.getBurnoutRisk(org.id),
                enterpriseMetricsApi.getCompliance(org.id),
              ]);

              if (!wellbeingRes.error && wellbeingRes.data) {
                activeFocusHours = wellbeingRes.data.activeFocusHours;
                ergonomicPausasCompleted = wellbeingRes.data.ergonomicPausasCompleted;
              }

              if (!burnoutRes.error && burnoutRes.data) {
                burnoutReductionRate = burnoutRes.data.burnoutRisk < 50 ? 15 : 5; // Simplified calculation
              }

              if (!complianceRes.error && complianceRes.data) {
                complianceIndex = complianceRes.data.complianceIndex;
              }
            } catch (error) {
              console.error(`Failed to load metrics for org ${org.id}:`, error);
            }

            return {
              id: org.id,
              brandName: org.name,
              logoText: `🏢 ${org.name.slice(0, 10)}`,
              badgeColor: 'bg-teal-600 text-white',
              segment: 'enterprise',
              totalEmployees: org.size,
              activeFocusHours,
              burnoutReductionRate,
              ergonomicPausasCompleted,
              topPerkRedeemed: 'N/A',
              complianceIndex,
            };
          })
        );
        
        setEnterpriseClients(mappedClients);
        
        // Auto-select first organization if available
        if (mappedClients.length > 0 && !selectedClientId) {
          setSelectedClientId(mappedClients[0].id);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load organizations');
    } finally {
      setLoading(false);
    }
  };

  // Selected client for deep view
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const selectedClient = selectedClientId ? enterpriseClients.find(c => c.id === selectedClientId) : null;

  // Active Focus / Ergonomics Session Simulator state
  const [sessionActive, setSessionActive] = useState<boolean>(false);
  const [sessionProgress, setSessionProgress] = useState<number>(0);

  const handleStartCorporateFocusSession = () => {
    if (!selectedClient) return;
    setSessionActive(true);
    setSessionProgress(0);

    const interval = setInterval(() => {
      setSessionProgress(prev => {
        if (prev >= 100) {
          clearInterval(interval);
          setSessionActive(false);

          // Increment ergonomic pausas and active focus
          setEnterpriseClients(prevClients => prevClients.map(client => {
            if (client.id === selectedClientId) {
              return {
                ...client,
                ergonomicPausasCompleted: client.ergonomicPausasCompleted + 1,
                activeFocusHours: client.activeFocusHours + 1
              };
            }
            return client;
          }));

          confetti({ particleCount: 60, spread: 60, origin: { y: 0.6 } });
          return 100;
        }
        return prev + 20;
      });
    }, 400);
  };

  const handleApplyQuickStartConfig = async (config: CorporateQuickStartConfig) => {
    try {
      // Create real organization via API
      const response = await organizationsApi.create({
        name: config.companyName,
        industry: 'technology', // Default industry
        size: config.totalSeats,
        country: 'UY', // Default country
        timezone: 'America/Montevideo' // Default timezone
      });

      if (response.error) {
        setError(response.error);
        return;
      }

      if (response.data?.organization) {
        // Reload organizations to get the updated list
        await loadOrganizations();
        
        // Select the newly created organization
        if (response.data.organization.id) {
          setSelectedClientId(response.data.organization.id);
          setActiveSegment(config.segment);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create organization');
    }
  };

  return (
    <div className="space-y-8 animate-fadeIn" id="enterprise-segment-dashboard">
      {/* Modals */}
      <EnterpriseReportModal
        client={selectedClient}
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
      />

      <CorporateQuickStartWizard
        isOpen={isQuickStartOpen}
        onClose={() => setIsQuickStartOpen(false)}
        onCompleteConfig={handleApplyQuickStartConfig}
      />

      {/* DEMO Badge */}
      <div className="bg-slate-900 border-2 border-slate-700 rounded-2xl p-4 flex items-center justify-center gap-3">
        <div className="px-3 py-1 bg-rose-600 text-white text-xs font-bold rounded-full uppercase tracking-wider">
          DEMO
        </div>
        <p className="text-sm text-slate-300">
          Versión demostrativa - Los datos enterprise son simulados para propósitos de exhibición
        </p>
      </div>

      {/* Development Banner */}
      {!dismissedDevBanner && (
        <div className="bg-amber-50 border-2 border-amber-200 rounded-3xl p-6 flex items-start gap-4">
          <div className="p-2 bg-amber-100 rounded-xl text-amber-600 shrink-0">
            <Zap className="w-5 h-5" />
          </div>
          <div className="flex-grow">
            <h4 className="font-bold text-amber-900 mb-1">Conectado a API Real de Organizaciones</h4>
            <p className="text-sm text-amber-700 mb-3">
              Los datos de organizaciones se cargan desde la API real. Las métricas de bienestar (focus hours, burnout reduction, etc.) se cargarán desde APIs de métricas cuando estén disponibles.
            </p>
            <button
              onClick={() => setDismissedDevBanner(true)}
              className="text-xs font-bold text-amber-800 hover:text-amber-900 underline"
            >
              Entendido - ocultar este mensaje
            </button>
          </div>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="bg-white p-8 rounded-3xl border border-slate-200/80 shadow-md flex items-center justify-center">
          <div className="text-center">
            <div className="w-12 h-12 border-4 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-sm text-slate-600">Cargando organizaciones...</p>
          </div>
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="bg-red-50 border-2 border-red-200 rounded-3xl p-6 flex items-start gap-4">
          <div className="p-2 bg-red-100 rounded-xl text-red-600 shrink-0">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div className="flex-grow">
            <h4 className="font-bold text-red-900 mb-1">Error al cargar organizaciones</h4>
            <p className="text-sm text-red-700 mb-3">{error}</p>
            <button
              onClick={loadOrganizations}
              className="text-xs font-bold text-red-800 hover:text-red-900 underline"
            >
              Reintentar
            </button>
          </div>
        </div>
      )}

      {/* Segment Navigation Bar */}
      <div className="bg-white p-3 rounded-3xl border border-slate-200/80 shadow-md flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'enterprise', label: t.enterprise, icon: '🏢' },
            { id: 'hospital', label: t.hospitals, icon: '🏥' },
            { id: 'government', label: t.government, icon: '🏛️' },
            { id: 'office', label: t.offices, icon: '💼' },
          ].map((seg) => (
            <button
              key={seg.id}
              onClick={() => {
                setActiveSegment(seg.id as AppSegmentType);
                const first = enterpriseClients.find(c => c.segment === seg.id);
                if (first) setSelectedClientId(first.id);
              }}
              className={`px-4 py-2.5 rounded-2xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 ${
                activeSegment === seg.id
                  ? 'bg-slate-900 text-white shadow-md'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <span>{seg.icon}</span>
              <span>{seg.label}</span>
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <span className="px-4 py-2.5 bg-orange-500 text-white text-xs font-black rounded-2xl border border-orange-400 uppercase font-mono shadow-lg shadow-orange-500/30 animate-pulse">
            DEMO
          </span>
          <button
            onClick={() => setIsQuickStartOpen(true)}
            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-950 text-white font-black text-xs rounded-2xl transition-all cursor-pointer flex items-center gap-1.5 uppercase font-mono"
          >
            <Sliders className="w-4 h-4 text-orange-400" />
            Quick Start Wizard
          </button>

          <button
            onClick={() => onOpenCheckoutWithSegment(activeSegment)}
            className="px-5 py-2.5 bg-gradient-to-r from-teal-600 to-teal-500 hover:from-teal-700 hover:to-teal-600 text-white font-black text-xs rounded-2xl shadow-lg shadow-teal-600/20 transition-all cursor-pointer flex items-center gap-2 uppercase tracking-wider font-mono"
          >
            <Zap className="w-4 h-4" />
            Cotizar {activeSegment.toUpperCase()}
          </button>
        </div>
      </div>

      {/* Enterprise Feature Views Tabs Bar */}
      <div className="bg-slate-900 p-2 rounded-2xl border border-slate-800 shadow-md flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setDashboardTab('overview')}
            className={`px-4 py-2.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-2 ${
              dashboardTab === 'overview'
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Vista General & Marcas</span>
          </button>

          <button
            onClick={() => setDashboardTab('tokenomics')}
            className={`px-4 py-2.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-2 ${
              dashboardTab === 'tokenomics'
                ? 'bg-teal-600 text-slate-950 font-black shadow-sm'
                : 'text-teal-400 hover:text-teal-300'
            }`}
          >
            <Star className="w-4 h-4" />
            <span>⭐ Recompensas</span>
            <span className="bg-teal-400/20 text-teal-300 text-[9px] px-2 py-0.5 rounded-full border border-teal-600/30">
              Protocol v2.4
            </span>
          </button>

          <button
            onClick={() => setDashboardTab('esg')}
            className={`px-4 py-2.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-2 ${
              dashboardTab === 'esg'
                ? 'bg-sky-500 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Leaf className="w-4 h-4" />
            <span>Reportes ESG & CO₂</span>
          </button>

          <button
            onClick={() => setDashboardTab('compliance')}
            className={`px-4 py-2.5 rounded-xl font-bold transition-all cursor-pointer flex items-center gap-2 ${
              dashboardTab === 'compliance'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Compliance & SSO</span>
          </button>
        </div>

        <span className="text-[10px] text-slate-400 px-3 py-1 bg-slate-950 rounded-xl border border-slate-800 hidden lg:inline-block">
          Entidad Activa: <strong className="text-white">{selectedClient.brandName}</strong>
        </span>
      </div>

      {/* Brands Roster Pill Selector */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-950 to-slate-900 p-6 rounded-3xl border border-slate-800 text-white space-y-4 shadow-xl text-left">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-mono font-bold text-orange-400 uppercase tracking-wider block">
              Clientes Corporativos & Aliados de Bienestar
            </span>
            <h3 className="text-xl font-black font-display text-white">
              Organizaciones Activas con ByeBut Enterprise
            </h3>
          </div>
          <p className="text-xs text-slate-400 font-sans max-w-md">
            Monitoreo en tiempo real de ergonomía, desconexión digital y prevención de síndrome de burnout.
          </p>
        </div>

        {enterpriseClients.length === 0 ? (
          <div className="bg-slate-800/50 border-2 border-dashed border-slate-700 rounded-2xl p-8 text-center">
            <div className="text-4xl mb-3">🏢</div>
            <h4 className="text-sm font-bold text-white mb-2">Sin organizaciones conectadas</h4>
            <p className="text-xs text-slate-400 mb-4">Configure su organización para ver datos reales</p>
            <button
              onClick={() => setIsQuickStartOpen(true)}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl transition-all cursor-pointer"
            >
              Configurar Primera Organización
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            {enterpriseClients.map((client) => (
              <button
                key={client.id}
                onClick={() => {
                  setSelectedClientId(client.id);
                  setActiveSegment(client.segment);
                }}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  selectedClientId === client.id
                    ? 'bg-teal-600 text-white border-teal-500 shadow-lg scale-[1.02]'
                    : 'bg-slate-800/80 text-slate-300 border-slate-700/60 hover:bg-slate-800'
                }`}
              >
                <div className="text-sm font-black truncate">{client.logoText}</div>
                <div className="text-[10px] opacity-80 mt-1 font-mono">{client.totalEmployees} empleados</div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* DETAILED SEGMENT DASHBOARD VIEW */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 text-left">
        {/* LEFT 8 COLS: EXECUTIVE METRICS, CHARTS & ERGONOMICS SIMULATOR */}
        <div className="lg:col-span-8 space-y-6">
          {/* Main Selected Organization Card */}
          {!selectedClient ? (
            <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6">
              <div className="text-center py-12">
                <div className="text-5xl mb-4">🏢</div>
                <h3 className="text-lg font-black text-slate-900 mb-2">Seleccione una organización</h3>
                <p className="text-sm text-slate-500 mb-4">Configure su organización para ver datos reales</p>
                <button
                  onClick={() => setIsQuickStartOpen(true)}
                  className="px-6 py-3 bg-gradient-to-r from-teal-600 to-teal-500 hover:from-teal-700 hover:to-teal-600 text-white font-black text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 uppercase font-mono mx-auto"
                >
                  <Sliders className="w-4 h-4" />
                  Configurar Organización
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center font-black text-xl shadow-md">
                    {selectedClient.logoText.slice(0, 2)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-slate-900 font-display">
                        {selectedClient.brandName}
                      </span>
                      <span className={`text-[9px] font-bold px-2.5 py-0.5 rounded-full uppercase ${selectedClient.badgeColor}`}>
                        {selectedClient.segment}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 font-sans mt-0.5">
                      Panel Ejecutivo de Salud Ocupacional & Ergonomía Digital
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setIsReportModalOpen(true)}
                    className="px-4 py-2 bg-gradient-to-r from-teal-600 to-teal-500 hover:from-teal-700 hover:to-teal-600 text-white text-xs font-black rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5 uppercase font-mono"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Descargar Reporte PDF
                  </button>

                  <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl text-emerald-800 shrink-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-extrabold font-mono">
                      SLA: {selectedClient.complianceIndex}%
                    </span>
                  </div>
                </div>
              </div>

              {/* 4 Metric KPI Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/60 space-y-1">
                  <span className="text-[10px] font-extrabold uppercase text-slate-400 font-mono block">
                    Colaboradores
                  </span>
                  <span className="text-xl font-black text-slate-900 font-mono">
                    {selectedClient.totalEmployees.toLocaleString()}
                  </span>
                  <span className="text-[10px] text-emerald-600 font-bold block">100% Monitoreados</span>
                </div>

                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/60 space-y-1">
                  <span className="text-[10px] font-extrabold uppercase text-slate-400 font-mono block">
                    Horas Enfoque
                  </span>
                  <span className="text-xl font-black text-orange-600 font-mono">
                    {selectedClient.activeFocusHours.toLocaleString()}h
                  </span>
                  <span className="text-[10px] text-orange-600 font-bold block">+24% vs mes previo</span>
                </div>

                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/60 space-y-1">
                  <span className="text-[10px] font-extrabold uppercase text-slate-400 font-mono block">
                    Reducción Burnout
                  </span>
                  <span className="text-xl font-black text-emerald-600 font-mono">
                    -{selectedClient.burnoutReductionRate}%
                  </span>
                  <span className="text-[10px] text-emerald-600 font-bold block">Menos licencias médicas</span>
                </div>

                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/60 space-y-1">
                  <span className="text-[10px] font-extrabold uppercase text-slate-400 font-mono block">
                    Pausas Activas
                  </span>
                  <span className="text-xl font-black text-sky-600 font-mono">
                    {selectedClient.ergonomicPausasCompleted.toLocaleString()}
                  </span>
                  <span className="text-[10px] text-sky-600 font-bold block">Ejercicios posturales</span>
                </div>
              </div>

              {/* LIVE FOCUS & ERGONOMICS SIMULATOR FOR THIS SEGMENT */}
              <div className="bg-gradient-to-br from-teal-50/50 to-orange-50/40 p-5 rounded-2xl border border-teal-100 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-teal-600" />
                    <h4 className="text-sm font-black text-slate-900 font-display">
                      Simulador de Pausa Activa & Bloque de Trabajo Enfocado
                    </h4>
                  </div>
                  <span className="text-[10px] font-mono bg-orange-100 text-orange-800 font-bold px-2.5 py-0.5 rounded-full">
                    Puntos ByeBut Coins: +50
                  </span>
                </div>

                <p className="text-xs text-slate-600 font-sans leading-relaxed">
                  Pruebe cómo los empleados de <strong className="text-orange-700">{selectedClient.brandName}</strong> completan bloques de trabajo sin distracciones ni alertas de WhatsApp/redes, acreditando puntos corporativos.
                </p>

                {sessionActive ? (
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-mono font-bold text-slate-700">
                      <span>Progreso de Pausa Ergonómica...</span>
                      <span>{sessionProgress}%</span>
                    </div>
                    <div className="w-full bg-slate-200 h-3 rounded-full overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-teal-600 to-teal-500 h-full transition-all duration-300"
                        style={{ width: `${sessionProgress}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={handleStartCorporateFocusSession}
                    className="px-6 py-3 bg-gradient-to-r from-teal-600 to-teal-500 hover:from-teal-700 hover:to-teal-600 text-white font-black text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 uppercase font-mono"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    Ejecutar Bloque de Enfoque para {selectedClient.brandName}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* TAB: BBYT TOKENOMICS PROTOCOL */}
          {dashboardTab === 'tokenomics' && selectedClient && (
            <div className="space-y-6">
              <CarbonImpactTracker companyName={selectedClient.brandName} employeeCount={selectedClient.totalEmployees} />
            </div>
          )}

          {/* TAB: OVERVIEW */}
          {dashboardTab === 'overview' && selectedClient && (
            <>
              {/* INSTITUTIONAL POLICY GENERATOR */}
              <InstitutionalPolicyGenerator />

              {/* GLOBAL IMPACT FORECAST (RECHARTS PREDICTIVE MODELING) */}
              <GlobalImpactForecast companyName={selectedClient.brandName} employeeCount={selectedClient.totalEmployees} />

              {/* VISUAL WELLBEING METRICS CHARTS MODULE */}
              <WellbeingMetricsModule selectedClient={selectedClient} />

              {/* PREDICTIVE BURNOUT RISK PANEL */}
              <PredictiveBurnoutRiskPanel selectedClient={selectedClient} />

              {/* SENTIMENT PULSE FEEDBACK MODULE */}
              <SentimentPulse
                userName={`Colaborador de ${selectedClient.brandName}`}
                role="employee"
                organizationOrFamily={selectedClient.brandName}
              />
            </>
          )}

          {/* TAB: ESG & CARBON REPORTS */}
          {dashboardTab === 'esg' && selectedClient && (
            <div className="space-y-6">
              <CarbonNeutralityProgress companyName={selectedClient.brandName} totalCo2SavedTn={28.5} />
              <CarbonImpactTracker companyName={selectedClient.brandName} employeeCount={selectedClient.totalEmployees} />
              <CarbonSavingsAlert currentCo2SavedTn={28.5} companyName={selectedClient.brandName} />
              <EnvironmentalImpactPanel defaultClient="coca_cola" />
              <EsgCertificationWorkflow companyName={selectedClient.brandName} co2SavedTn={28.5} />
              <EsgComplianceExporter companyName={selectedClient.brandName} totalEmployees={selectedClient.totalEmployees} co2SavedTn={28.5} />
              <EsgSustainabilityReportsModule companyName={selectedClient.brandName} totalEmployees={selectedClient.totalEmployees} />
              <CarbonFootprintImpactModule headcount={selectedClient.totalEmployees} />
            </div>
          )}

          {/* TAB: COMPLIANCE & SSO */}
          {dashboardTab === 'compliance' && (
            <div className="space-y-6">
              <EnterpriseAlertCenterWidget />
              <IncidentResponseProtocol />
              <EnterpriseSlaUptimeMonitor />
              <SubOrganizationManager />
              <BenchmarkingInsights />
              <PrivacyComplianceDashboard />
              <GlobalComplianceHeatmap />
              <SSOConfigurationModule />
              <EnterpriseRoleManagement />
              <LocaleComplianceConfig />
            </div>
          )}

          {/* GUIDED SETUP TOUR OVERLAY */}
          <GuidedSetupTourOverlay />
        </div>

        {/* RIGHT 4 COLS: SEGMENT SPECIFIC FEATURES & CORPORATE PERK CATALOG */}
        <div className="lg:col-span-4 space-y-6">
          {/* Corporate Perk Rewards Box */}
          <div className="bg-slate-900 text-white p-6 rounded-3xl border border-slate-800 shadow-xl space-y-5">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-800">
              <Award className="w-5 h-5 text-amber-400" />
              <h4 className="text-sm font-black font-display text-white">
                Catálogo de Beneficios Corporativos
              </h4>
            </div>

            <p className="text-xs text-slate-300 font-sans leading-relaxed">
              Los colaboradores canjean sus <strong className="text-amber-400">ByeBut Coins</strong> acumulados por pausas saludables y enfoque en recompensas reales acordadas por la empresa:
            </p>

            <div className="space-y-3 text-xs">
              {[
                { title: 'Día Libre de Cumpleaños / Flex-Time', cost: '1200 Coins', icon: '🎂' },
                { title: 'Voucher 40% OFF en Tiendas Demo', cost: '800 Coins', icon: '👟' },
                { title: 'Suscripción Gym & Bienestar Físico', cost: '650 Coins', icon: '🏋️' },
                { title: 'Café de Especialidad Gratuito en Oficina', cost: '250 Coins', icon: '☕' },
              ].map((perk, idx) => (
                <div key={idx} className="bg-slate-800/80 p-3 rounded-2xl border border-slate-700/60 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-base">{perk.icon}</span>
                    <span className="font-bold text-slate-200 text-[11px] leading-tight">{perk.title}</span>
                  </div>
                  <span className="bg-amber-400/20 text-amber-300 text-[9px] font-mono font-extrabold px-2 py-0.5 rounded-full shrink-0">
                    {perk.cost}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-2 text-center">
              <button
                onClick={() => onOpenCheckoutWithSegment(selectedClient.segment)}
                className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-amber-300 font-black text-xs rounded-xl border border-slate-700 transition-all cursor-pointer uppercase font-mono"
              >
                Configurar Programa de Premios para Mi Empresa
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

