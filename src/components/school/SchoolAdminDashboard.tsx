/**
 * SchoolAdminDashboard.tsx
 * Panel del directivo - vista general de la institución
 */

import { useState, useEffect } from 'react';
import {
  Building2, Users, TrendingUp, AlertCircle, Clock, CheckCircle2,
  BarChart3, Loader2, Calendar, Monitor, ArrowRight
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { schoolsApi } from '../../lib/api';

// ─── Types ──────────────────────────────────────────────────────────────────

interface ClassroomSummary {
  id: string;
  name: string;
  teacherName: string;
  activeSession: boolean;
  devicesOnline: number;
  devicesTotal: number;
}

interface WeeklyReport {
  totalSessions: number;
  totalMinutes: number;
  totalDevices: number;
  period: {
    from: string;
    to: string;
  };
}

interface InstitutionData {
  id: string;
  name: string;
  studentCount: number;
  classrooms: ClassroomSummary[];
  weeklyReport?: WeeklyReport;
  pendingAlerts: number;
}

// ─── API Real ───────────────────────────────────────────────────────────────

async function fetchInstitutionData(institutionId: string): Promise<InstitutionData> {
  try {
    const res = await schoolsApi.getDashboard(institutionId);
    if (res.error || !res.data) {
      throw new Error(res.error || 'Failed to fetch institution data');
    }

    const data = res.data;
    
    return {
      id: data.institution.id,
      name: data.institution.name,
      studentCount: data.institution.studentCount,
      classrooms: data.classrooms.map((classroom: any) => ({
        id: classroom.id,
        name: classroom.name,
        teacherName: classroom.teacherName,
        activeSession: classroom.activeSession,
        devicesOnline: classroom.devicesOnline,
        devicesTotal: classroom.devicesTotal
      })),
      weeklyReport: {
        totalSessions: data.weeklyReport.totalSessions,
        totalMinutes: data.weeklyReport.totalMinutes,
        totalDevices: data.weeklyReport.totalDevices,
        period: {
          from: data.weeklyReport.period.from,
          to: data.weeklyReport.period.to
        }
      },
      pendingAlerts: data.pendingAlerts
    };
  } catch (error) {
    console.error('Error fetching institution data:', error);
    throw error;
  }
}

// ─── Metric Card ────────────────────────────────────────────────────────────

function MetricCard({
  icon: Icon,
  label,
  value,
  sublabel,
  color = 'teal'
}: {
  icon: any;
  label: string;
  value: string | number;
  sublabel?: string;
  color?: 'teal' | 'blue' | 'purple' | 'amber';
}) {
  const colorClasses = {
    teal: 'from-teal-500 to-emerald-500 text-teal-400',
    blue: 'from-blue-500 to-cyan-500 text-blue-400',
    purple: 'from-purple-500 to-pink-500 text-purple-400',
    amber: 'from-amber-500 to-orange-500 text-amber-400'
  };

  return (
    <div className="p-5 bg-slate-900/60 backdrop-blur border border-slate-800 rounded-2xl">
      <div className="flex items-start justify-between mb-3">
        <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${colorClasses[color].split(' ').slice(0, 2).join(' ')}/10 flex items-center justify-center`}>
          <Icon className={`w-6 h-6 ${colorClasses[color].split(' ').slice(2).join(' ')}`} />
        </div>
      </div>
      <p className="text-3xl font-black text-white mb-1">{value}</p>
      <p className="text-sm text-slate-400">{label}</p>
      {sublabel && <p className="text-xs text-slate-600 mt-1">{sublabel}</p>}
    </div>
  );
}

// ─── Classroom Card ─────────────────────────────────────────────────────────

function ClassroomCard({ classroom, onClick }: { classroom: ClassroomSummary; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="w-full p-4 bg-slate-900/40 border border-slate-800 hover:border-slate-700 rounded-xl transition-all duration-200 cursor-pointer group"
    >
      <div className="flex items-start justify-between mb-3">
        <div>
          <h4 className="font-bold text-white text-left mb-1 group-hover:text-teal-300 transition-colors">
            {classroom.name}
          </h4>
          <p className="text-xs text-slate-500 text-left">{classroom.teacherName}</p>
        </div>
        {classroom.activeSession && (
          <div className="px-2 py-1 bg-emerald-500/20 border border-emerald-500/40 rounded-md">
            <p className="text-xs font-bold text-emerald-300">En clase</p>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <Monitor className="w-4 h-4 text-slate-500" />
          <span className="text-sm text-slate-400">
            {classroom.devicesOnline}/{classroom.devicesTotal}
          </span>
        </div>
        <ArrowRight className="w-4 h-4 text-slate-600 ml-auto group-hover:text-teal-400 group-hover:translate-x-1 transition-all" />
      </div>
    </button>
  );
}

// ─── Main Component ─────────────────────────────────────────────────────────

export default function SchoolAdminDashboard() {
  const navigate = useNavigate();
  const [institution, setInstitution] = useState<InstitutionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Mock - en producción obtener del contexto de auth
  const institutionId = 'inst-1';

  useEffect(() => {
    const loadData = async () => {
      try {
        const data = await fetchInstitutionData(institutionId);
        setInstitution(data);
        setError(null);
      } catch (err) {
        setError('Error al cargar datos de la institución');
      } finally {
        setLoading(false);
      }
    };

    loadData();
    const interval = setInterval(loadData, 30000); // Refresh cada 30s

    return () => clearInterval(interval);
  }, [institutionId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-teal-400 animate-spin" />
      </div>
    );
  }

  if (!institution) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center p-6">
        <div className="text-center">
          <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-white mb-2">Error al cargar datos</h2>
          <p className="text-slate-400 text-sm">{error || 'Ocurrió un error inesperado'}</p>
        </div>
      </div>
    );
  }

  const activeSessions = institution.classrooms.filter(c => c.activeSession).length;
  const totalDevicesOnline = institution.classrooms.reduce((acc, c) => acc + c.devicesOnline, 0);
  const totalDevices = institution.classrooms.reduce((acc, c) => acc + c.devicesTotal, 0);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-black text-white mb-2">{institution.name}</h1>
            <p className="text-slate-400">{institution.studentCount} alumnos</p>
          </div>
          <button
            onClick={() => navigate('/school-setup')}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold rounded-lg transition-colors"
          >
            Configuración
          </button>
        </div>

        {/* Alerts */}
        {institution.pendingAlerts > 0 && (
          <div className="flex items-center gap-3 p-4 bg-amber-950/40 border border-amber-500/30 rounded-xl">
            <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-bold text-amber-300">
                {institution.pendingAlerts} alertas pendientes
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                Algunos dispositivos perdieron conexión durante la clase
              </p>
            </div>
            <button className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 rounded-lg text-xs font-semibold text-amber-300 transition-colors">
              Ver detalles
            </button>
          </div>
        )}

        {/* Resumen hoy */}
        <div>
          <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-teal-400" />
            Resumen de hoy
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <MetricCard
              icon={Clock}
              label="Clases activas"
              value={activeSessions}
              sublabel={`${institution.classrooms.length} aulas totales`}
              color="teal"
            />
            <MetricCard
              icon={Monitor}
              label="Dispositivos online"
              value={`${totalDevicesOnline}/${totalDevices}`}
              sublabel={`${Math.round((totalDevicesOnline / totalDevices) * 100)}% conectados`}
              color="blue"
            />
            <MetricCard
              icon={Users}
              label="Docentes activos"
              value={activeSessions}
              sublabel="En este momento"
              color="purple"
            />
            <MetricCard
              icon={CheckCircle2}
              label="Sesiones completadas"
              value={institution.weeklyReport?.totalSessions || 0}
              sublabel="Esta semana"
              color="amber"
            />
          </div>
        </div>

        {/* Aulas */}
        <div>
          <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
            <Building2 className="w-5 h-5 text-teal-400" />
            Aulas
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {institution.classrooms.map(classroom => (
              <ClassroomCard
                key={classroom.id}
                classroom={classroom}
                onClick={() => navigate(`/classroom/${classroom.id}`)}
              />
            ))}
          </div>
        </div>

        {/* Tendencias semanales */}
        {institution.weeklyReport && (
          <div>
            <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-teal-400" />
              Tendencias semanales
            </h2>
            <div className="p-6 bg-slate-900/60 backdrop-blur border border-slate-800 rounded-2xl">
              <div className="grid grid-cols-3 gap-6 mb-4">
                <div>
                  <p className="text-3xl font-black text-white mb-1">
                    {institution.weeklyReport.totalSessions}
                  </p>
                  <p className="text-sm text-slate-400">Sesiones totales</p>
                </div>
                <div>
                  <p className="text-3xl font-black text-white mb-1">
                    {Math.round(institution.weeklyReport.totalMinutes / 60)}h
                  </p>
                  <p className="text-sm text-slate-400">Tiempo de clase</p>
                </div>
                <div>
                  <p className="text-3xl font-black text-white mb-1">
                    {institution.weeklyReport.totalDevices}
                  </p>
                  <p className="text-sm text-slate-400">Dispositivos activos</p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Calendar className="w-3.5 h-3.5" />
                <span>
                  Período: {new Date(institution.weeklyReport.period.from).toLocaleDateString()} -{' '}
                  {new Date(institution.weeklyReport.period.to).toLocaleDateString()}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
