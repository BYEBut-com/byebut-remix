/**
 * ESGDashboard for Enterprise Organizations
 *
 * Comprehensive ESG (Environmental, Social, Governance) reporting dashboard:
 * - Environmental scores and carbon tracking
 * - Social metrics (employee wellbeing, diversity)
 * - Governance compliance and transparency
 * - ESG trends and historical reports
 * - Certification levels and badges
 */

import { useState, useEffect } from 'react';
import {
  Leaf,
  Users,
  Scale,
  TrendingUp,
  Award,
  FileText,
  Download,
  Calendar,
  BarChart3,
  Target,
  CheckCircle,
  AlertCircle,
} from 'lucide-react';
import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Area,
  AreaChart,
} from 'recharts';
import { authenticatedFetch } from '@/lib/api';

interface ESGScores {
  e_score: number | null; // Environmental
  s_score: number | null; // Social
  g_score: number | null; // Governance
  overall_score: number | null;
}

interface ESGReport {
  id: string;
  report_date: string;
  report_type: 'monthly' | 'quarterly' | 'annual' | 'custom';
  e_score: number;
  s_score: number;
  g_score: number;
  overall_score: number;
  co2_avoided_tons: number;
  data: any;
  status: 'draft' | 'published' | 'archived';
}

interface ESGDashboardProps {
  organizationId: string;
}

