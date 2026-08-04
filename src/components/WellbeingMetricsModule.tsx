import { useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import { EnterpriseBrandClient } from '../types';
import { Activity, HeartPulse, TrendingUp, ShieldAlert, Award, Clock } from 'lucide-react';

interface WellbeingMetricsModuleProps {
  selectedClient: EnterpriseBrandClient;
}

export default function WellbeingMetricsModule({ selectedClient }: WellbeingMetricsModuleProps) {
  const [timeframe, setTimeframe] = useState<'1M' | '3M' | '6M'>('6M');

  // Trend data over 6 months
  const monthlyTrendData = [
    { month: 'Feb', focusHours: 4200, burnoutRisk: 48, ergonomicPausas: 1800 },
    { month: 'Mar', focusHours: 5600, burnoutRisk: 41, ergonomicPausas: 3100 },
    { month: 'Abr', focusHours: 7200, burnoutRisk: 34, ergonomicPausas: 4900 },
    { month: 'May', focusHours: 9100, burnoutRisk: 26, ergonomicPausas: 6200 },
    { month: 'Jun', focusHours: 11400, burnoutRisk: 19, ergonomicPausas: 7800 },
    { month: 'Jul', focusHours: selectedClient.activeFocusHours || 14200, burnoutRisk: Math.max(10, 100 - selectedClient.complianceIndex), ergonomicPausas: selectedClient.ergonomicPausasCompleted || 8900 }
  ];

  // Departmental breakdown data
  const departmentData = [
    { department: 'Ingeniería / IT', pausasCompleted: 3400, burnoutScore: 14, focusHours: 4800 },
    { department: 'Ventas & Mktg', pausasCompleted: 2100, burnoutScore: 22, focusHours: 3100 },
    { department: 'Recursos Humanos', pausasCompleted: 1900, burnoutScore: 11, focusHours: 2400 },
    { department: 'Operaciones', pausasCompleted: 1500, burnoutScore: 28, focusHours: 2900 },
    { department: 'Personal Médico', pausasCompleted: 2800, burnoutScore: 18, focusHours: 3600 },
  ];

  // Digital Usage Composition
  const digitalTimeDistribution = [
    { name: 'Enfoque Profundo (Deep Work)', value: 52, color: '#f97316' }, // orange-500
    { name: 'Reuniones Asíncronas', value: 22, color: '#3b82f6' }, // blue-500
    { name: 'Pausas Ergonómicas Activas', value: 16, color: '#10b981' }, // emerald-500
    { name: 'Distracción / Pantallas Pasivas', value: 10, color: '#94a3b8' }, // slate-400
  ];

  return (
    <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="wellbeing-metrics-module">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-orange-50 border border-orange-100 rounded-2xl text-orange-600">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Módulo Visual de Métricas de Salud Ocupacional: {selectedClient.brandName}
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Monitoreo analítico de horas de enfoque profundo, pausas ergonómicas y curvas de reducción de burnout.
            </p>
          </div>
        </div>

        {/* Timeframe buttons */}
        <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-mono font-bold">
          {(['1M', '3M', '6M'] as const).map((tf) => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                timeframe === tf ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {/* CHARTS GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* CHART 1: FOCUS HOURS vs BURNOUT RISK TREND (8 COLS) */}
        <div className="lg:col-span-8 bg-slate-50 p-5 rounded-2xl border border-slate-200/80 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-orange-500" />
              <h4 className="text-xs font-extrabold uppercase font-mono text-slate-800">
                Evolución de Enfoque Profundo (Hs) vs Riesgo de Burnout (%)
              </h4>
            </div>
            <span className="text-[10px] font-mono text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
              -34% Burnout
            </span>
          </div>

          <div className="h-64 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorFocus" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorBurnout" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderRadius: '12px', border: 'none', color: '#fff', fontSize: '11px' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                <Area type="monotone" dataKey="focusHours" name="Horas Enfoque" stroke="#f97316" fillOpacity={1} fill="url(#colorFocus)" strokeWidth={2.5} />
                <Area type="monotone" dataKey="burnoutRisk" name="Riesgo Burnout %" stroke="#ef4444" fillOpacity={1} fill="url(#colorBurnout)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* CHART 2: DIGITAL TIME DISTRIBUTION (4 COLS) */}
        <div className="lg:col-span-4 bg-slate-50 p-5 rounded-2xl border border-slate-200/80 space-y-3 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-extrabold uppercase font-mono text-slate-800 flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-500" />
              Distribución de Jornada
            </h4>
          </div>

          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={digitalTimeDistribution}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={75}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {digitalTimeDistribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderRadius: '12px', color: '#fff', fontSize: '11px' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-1 text-[11px] font-sans">
            {digitalTimeDistribution.map((item, idx) => (
              <div key={idx} className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="text-slate-600 truncate max-w-[140px]">{item.name}</span>
                </div>
                <span className="font-mono font-bold text-slate-800">{item.value}%</span>
              </div>
            ))}
          </div>
        </div>

        {/* CHART 3: DEPARTMENTAL COMPARISON (12 COLS) */}
        <div className="lg:col-span-12 bg-slate-50 p-5 rounded-2xl border border-slate-200/80 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-extrabold uppercase font-mono text-slate-800 flex items-center gap-2">
              <HeartPulse className="w-4 h-4 text-emerald-600" />
              Pausas Ergonómicas Completadas por Departamento
            </h4>
            <span className="text-[10px] font-mono text-slate-500 font-bold">
              Total: {selectedClient.ergonomicPausasCompleted.toLocaleString()} pausas
            </span>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={departmentData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="department" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', borderRadius: '12px', color: '#fff', fontSize: '11px' }}
                />
                <Bar dataKey="pausasCompleted" name="Pausas Ergonómicas" fill="#10b981" radius={[8, 8, 0, 0]} />
                <Bar dataKey="focusHours" name="Horas Enfoque" fill="#f97316" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

      </div>
    </div>
  );
}
