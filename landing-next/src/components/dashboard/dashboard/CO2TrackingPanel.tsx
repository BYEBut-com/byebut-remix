/**
 * CO2TrackingPanel for AllDashboard
 *
 * Advanced CO₂ tracking visualization with real-time calculations:
 * - CO₂ avoided from reduced screen time
 * - Trend graphs and comparisons
 * - Environmental impact equivalents (trees, cars, etc.)
 * - Family comparisons
 */

import { useState, useEffect } from 'react';
import {
  Leaf,
  TreePine,
  Car,
  Zap,
  TrendingUp,
  TrendingDown,
  Calendar,
  BarChart3,
} from 'lucide-react';
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { authenticatedFetch } from '@/lib/api';

interface CO2Data {
  date: string;
  co2_avoided_kg: number;
  screen_time_hours: number;
}

interface CO2TrackingPanelProps {
  organizationId?: string;
  userId?: string;
}

export default function CO2TrackingPanel({ organizationId, userId }: CO2TrackingPanelProps) {
  const [co2Data, setCO2Data] = useState<CO2Data[]>([]);
  const [totalCO2Avoided, setTotalCO2Avoided] = useState(0);
  const [monthlyTrend, setMonthlyTrend] = useState(0);
  const [transactionCount, setTransactionCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | '90d'>('30d');
  const [activeTab, setActiveTab] = useState<'overview' | 'trends' | 'comparisons'>('overview');

  useEffect(() => {
    fetchCO2Data();
  }, [timeRange, organizationId, userId]);

  const fetchCO2Data = async () => {
    try {
      setLoading(true);

      // Fetch CO₂ data from backend
      const response = await authenticatedFetch(`/api/v1/carbon/report?period=${timeRange}`);

      if (!response.ok) {
        throw new Error(`Failed to fetch CO₂ data: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      // Shape real de GET /api/v1/carbon/report:
      // { report: { period_stats, total_stats, daily[], monthly_trend_pct } }
      const report = data?.report ?? data;
      const periodStats = report?.period_stats ?? {};
      const totalStats = report?.total_stats ?? {};

      const processedData: CO2Data[] = Array.isArray(report?.daily)
        ? report.daily.map((d: any) => ({
            date: d.date,
            co2_avoided_kg: Number(d.co2_avoided_kg) || 0,
            screen_time_hours: Number(d.screen_time_hours) || 0,
          }))
        : [];

      setTransactionCount(Number(periodStats.transaction_count) || 0);
      if (processedData.length === 0) {
        // Sin serie diaria pero puede haber totales reales del período.
        const totalKg =
          Number(periodStats.co2_avoided_kg) || Number(totalStats.total_co2_avoided_kg) || 0;
        setCO2Data([]);
        setTotalCO2Avoided(totalKg);
        setMonthlyTrend(Number(report?.monthly_trend_pct) || 0);
      } else {
        setCO2Data(processedData);
        setTotalCO2Avoided(
          Number(periodStats.co2_avoided_kg) || Number(totalStats.total_co2_avoided_kg) || 0
        );
        setMonthlyTrend(Number(report?.monthly_trend_pct) || 0);
      }
    } catch (error) {
      console.error('Error fetching CO₂ data:', error);
      // Show error state instead of mock data
      setCO2Data([]);
      setTotalCO2Avoided(0);
      setMonthlyTrend(0);
    } finally {
      setLoading(false);
    }
  };

  // Calculate environmental equivalents
  const getEnvironmentalEquivalents = (co2Kg: number) => ({
    trees: Math.round(co2Kg * 0.05), // 1 tree absorbs ~20kg CO2/year
    carKm: Math.round(co2Kg * 5), // Average car emits ~0.2kg CO2/km
    lightBulbHours: Math.round(co2Kg * 50), // 60W bulb ~0.02kg CO2/hour
    smartphonesCharged: Math.round(co2Kg * 100), // Smartphone charge ~0.01kg CO2
  });

  const equivalents = getEnvironmentalEquivalents(totalCO2Avoided);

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

  if (co2Data.length === 0 && totalCO2Avoided === 0) {
    return (
      <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] p-6">
        <div className="text-center py-8">
          <Leaf className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-slate-400 mb-2">Sin datos de CO₂</h3>
          <p className="text-sm text-slate-500">
            No hay datos de impacto ambiental disponibles para este período. Comienza a reducir tu
            tiempo de pantalla para ver el impacto aquí.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-green-500 to-emerald-600 p-6 text-white">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <Leaf className="w-5 h-5" />
            Impacto Ambiental
          </h3>
          <div className="flex items-center gap-2">
            <select
              value={timeRange}
              onChange={(e) => setTimeRange(e.target.value as any)}
              className="bg-white/20 backdrop-blur-sm rounded-lg px-3 py-1.5 text-sm border-0 cursor-pointer"
            >
              <option value="7d">7 días</option>
              <option value="30d">30 días</option>
              <option value="90d">90 días</option>
            </select>
          </div>
        </div>

        {/* Stats Overview */}
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Leaf className="w-4 h-4" />
              <span className="text-xs text-white/80">CO₂ Evitado</span>
            </div>
            <p className="text-3xl font-bold">{totalCO2Avoided.toFixed(2)} kg</p>
            <div
              className={`flex items-center gap-1 mt-1 text-sm ${monthlyTrend >= 0 ? 'text-green-200' : 'text-red-200'}`}
            >
              {monthlyTrend >= 0 ? (
                <TrendingUp className="w-3 h-3" />
              ) : (
                <TrendingDown className="w-3 h-3" />
              )}
              <span>{Math.abs(monthlyTrend).toFixed(1)}% vs mes anterior</span>
            </div>
          </div>

          <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Zap className="w-4 h-4" />
              <span className="text-xs text-white/80">Transacciones de carbono</span>
            </div>
            <p className="text-3xl font-bold">{transactionCount}</p>
            <p className="text-sm text-white/70 mt-1">en el período seleccionado</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-white/[0.08]">
        <div className="flex">
          {[
            { id: 'overview', label: 'Resumen', icon: BarChart3 },
            { id: 'trends', label: 'Tendencias', icon: TrendingUp },
            { id: 'comparisons', label: 'Comparaciones', icon: Calendar },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-6 py-3 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'text-emerald-300 border-b-2 border-emerald-400 bg-emerald-500/10'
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
            co2Data={co2Data}
            totalCO2Avoided={totalCO2Avoided}
            equivalents={equivalents}
          />
        )}
        {activeTab === 'trends' && <TrendsTab co2Data={co2Data} />}
        {activeTab === 'comparisons' && (
          <ComparisonsTab totalCO2Avoided={totalCO2Avoided} organizationId={organizationId} />
        )}
      </div>
    </div>
  );
}

function OverviewTab({
  co2Data,
  totalCO2Avoided,
  equivalents,
}: {
  co2Data: CO2Data[];
  totalCO2Avoided: number;
  equivalents: any;
}) {
  return (
    <div className="space-y-6">
      {/* Environmental Equivalents */}
      <div>
        <h4 className="text-sm font-semibold text-white mb-3">Tu impacto equivale a:</h4>
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-emerald-500/10 rounded-lg p-4 border border-emerald-500/30">
            <TreePine className="w-8 h-8 text-green-400 mb-2" />
            <p className="text-2xl font-bold text-green-300">{equivalents.trees}</p>
            <p className="text-xs text-green-400">árboles plantados/año</p>
          </div>

          <div className="bg-blue-500/10 rounded-lg p-4 border border-blue-500/30">
            <Car className="w-8 h-8 text-blue-400 mb-2" />
            <p className="text-2xl font-bold text-blue-300">{equivalents.carKm}</p>
            <p className="text-xs text-blue-400">km no conducidos</p>
          </div>

          <div className="bg-amber-500/10 rounded-lg p-4 border border-amber-500/30">
            <Zap className="w-8 h-8 text-yellow-400 mb-2" />
            <p className="text-2xl font-bold text-yellow-300">{equivalents.lightBulbHours}</p>
            <p className="text-xs text-yellow-400">horas de luz LED</p>
          </div>

          <div className="bg-purple-500/10 rounded-lg p-4 border border-purple-500/30">
            <Leaf className="w-8 h-8 text-purple-400 mb-2" />
            <p className="text-2xl font-bold text-purple-300">{equivalents.smartphonesCharged}</p>
            <p className="text-xs text-purple-400">cargas de smartphone</p>
          </div>
        </div>
      </div>

      {/* Recent Activity */}
      <div>
        <h4 className="text-sm font-semibold text-white mb-3">Actividad Reciente</h4>
        <div className="space-y-2">
          {co2Data
            .slice(-5)
            .reverse()
            .map((day, index) => (
              <div
                key={index}
                className="flex items-center justify-between bg-white/[0.03] rounded-lg p-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-2 h-2 rounded-full bg-green-500" />
                  <div>
                    <p className="text-sm font-medium text-white">{day.date}</p>
                    <p className="text-xs text-slate-500">
                      {day.screen_time_hours.toFixed(1)}h reducidas
                    </p>
                  </div>
                </div>
                <p className="text-sm font-semibold text-green-400">
                  {day.co2_avoided_kg.toFixed(2)} kg CO₂
                </p>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}

function TrendsTab({ co2Data }: { co2Data: CO2Data[] }) {
  return (
    <div className="space-y-6">
      <div>
        <h4 className="text-sm font-semibold text-white mb-3">Tendencia de CO₂ Evitado</h4>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={co2Data}>
              <defs>
                <linearGradient id="colorCO2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.8} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 12 }}
                tickFormatter={(value) =>
                  new Date(value).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
                }
              />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip
                formatter={(value: any) => [`${Number(value).toFixed(2)} kg`, 'CO₂ evitado']}
                labelFormatter={(value: any) => new Date(value).toLocaleDateString('es-ES')}
              />
              <Area
                type="monotone"
                dataKey="co2_avoided_kg"
                stroke="#10b981"
                fillOpacity={1}
                fill="url(#colorCO2)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div>
        <h4 className="text-sm font-semibold text-white mb-3">Relación: Tiempo Pantalla vs CO₂</h4>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={co2Data}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 12 }}
                tickFormatter={(value) =>
                  new Date(value).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
                }
              />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip
                labelFormatter={(value: any) => new Date(value).toLocaleDateString('es-ES')}
              />
              <Legend />
              <Line
                type="monotone"
                dataKey="co2_avoided_kg"
                stroke="#10b981"
                name="CO₂ (kg)"
                strokeWidth={2}
              />
              <Line
                type="monotone"
                dataKey="screen_time_hours"
                stroke="#3b82f6"
                name="Tiempo reducido (h)"
                strokeWidth={2}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

function ComparisonsTab({
  totalCO2Avoided,
  organizationId,
}: {
  totalCO2Avoided: number;
  organizationId?: string;
}) {
  const [comparisonData, setComparisonData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchComparisonData();
  }, [organizationId]);

  const fetchComparisonData = async () => {
    try {
      // No existe endpoint de leaderboard de CO₂: /api/leaderboard rankea por
      // family_xp/kid_coins, no por carbono. Sin datos reales la comparación
      // queda vacía y se muestra el estado honesto.
      setComparisonData([]);
    } catch (error) {
      console.error('Error fetching comparison data:', error);
      setComparisonData([]);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="text-center py-8 text-slate-500">Cargando comparaciones...</div>;
  }

  if (comparisonData.length === 0) {
    return (
      <div className="text-center py-8">
        <Calendar className="w-12 h-12 text-slate-600 mx-auto mb-4" />
        <p className="text-sm text-slate-500">
          Las comparaciones estarán disponibles cuando tengas datos de CO₂ acumulados.
        </p>
      </div>
    );
  }

  const maxCO2 = Math.max(...comparisonData.map((d) => d.co2));

  return (
    <div className="space-y-6">
      <div>
        <h4 className="text-sm font-semibold text-white mb-3">Comparación con otras familias</h4>
        <div className="space-y-3">
          {comparisonData.map((family, index) => (
            <div
              key={index}
              className={`flex items-center gap-3 ${family.isUser ? 'bg-emerald-500/10 border-2 border-emerald-400/50' : 'bg-white/[0.03]'} rounded-lg p-3`}
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-green-400 to-emerald-500 flex items-center justify-center text-white font-bold text-sm">
                {index + 1}
              </div>
              <div className="flex-1">
                <p
                  className={`text-sm font-medium ${family.isUser ? 'text-green-300' : 'text-white'}`}
                >
                  {family.name}
                  {family.isUser && ' (Tú)'}
                </p>
                <div className="mt-1 h-2 bg-white/[0.08] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-green-400 to-emerald-500 transition-all duration-500"
                    style={{ width: `${(family.co2 / maxCO2) * 100}%` }}
                  />
                </div>
              </div>
              <p className="text-sm font-semibold text-slate-300">{family.co2.toFixed(2)} kg</p>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-blue-500/10 rounded-lg p-4 border border-blue-500/30">
        <h4 className="text-sm font-semibold text-blue-300 mb-2">Impacto Regional</h4>
        <p className="text-sm text-blue-300">
          Tu familia está en el top{' '}
          <span className="font-bold">
            {Math.round(
              (1 - comparisonData.findIndex((d) => d.isUser) / comparisonData.length) * 100
            )}
            %
          </span>{' '}
          de tu región en reducción de CO₂. ¡Sigue así!
        </p>
      </div>
    </div>
  );
}