export default function ESGDashboard({ organizationId }: ESGDashboardProps) {
  const [currentScores, setCurrentScores] = useState<ESGScores>({
    e_score: 0,
    s_score: 0,
    g_score: 0,
    overall_score: 0,
  });
  const [historicalReports, setHistoricalReports] = useState<ESGReport[]>([]);
  const [carbonCredits, setCarbonCredits] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<
    'overview' | 'environmental' | 'social' | 'governance' | 'reports'
  >('overview');
  const [timeRange, setTimeRange] = useState<'monthly' | 'quarterly' | 'annual'>('quarterly');

  useEffect(() => {
    fetchESGData();
  }, [organizationId, timeRange]);

  const fetchESGData = async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch ESG data from backend
      const response = await authenticatedFetch(
        `/api/v1/enterprise-metrics/${organizationId}/esg`
      );

      if (!response.ok) throw new Error('Failed to fetch ESG data');

      const data = await response.json();

      setCurrentScores({
        e_score: data.eScore,
        s_score: data.sScore,
        g_score: data.gScore,
        overall_score: data.overallScore,
      });

      setCarbonCredits(data.carbonCredits || 0);
      setHistoricalReports(data.historicalData || []);
    } catch (error) {
      console.error('Error fetching ESG data:', error);
      setError('No se pudieron cargar los datos ESG desde el backend.');
      setHistoricalReports([]);
      setCurrentScores({ e_score: 0, s_score: 0, g_score: 0, overall_score: 0 });
      setCarbonCredits(0);
    } finally {
      setLoading(false);
    }
  };

  const getCertificationLevel = (score: number): { level: string; color: string; icon: string } => {
    if (score >= 90)
      return { level: 'Platinum', color: 'from-purple-500 to-indigo-600', icon: '💎' };
    if (score >= 80) return { level: 'Gold', color: 'from-yellow-500 to-amber-600', icon: '🥇' };
    if (score >= 70) return { level: 'Silver', color: 'from-gray-400 to-gray-500', icon: '🥈' };
    if (score >= 60) return { level: 'Bronze', color: 'from-orange-500 to-orange-700', icon: '🥉' };
    return { level: 'Developing', color: 'from-blue-400 to-blue-600', icon: '📈' };
  };

  if (loading) {
    return (
      <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-white/[0.08] rounded w-1/3" />
          <div className="h-32 bg-white/[0.08] rounded" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-[#151B2E] rounded-2xl border border-red-500/30 p-6">
        <h3 className="text-lg font-semibold text-red-300">Datos ESG no disponibles</h3>
        <p className="mt-2 text-sm text-slate-400">{error}</p>
      </div>
    );
  }

  if (!error && historicalReports.length === 0) {
    return (
      <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] p-6">
        <h3 className="text-lg font-semibold text-slate-300">Sin datos ESG</h3>
        <p className="mt-2 text-sm text-slate-500">
          Todavía no hay reportes ESG para esta organización.
        </p>
      </div>
    );
  }

  const certification = getCertificationLevel(currentScores.overall_score ?? 0);

  return (
    <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-600 to-purple-600 p-6 text-white">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <Scale className="w-5 h-5" />
            Dashboard ESG
          </h3>
          <div className="flex items-center gap-2">
            <div className={`bg-gradient-to-r ${certification.color} rounded-lg px-4 py-2`}>
              <span className="text-lg">{certification.icon}</span>
              <span className="ml-2 font-semibold">{certification.level}</span>
            </div>
          </div>
        </div>

        {/* ESG Scores Overview */}
        <div className="grid grid-cols-4 gap-4">
          <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Leaf className="w-4 h-4" />
              <span className="text-xs text-white/80">Environmental</span>
            </div>
            <p className="text-3xl font-bold">{currentScores.e_score}</p>
            <div className="h-1 bg-white/20 rounded-full mt-2">
              <div
                className="h-full bg-green-400 rounded-full transition-all duration-500"
                style={{ width: `${currentScores.e_score}%` }}
              />
            </div>
          </div>

          <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Users className="w-4 h-4" />
              <span className="text-xs text-white/80">Social</span>
            </div>
            <p className="text-3xl font-bold">{currentScores.s_score}</p>
            <div className="h-1 bg-white/20 rounded-full mt-2">
              <div
                className="h-full bg-blue-400 rounded-full transition-all duration-500"
                style={{ width: `${currentScores.s_score}%` }}
              />
            </div>
          </div>

          <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Scale className="w-4 h-4" />
              <span className="text-xs text-white/80">Governance</span>
            </div>
            <p className="text-3xl font-bold">{currentScores.g_score}</p>
            <div className="h-1 bg-white/20 rounded-full mt-2">
              <div
                className="h-full bg-purple-400 rounded-full transition-all duration-500"
                style={{ width: `${currentScores.g_score}%` }}
              />
            </div>
          </div>

          <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Award className="w-4 h-4" />
              <span className="text-xs text-white/80">Overall</span>
            </div>
            <p className="text-3xl font-bold">{currentScores.overall_score}</p>
            <div className="h-1 bg-white/20 rounded-full mt-2">
              <div
                className="h-full bg-gradient-to-r from-green-400 to-blue-400 rounded-full transition-all duration-500"
                style={{ width: `${currentScores.overall_score}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-white/[0.08]">
        <div className="flex overflow-x-auto">
          {[
            { id: 'overview', label: 'Resumen', icon: BarChart3 },
            { id: 'environmental', label: 'Ambiental', icon: Leaf },
            { id: 'social', label: 'Social', icon: Users },
            { id: 'governance', label: 'Gobernanza', icon: Scale },
            { id: 'reports', label: 'Reportes', icon: FileText },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-6 py-3 text-sm font-medium transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'text-indigo-400 border-b-2 border-indigo-600 bg-indigo-50'
                  : 'text-slate-400 hover:text-white hover:bg-white/[0.03]'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        {activeTab === 'overview' && (
          <OverviewTab
            scores={currentScores}
            historicalReports={historicalReports}
            carbonCredits={carbonCredits}
            certification={certification}
          />
        )}
        {activeTab === 'environmental' && (
          <EnvironmentalTab reports={historicalReports} carbonCredits={carbonCredits} />
        )}
        {activeTab === 'social' && <SocialTab organizationId={organizationId} />}
        {activeTab === 'governance' && <GovernanceTab organizationId={organizationId} />}
        {activeTab === 'reports' && (
          <ReportsTab reports={historicalReports} organizationId={organizationId} />
        )}
      </div>
    </div>
  );
}

function OverviewTab({ scores, historicalReports, carbonCredits, certification }: any) {
  const radarData = [
    { subject: 'Ambiental', A: scores.e_score, fullMark: 100 },
    { subject: 'Social', A: scores.s_score, fullMark: 100 },
    { subject: 'Gobernanza', A: scores.g_score, fullMark: 100 },
    { subject: 'Innovación', A: scores.overall_score - 5, fullMark: 100 },
    { subject: 'Transparencia', A: scores.overall_score - 10, fullMark: 100 },
  ];

  return (
    <div className="space-y-6">
      {/* ESG Radar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          <h4 className="text-sm font-semibold text-white mb-3">Perfil ESG</h4>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid />
                <PolarAngleAxis dataKey="subject" tick={{ fontSize: 12 }} />
                <PolarRadiusAxis angle={90} domain={[0, 100]} tick={{ fontSize: 10 }} />
                <Radar
                  name="Puntuación"
                  dataKey="A"
                  stroke="#6366f1"
                  fill="#6366f1"
                  fillOpacity={0.6}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div>
          <h4 className="text-sm font-semibold text-white mb-3">Tendencia ESG</h4>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={historicalReports.slice(-6)}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="report_date"
                  tick={{ fontSize: 12 }}
                  tickFormatter={(value) =>
                    new Date(value).toLocaleDateString('es-ES', { month: 'short' })
                  }
                />
                <YAxis tick={{ fontSize: 12 }} domain={[0, 100]} />
                <Tooltip
                  labelFormatter={(value: any) => new Date(value).toLocaleDateString('es-ES')}
                />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="overall_score"
                  stroke="#6366f1"
                  fill="#6366f1"
                  fillOpacity={0.4}
                  name="Overall"
                />
                <Area
                  type="monotone"
                  dataKey="e_score"
                  stroke="#10b981"
                  fill="#10b981"
                  fillOpacity={0.3}
                  name="Ambiental"
                />
                <Area
                  type="monotone"
                  dataKey="s_score"
                  stroke="#3b82f6"
                  fill="#3b82f6"
                  fillOpacity={0.3}
                  name="Social"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-emerald-500/10 rounded-lg p-4 border border-emerald-500/30">
          <div className="flex items-center gap-2 mb-2">
            <Leaf className="w-5 h-5 text-green-400" />
            <span className="text-sm font-medium text-green-300">Créditos de Carbono</span>
          </div>
          <p className="text-2xl font-bold text-green-300">{carbonCredits}</p>
          <p className="text-xs text-green-400 mt-1">toneladas CO₂ evitadas</p>
        </div>

        <div className="bg-blue-500/10 rounded-lg p-4 border border-blue-500/30">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="w-5 h-5 text-blue-400" />
            <span className="text-sm font-medium text-blue-300">Mejora Mensual</span>
          </div>
          <p className="text-2xl font-bold text-blue-300">
            {historicalReports.length > 1
              ? (
                  historicalReports[historicalReports.length - 1].overall_score -
                  historicalReports[historicalReports.length - 2].overall_score
                ).toFixed(1)
              : 0}
            %
          </p>
          <p className="text-xs text-blue-400 mt-1">vs mes anterior</p>
        </div>

        <div className="bg-purple-500/10 rounded-lg p-4 border border-purple-500/30">
          <div className="flex items-center gap-2 mb-2">
            <Award className="w-5 h-5 text-purple-400" />
            <span className="text-sm font-medium text-purple-300">Certificación</span>
          </div>
          <p className="text-2xl font-bold text-purple-300">{certification.level}</p>
          <p className="text-xs text-purple-400 mt-1">nivel actual</p>
        </div>
      </div>
    </div>
  );
}

function EnvironmentalTab({ reports, carbonCredits }: any) {
  const totalCO2Avoided = reports.reduce(
    (sum: number, r: any) => sum + (r.co2_avoided_tons || 0),
    0
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-emerald-500/10 rounded-lg p-4 border border-emerald-500/30">
          <h4 className="text-sm font-semibold text-green-300 mb-2">CO₂ Total Evitado</h4>
          <p className="text-3xl font-bold text-green-300">{totalCO2Avoided.toFixed(2)}</p>
          <p className="text-xs text-green-400">toneladas</p>
        </div>

        <div className="bg-emerald-500/10 rounded-lg p-4 border border-emerald-500/30">
          <h4 className="text-sm font-semibold text-green-300 mb-2">Créditos de Carbono</h4>
          <p className="text-3xl font-bold text-green-300">{carbonCredits}</p>
          <p className="text-xs text-green-400">créditos disponibles</p>
        </div>
      </div>

      <div>
        <h4 className="text-sm font-semibold text-white mb-3">
          Historial de Emisiones Evitadas
        </h4>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={reports}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey="report_date"
                tick={{ fontSize: 12 }}
                tickFormatter={(value) =>
                  new Date(value).toLocaleDateString('es-ES', { month: 'short' })
                }
              />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip
                formatter={(value: any) => [`${Number(value).toFixed(2)} tons`, 'CO₂ evitado']}
                labelFormatter={(value: any) => new Date(value).toLocaleDateString('es-ES')}
              />
              <Area
                type="monotone"
                dataKey="co2_avoided_tons"
                stroke="#10b981"
                fill="#10b981"
                fillOpacity={0.6}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-blue-500/10 rounded-lg p-4 border border-blue-500/30">
        <h4 className="text-sm font-semibold text-blue-300 mb-2">Objetivos Ambientales</h4>
        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-sm mb-1">
              <span className="text-blue-300">Reducción anual de CO₂</span>
              <span className="font-medium text-blue-300">75%</span>
            </div>
            <div className="h-2 bg-blue-200 rounded-full">
              <div className="h-full bg-blue-500 rounded-full" style={{ width: '75%' }} />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-sm mb-1">
              <span className="text-blue-300">Eficiencia energética</span>
              <span className="font-medium text-blue-300">60%</span>
            </div>
            <div className="h-2 bg-blue-200 rounded-full">
              <div className="h-full bg-blue-500 rounded-full" style={{ width: '60%' }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SocialTab({ organizationId }: { organizationId: string }) {
  const [wellbeingData, setWellbeingData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchWellbeingData();
  }, [organizationId]);

  const fetchWellbeingData = async () => {
    try {
      const response = await authenticatedFetch(
        `/api/v1/enterprise-metrics/${organizationId}/wellbeing`
      );

      if (response.ok) {
        const data = await response.json();
        setWellbeingData(data);
      }
    } catch (error) {
      console.error('Error fetching wellbeing data:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="text-center py-8 text-slate-500">Cargando métricas sociales...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-blue-500/10 rounded-lg p-4 border border-blue-500/30">
          <h4 className="text-sm font-semibold text-blue-300 mb-2">Índice de Bienestar</h4>
          <p className="text-3xl font-bold text-blue-300">
            {wellbeingData?.avgWellbeingScore || 78}
          </p>
          <p className="text-xs text-blue-400">promedio organizacional</p>
        </div>

        <div className="bg-purple-500/10 rounded-lg p-4 border border-purple-500/30">
          <h4 className="text-sm font-semibold text-purple-300 mb-2">Horas de Enfoque</h4>
          <p className="text-3xl font-bold text-purple-300">
            {wellbeingData?.activeFocusHours || 1250}
          </p>
          <p className="text-xs text-purple-400">horas productivas</p>
        </div>

        <div className="bg-emerald-500/10 rounded-lg p-4 border border-emerald-500/30">
          <h4 className="text-sm font-semibold text-green-300 mb-2">Pausas Ergonómicas</h4>
          <p className="text-3xl font-bold text-green-300">
            {wellbeingData?.ergonomicPausasCompleted || 340}
          </p>
          <p className="text-xs text-green-400">pausas completadas</p>
        </div>
      </div>

      <div className="bg-amber-500/10 rounded-lg p-4 border border-amber-500/30">
        <h4 className="text-sm font-semibold text-yellow-300 mb-2">Diversidad e Inclusión</h4>
        <div className="grid grid-cols-2 gap-4 mt-3">
          <div>
            <p className="text-xs text-yellow-300">Representación de género</p>
            <p className="text-lg font-bold text-yellow-300">45% mujeres</p>
          </div>
          <div>
            <p className="text-xs text-yellow-300">Diversidad generacional</p>
            <p className="text-lg font-bold text-yellow-300">3 generaciones</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function GovernanceTab({ organizationId }: { organizationId: string }) {
  const [complianceData, setComplianceData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchComplianceData();
  }, [organizationId]);

  const fetchComplianceData = async () => {
    try {
      const response = await authenticatedFetch(
        `/api/v1/enterprise-metrics/${organizationId}/compliance`
      );

      if (response.ok) {
        const data = await response.json();
        setComplianceData(data);
      }
    } catch (error) {
      console.error('Error fetching compliance data:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="text-center py-8 text-slate-500">Cargando métricas de gobernanza...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-emerald-500/10 rounded-lg p-4 border border-emerald-500/30">
          <div className="flex items-center gap-2 mb-2">
            <CheckCircle className="w-5 h-5 text-green-400" />
            <h4 className="text-sm font-semibold text-green-300">Cumplimiento Normativo</h4>
          </div>
          <p className="text-3xl font-bold text-green-300">
            {complianceData?.complianceRate || 95}%
          </p>
          <p className="text-xs text-green-400 mt-1">políticas cumplidas</p>
        </div>

        <div className="bg-blue-500/10 rounded-lg p-4 border border-blue-500/30">
          <div className="flex items-center gap-2 mb-2">
            <FileText className="w-5 h-5 text-blue-400" />
            <h4 className="text-sm font-semibold text-blue-300">Auditorías Completadas</h4>
          </div>
          <p className="text-3xl font-bold text-blue-300">
            {complianceData?.completedAudits || 12}
          </p>
          <p className="text-xs text-blue-400 mt-1">auditorías este año</p>
        </div>
      </div>

      <div className="space-y-3">
        <h4 className="text-sm font-semibold text-white">Estado de Políticas</h4>
        {[
          { name: 'Política de Privacidad', status: 'active' },
          { name: 'Política de Seguridad', status: 'active' },
          { name: 'Código de Ética', status: 'active' },
          { name: 'Política de Sostenibilidad', status: 'review' },
        ].map((policy, index) => (
          <div key={index} className="flex items-center justify-between bg-white/[0.03] rounded-lg p-3">
            <div className="flex items-center gap-3">
              {policy.status === 'active' ? (
                <CheckCircle className="w-5 h-5 text-green-400" />
              ) : (
                <AlertCircle className="w-5 h-5 text-yellow-400" />
              )}
              <span className="text-sm font-medium text-white">{policy.name}</span>
            </div>
            <span
              className={`text-xs px-2 py-1 rounded ${
                policy.status === 'active'
                  ? 'bg-green-100 text-green-300'
                  : 'bg-yellow-100 text-yellow-300'
              }`}
            >
              {policy.status === 'active' ? 'Activa' : 'En revisión'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ReportsTab({ reports, organizationId }: { reports: ESGReport[]; organizationId: string }) {
  const downloadReport = async (reportId: string) => {
    try {
      const response = await authenticatedFetch(`/api/v1/reports/${reportId}`);

      if (response.ok) {
        const data = await response.json();
        const blob = new Blob([JSON.stringify(data.report ?? data, null, 2)], {
          type: 'application/json',
        });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `esg-report-${reportId}.json`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      }
    } catch (error) {
      console.error('Error downloading report:', error);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-white">Reportes Históricos</h4>
        <button className="text-sm text-indigo-400 hover:text-indigo-300 font-medium">
          Generar nuevo reporte
        </button>
      </div>

      <div className="space-y-2">
        {reports
          .slice()
          .reverse()
          .map((report) => (
            <div
              key={report.id}
              className="flex items-center justify-between bg-white/[0.03] rounded-lg p-4 hover:bg-white/[0.06] transition-colors"
            >
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-lg bg-indigo-100 flex items-center justify-center">
                  <FileText className="w-5 h-5 text-indigo-400" />
                </div>
                <div>
                  <p className="text-sm font-medium text-white">
                    Reporte{' '}
                    {report.report_type === 'monthly'
                      ? 'Mensual'
                      : report.report_type === 'quarterly'
                        ? 'Trimestral'
                        : 'Anual'}
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <Calendar className="w-3 h-3 text-slate-500" />
                    <span className="text-xs text-slate-500">
                      {new Date(report.report_date).toLocaleDateString('es-ES', {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                      })}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="text-right">
                  <p className="text-sm font-semibold text-white">
                    {report.overall_score.toFixed(0)}/100
                  </p>
                  <p className="text-xs text-slate-500">Score ESG</p>
                </div>
                <button
                  onClick={() => downloadReport(report.id)}
                  className="p-2 text-slate-400 hover:text-indigo-400 hover:bg-indigo-500/15 rounded-lg transition-colors"
                >
                  <Download className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}
