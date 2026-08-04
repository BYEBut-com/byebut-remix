/**
 * SchoolClassroomPanel.tsx
 * Panel del docente para control de aula
 * Botón central: "INICIAR CLASE" / "FINALIZAR CLASE"
 */

import { useState, useEffect } from 'react';
import {
  Play, Square, Users, Wifi, WifiOff, AlertCircle, CheckCircle2,
  Clock, Loader2, RefreshCw, Monitor, Bell
} from 'lucide-react';
import { useParams, useNavigate } from 'react-router-dom';

// ─── Types ──────────────────────────────────────────────────────────────────

interface StudentDevice {
  id: string;
  deviceId: string;
  studentName?: string;
  lastSeenAt?: string;
  status: 'online' | 'offline' | 'blocked';
}

interface ClassSession {
  id: string;
  classroomId: string;
  teacherId: string;
  teacherName: string;
  startedAt: string;
  endedAt?: string;
  isActive: boolean;
}

interface ClassroomData {
  id: string;
  name: string;
  grade?: string;
  subject?: string;
  activeSession?: ClassSession;
  devices: StudentDevice[];
}

// ─── API Calls (mock - reemplazar con fetch real) ──────────────────────────

async function fetchClassroomData(classroomId: string): Promise<ClassroomData> {
  // Mock - en producción: fetch(`/api/schools/classrooms/${classroomId}`)
  return {
    id: classroomId,
    name: 'Aula 5to A',
    grade: '5to',
    subject: 'Matemática',
    activeSession: undefined,
    devices: [
      {
        id: '1',
        deviceId: 'device-001',
        studentName: 'Juan Pérez',
        lastSeenAt: new Date().toISOString(),
        status: 'online'
      },
      {
        id: '2',
        deviceId: 'device-002',
        studentName: 'María González',
        lastSeenAt: new Date(Date.now() - 120000).toISOString(),
        status: 'online'
      },
      {
        id: '3',
        deviceId: 'device-003',
        studentName: 'Pedro Rodríguez',
        lastSeenAt: new Date(Date.now() - 300000).toISOString(),
        status: 'offline'
      }
    ]
  };
}

async function startClassSession(classroomId: string): Promise<ClassSession> {
  // Mock - en producción: POST /api/schools/sessions
  return {
    id: `session-${Date.now()}`,
    classroomId,
    teacherId: 'teacher-1',
    teacherName: 'Prof. María González',
    startedAt: new Date().toISOString(),
    isActive: true
  };
}

async function endClassSession(sessionId: string): Promise<void> {
  // Mock - en producción: DELETE /api/schools/sessions/:id
  await new Promise(resolve => setTimeout(resolve, 500));
}

// ─── Helper Functions ───────────────────────────────────────────────────────

function formatTimeAgo(isoDate?: string): string {
  if (!isoDate) return 'nunca';
  const seconds = Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000);
  if (seconds < 60) return `hace ${seconds}s`;
  if (seconds < 3600) return `hace ${Math.floor(seconds / 60)}m`;
  return `hace ${Math.floor(seconds / 3600)}h`;
}

function formatDuration(startedAt: string): string {
  const seconds = Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  
  if (hours > 0) {
    return `${hours}h ${remainingMinutes}m`;
  }
  return `${minutes}m`;
}

// ─── Device Status Card ─────────────────────────────────────────────────────

function DeviceCard({ device }: { device: StudentDevice }) {
  const StatusIcon = device.status === 'online' ? Wifi : device.status === 'offline' ? WifiOff : AlertCircle;
  const statusColor =
    device.status === 'online' ? 'text-green-400'
    : device.status === 'offline' ? 'text-slate-500'
    : 'text-red-400';
  const statusBg =
    device.status === 'online' ? 'bg-green-500/10 border-green-500/30'
    : device.status === 'offline' ? 'bg-slate-800/40 border-slate-700/50'
    : 'bg-red-500/10 border-red-500/30';

  return (
    <div
      className={`flex items-center gap-3 p-3 rounded-xl border transition-all duration-200 ${statusBg}`}
    >
      <StatusIcon className={`w-5 h-5 ${statusColor} flex-shrink-0`} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-white truncate">
          {device.studentName || 'Sin nombre'}
        </p>
        <p className="text-xs text-slate-400 truncate">
          {device.deviceId} · {formatTimeAgo(device.lastSeenAt)}
        </p>
      </div>
      {device.status === 'blocked' && (
        <div className="px-2 py-1 bg-red-500/20 rounded-md">
          <p className="text-xs font-bold text-red-300">Bloqueado</p>
        </div>
      )}
    </div>
  );
}

// ─── Main Component ─────────────────────────────────────────────────────────

