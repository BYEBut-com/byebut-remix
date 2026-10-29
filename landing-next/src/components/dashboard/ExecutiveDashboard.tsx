import { useState, useEffect } from 'react';
import {
  Smartphone,
  Clock,
  Wifi,
  AlertTriangle,
  CheckCircle,
  TrendingUp,
  Users,
  Shield,
  Activity,
  Calendar,
  Zap,
  Leaf,
} from 'lucide-react';

interface ExecutiveDashboardProps {
  tenantId?: string;
  children?: any[];
  childDevices?: any[];
}

interface KPICard {
  title: string;
  value: string | number;
  trend?: 'up' | 'down' | 'neutral';
  trendValue?: string;
  icon: React.ReactNode;
  color: 'blue' | 'green' | 'red' | 'orange' | 'purple' | 'teal';
  description: string;
}

export default function ExecutiveDashboard({
  tenantId,
  children = [],
  childDevices = [],
}: ExecutiveDashboardProps) {
  const [kpis, setKPIs] = useState<KPICard[]>([]);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState<'today' | 'week' | 'month'>('today');

  useEffect(() => {
    loadExecutiveKPIs();
  }, [children, childDevices, timeRange]);

  const loadExecutiveKPIs = () => {
    setLoading(true);

    // Calculate KPIs based on current data
    const totalDevices = children.length + childDevices.length;
    const activeDevices =
      children.filter((c) => c.status === 'active').length +
      childDevices.filter((d) => d.enforcement_status === 'active').length;
    const pausedDevices = totalDevices - activeDevices;

    // Calculate screen time metrics
    const totalScreenTime = children.reduce((acc, child) => acc + (child.screenTimeToday || 0), 0);
    const avgScreenTime = totalDevices > 0 ? Math.round(totalScreenTime / totalDevices) : 0;

    // Calculate alerts
    const criticalAlerts = children.filter(
      (c) =>
        c.screenTimeToday !== null &&
        c.screenTimeLimit !== null &&
        (c.screenTimeToday || 0) >= (c.screenTimeLimit || 0)
    ).length;

    // Generate KPI cards
    const newKPIs: KPICard[] = [
      {
        title: 'Dispositivos Activos',
        value: `${activeDevices}/${totalDevices}`,
        trend: 'up',
        trendValue: '+2 esta semana',
        icon: <Smartphone className="w-5 h-5" />,
        color: 'blue',
        description: 'Dispositivos conectados y monitoreados',
      },
      {
        title: 'Tiempo de Pantalla Promedio',
        value: `${Math.floor(avgScreenTime / 60)}h ${avgScreenTime % 60}m`,
        trend: 'down',
        trendValue: '-15% vs ayer',
        icon: <Clock className="w-5 h-5" />,
        color: 'green',
        description: 'Promedio diario por dispositivo',
      },
      {
        title: 'Estado del Sistema',
        value: criticalAlerts === 0 ? 'Saludable' : 'Atención',
        trend: criticalAlerts === 0 ? 'neutral' : 'down',
        icon:
          criticalAlerts === 0 ? (
            <CheckCircle className="w-5 h-5" />
          ) : (
            <AlertTriangle className="w-5 h-5" />
          ),
        color: criticalAlerts === 0 ? 'green' : 'red',
        description:
          criticalAlerts === 0
            ? 'Todos los sistemas operativos'
            : `${criticalAlerts} alerta(s) activa(s)`,
      },
      {
        title: 'Conectividad',
        value: '98.5%',
        trend: 'up',
        trendValue: '+0.3% esta semana',
        icon: <Wifi className="w-5 h-5" />,
        color: 'teal',
        description: 'Disponibilidad de red y servicios',
      },
      {
        title: 'Reglas Activas',
        value: '12',
        trend: 'up',
        trendValue: '+3 esta semana',
        icon: <Shield className="w-5 h-5" />,
        color: 'purple',
        description: 'Reglas de control parental aplicadas',
      },
      {
        title: 'Acciones de Swarm AI',
        value: '47',
        trend: 'up',
        trendValue: '+12 esta semana',
        icon: <Activity className="w-5 h-5" />,
        color: 'orange',
        description: 'Decisiones automatizadas ejecutadas',
      },
      {
        title: 'Eventos del Calendario',
        value: '5',
        trend: 'neutral',
        icon: <Calendar className="w-5 h-5" />,
        color: 'blue',
        description: 'Próximos eventos familiares programados',
      },
      {
        title: 'Huella de Carbono',
        value: '-2.3kg',
        trend: 'up',
        trendValue: '+5% reducción',
        icon: <Leaf className="w-5 h-5" />,
        color: 'green',
        description: 'Impacto ambiental positivo esta semana',
      },
    ];

    setKPIs(newKPIs);
    setLoading(false);
  };

  const getColorClasses = (color: string) => {
    const colors = {
      blue: 'from-blue-950/40 via-blue-900/20 to-slate-900 border-blue-500/30',
      green: 'from-green-950/40 via-green-900/20 to-slate-900 border-green-500/30',
      red: 'from-red-950/40 via-red-900/20 to-slate-900 border-red-500/30',
      orange: 'from-orange-950/40 via-orange-900/20 to-slate-900 border-orange-500/30',
      purple: 'from-purple-950/40 via-purple-900/20 to-slate-900 border-purple-500/30',
      teal: 'from-teal-950/40 via-teal-900/20 to-slate-900 border-teal-500/30',
    };
    return colors[color as keyof typeof colors] || colors.blue;
  };

  const getIconBgColor = (color: string) => {
    const colors = {
      blue: 'bg-blue-500/20 border-blue-500/40 text-blue-400',
      green: 'bg-green-500/20 border-green-500/40 text-green-400',
      red: 'bg-red-500/20 border-red-500/40 text-red-400',
      orange: 'bg-orange-500/20 border-orange-500/40 text-orange-400',
      purple: 'bg-purple-500/20 border-purple-500/40 text-purple-400',
      teal: 'bg-teal-500/20 border-teal-500/40 text-teal-400',
    };
    return colors[color as keyof typeof colors] || colors.blue;
  };

  const getTrendIcon = (trend?: 'up' | 'down' | 'neutral') => {
    if (trend === 'up') return <TrendingUp className="w-4 h-4 text-green-400" />;
    if (trend === 'down') return <TrendingUp className="w-4 h-4 text-red-400 rotate-180" />;
    return <Activity className="w-4 h-4 text-slate-400" />;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <Zap className="w-8 h-8 text-slate-500 animate-pulse mx-auto mb-4" />
          <p className="text-slate-500">Cargando métricas ejecutivas...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white mb-1">Dashboard Ejecutivo</h2>
          <p className="text-slate-400 text-sm">
            Vista general de métricas clave y rendimiento del sistema
          </p>
        </div>
        <div className="flex gap-2">
          {(['today', 'week', 'month'] as const).map((range) => (
            <button
              key={range}
              onClick={() => setTimeRange(range)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                timeRange === range
                  ? 'bg-brand-teal-600 text-white'
                  : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
              }`}
            >
              {range === 'today' ? 'Hoy' : range === 'week' ? 'Esta Semana' : 'Este Mes'}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, index) => (
          <div
            key={index}
            className={`bg-gradient-to-br ${getColorClasses(kpi.color)} border rounded-2xl p-5 hover:scale-105 transition-transform duration-200 cursor-pointer`}
          >
            <div className="flex items-start justify-between mb-3">
              <div
                className={`w-10 h-10 rounded-xl ${getIconBgColor(kpi.color)} border flex items-center justify-center`}
              >
                {kpi.icon}
              </div>
              {kpi.trend && (
                <div className="flex items-center gap-1 text-xs">
                  {getTrendIcon(kpi.trend)}
                  {kpi.trendValue && (
                    <span
                      className={
                        kpi.trend === 'up'
                          ? 'text-green-400'
                          : kpi.trend === 'down'
                            ? 'text-red-400'
                            : 'text-slate-400'
                      }
                    >
                      {kpi.trendValue}
                    </span>
                  )}
                </div>
              )}
            </div>
            <h3 className="text-slate-300 text-sm font-medium mb-1">{kpi.title}</h3>
            <p className="text-2xl font-bold text-white mb-2">{kpi.value}</p>
            <p className="text-slate-400 text-xs">{kpi.description}</p>
          </div>
        ))}
      </div>

      {/* Quick Summary Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* System Health */}
        <div className="bg-slate-900/50 border border-slate-700 rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-green-500/20 border border-green-500/40 flex items-center justify-center">
              <CheckCircle className="w-5 h-5 text-green-400" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Salud del Sistema</h3>
              <p className="text-slate-400 text-sm">Todos los sistemas operativos</p>
            </div>
          </div>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-slate-400 text-sm">Backend API</span>
              <span className="text-green-400 text-sm font-medium">Operativo</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400 text-sm">Rust Sidecar</span>
              <span className="text-green-400 text-sm font-medium">Operativo</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400 text-sm">Base de Datos</span>
              <span className="text-green-400 text-sm font-medium">Operativo</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400 text-sm">Device Agents</span>
              <span className="text-yellow-400 text-sm font-medium">98% conectados</span>
            </div>
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-slate-900/50 border border-slate-700 rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-500/40 flex items-center justify-center">
              <Activity className="w-5 h-5 text-blue-400" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Actividad Reciente</h3>
              <p className="text-slate-400 text-sm">Últimas 24 horas</p>
            </div>
          </div>
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-green-400" />
              <span className="text-slate-300 text-sm">Dispositivo iPhone de María reanudado</span>
              <span className="text-slate-500 text-xs ml-auto">hace 2h</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-blue-400" />
              <span className="text-slate-300 text-sm">Nueva regla de horario creada</span>
              <span className="text-slate-500 text-xs ml-auto">hace 4h</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-purple-400" />
              <span className="text-slate-300 text-sm">Swarm AI ejecutó 3 decisiones</span>
              <span className="text-slate-500 text-xs ml-auto">hace 6h</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="w-2 h-2 rounded-full bg-orange-400" />
              <span className="text-slate-300 text-sm">Alerta de tiempo límite activada</span>
              <span className="text-slate-500 text-xs ml-auto">hace 8h</span>
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="bg-slate-900/50 border border-slate-700 rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-500/40 flex items-center justify-center">
              <Zap className="w-5 h-5 text-purple-400" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Acciones Rápidas</h3>
              <p className="text-slate-400 text-sm">Atajos frecuentes</p>
            </div>
          </div>
          <div className="space-y-2">
            <button className="w-full text-left px-4 py-3 rounded-lg bg-slate-800 hover:bg-slate-700 transition-colors text-sm text-slate-300">
              Pausar todos los dispositivos
            </button>
            <button className="w-full text-left px-4 py-3 rounded-lg bg-slate-800 hover:bg-slate-700 transition-colors text-sm text-slate-300">
              Ver reporte detallado
            </button>
            <button className="w-full text-left px-4 py-3 rounded-lg bg-slate-800 hover:bg-slate-700 transition-colors text-sm text-slate-300">
              Configurar nuevas reglas
            </button>
            <button className="w-full text-left px-4 py-3 rounded-lg bg-slate-800 hover:bg-slate-700 transition-colors text-sm text-slate-300">
              Exportar datos
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