export default function SchoolClassroomPanel() {
  const { classroomId } = useParams<{ classroomId: string }>();
  const navigate = useNavigate();
  const [classroom, setClassroom] = useState<ClassroomData | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alertCount, setAlertCount] = useState(0);

  // Polling automático cada 15s
  useEffect(() => {
    if (!classroomId) return;

    const loadData = async () => {
      try {
        const data = await fetchClassroomData(classroomId);
        setClassroom(data);
        
        // Contar alertas (dispositivos offline durante clase activa)
        if (data.activeSession) {
          const offlineCount = data.devices.filter(d => d.status === 'offline').length;
          setAlertCount(offlineCount);
        } else {
          setAlertCount(0);
        }
        
        setError(null);
      } catch (err) {
        setError('Error al cargar datos del aula');
      } finally {
        setLoading(false);
      }
    };

    loadData();
    const interval = setInterval(loadData, 15000); // Poll cada 15s

    return () => clearInterval(interval);
  }, [classroomId]);

  const handleStartClass = async () => {
    if (!classroomId) return;
    
    setActionLoading(true);
    try {
      const session = await startClassSession(classroomId);
      setClassroom(prev => prev ? { ...prev, activeSession: session } : prev);
      setError(null);
    } catch (err) {
      setError('Error al iniciar la clase');
    } finally {
      setActionLoading(false);
    }
  };

  const handleEndClass = async () => {
    if (!classroom?.activeSession) return;
    
    setActionLoading(true);
    try {
      await endClassSession(classroom.activeSession.id);
      setClassroom(prev => prev ? { ...prev, activeSession: undefined } : prev);
      setError(null);
      setAlertCount(0);
    } catch (err) {
      setError('Error al terminar la clase');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-teal-400 animate-spin" />
      </div>
    );
  }

  if (!classroom) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center p-6">
        <div className="text-center">
          <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-white mb-2">Aula no encontrada</h2>
          <p className="text-slate-400 text-sm mb-6">
            No se pudo cargar la información del aula
          </p>
          <button
            onClick={() => navigate('/school-dashboard')}
            className="px-6 py-3 bg-teal-500 hover:bg-teal-600 text-white font-semibold rounded-xl transition-colors"
          >
            Volver al dashboard
          </button>
        </div>
      </div>
    );
  }

  const isClassActive = !!classroom.activeSession;
  const onlineDevices = classroom.devices.filter(d => d.status === 'online').length;
  const totalDevices = classroom.devices.length;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-black text-white mb-2">{classroom.name}</h1>
            <p className="text-slate-400">
              {classroom.grade && `${classroom.grade} · `}
              {classroom.subject || 'Sin materia'}
            </p>
          </div>
          <button
            onClick={() => navigate('/school-dashboard')}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold rounded-lg transition-colors"
          >
            ← Dashboard
          </button>
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-center gap-3 p-4 bg-red-950/40 border border-red-500/30 rounded-xl">
            <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
            <p className="text-sm text-red-300">{error}</p>
          </div>
        )}

        {/* Devices Counter */}
        <div className="flex items-center justify-between p-5 bg-slate-900/60 backdrop-blur border border-slate-800 rounded-2xl">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-teal-500/10 flex items-center justify-center">
              <Monitor className="w-6 h-6 text-teal-400" />
            </div>
            <div>
              <p className="text-2xl font-black text-white">{onlineDevices}/{totalDevices}</p>
              <p className="text-xs text-slate-400">Dispositivos conectados</p>
            </div>
          </div>
          {alertCount > 0 && (
            <div className="flex items-center gap-2 px-3 py-2 bg-red-500/10 border border-red-500/30 rounded-lg">
              <Bell className="w-4 h-4 text-red-400" />
              <span className="text-sm font-bold text-red-300">{alertCount} alertas</span>
            </div>
          )}
        </div>

        {/* Main Control Button */}
        <div className="relative">
          {isClassActive && classroom.activeSession && (
            <div className="absolute -top-2 left-1/2 -translate-x-1/2 px-4 py-1 bg-emerald-500/20 border border-emerald-500/40 rounded-full">
              <p className="text-xs font-bold text-emerald-300 flex items-center gap-2">
                <Clock className="w-3 h-3" />
                Clase activa · {formatDuration(classroom.activeSession.startedAt)}
              </p>
            </div>
          )}
          
          <button
            onClick={isClassActive ? handleEndClass : handleStartClass}
            disabled={actionLoading}
            className={`w-full py-12 px-8 rounded-3xl font-black text-3xl shadow-2xl transition-all duration-300 flex items-center justify-center gap-4 group relative overflow-hidden ${
              isClassActive
                ? 'bg-gradient-to-r from-red-600 to-red-500 hover:from-red-700 hover:to-red-600 text-white'
                : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white'
            } ${actionLoading ? 'opacity-50 cursor-not-allowed' : 'hover:scale-[1.02] active:scale-95 cursor-pointer'}`}
          >
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000" />
            {actionLoading ? (
              <Loader2 className="w-10 h-10 animate-spin" />
            ) : isClassActive ? (
              <>
                <Square className="w-10 h-10" />
                FINALIZAR CLASE
              </>
            ) : (
              <>
                <Play className="w-10 h-10" />
                INICIAR CLASE
              </>
            )}
          </button>

          {isClassActive && (
            <p className="text-center text-xs text-slate-500 mt-3">
              Al finalizar la clase, todos los dispositivos volverán a su estado normal
            </p>
          )}
        </div>

        {/* Active Session Info */}
        {isClassActive && classroom.activeSession && (
          <div className="p-5 bg-emerald-950/30 border border-emerald-600/30 rounded-xl">
            <div className="flex items-center gap-2 mb-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              <p className="font-bold text-emerald-300">Clase en curso</p>
            </div>
            <p className="text-sm text-slate-400">
              Todos los dispositivos están bloqueados. Los alumnos solo pueden usar aplicaciones educativas aprobadas.
            </p>
          </div>
        )}

        {/* Devices List */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-teal-400" />
              Dispositivos del aula
            </h3>
            <button
              onClick={() => {
                // Recargar datos
                setLoading(true);
                fetchClassroomData(classroomId!).then(data => {
                  setClassroom(data);
                  setLoading(false);
                });
              }}
              className="p-2 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
            >
              <RefreshCw className="w-4 h-4 text-slate-400" />
            </button>
          </div>

          <div className="grid gap-3">
            {classroom.devices.length === 0 ? (
              <div className="text-center py-12 px-6 bg-slate-900/40 rounded-xl border border-slate-800">
                <Monitor className="w-12 h-12 text-slate-600 mx-auto mb-3" />
                <p className="text-slate-400 text-sm">No hay dispositivos registrados en esta aula</p>
              </div>
            ) : (
              classroom.devices.map(device => (
                <DeviceCard key={device.id} device={device} />
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
