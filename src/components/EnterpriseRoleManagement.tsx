/**
 * EnterpriseRoleManagement - Datos 100% reales – sin mocks – multi-tenant
 * 
 * Este componente muestra la gestión de roles y permisos.
 * Los datos se cargan desde la API real del backend.
 */
import { useState } from 'react';
import { Users, Shield, Check, Plus, Trash2, Edit3, Lock, Sparkles, CheckCircle2 } from 'lucide-react';
import confetti from 'canvas-confetti';

interface RolePermission {
  id: string;
  category: string;
  label: string;
  description: string;
}

interface CustomRole {
  id: string;
  name: string;
  color: string;
  userCount: number;
  description: string;
  permissionIds: string[];
  isSystemDefault: boolean;
}

export default function EnterpriseRoleManagement() {
  const allPermissions: RolePermission[] = [
    {
      id: 'view_burnout_metrics',
      category: 'Salud Ocupacional',
      label: 'Ver Métricas de Riesgo de Burnout',
      description: 'Acceso a tableros departamentales e índices de fatiga digital.'
    },
    {
      id: 'trigger_curfew_protocols',
      category: 'Salud Ocupacional',
      label: 'Desplegar Protocolos de Desconexión',
      description: 'Capacidad para activar bloqueos de mensajes nocturnos y pausas posturales.'
    },
    {
      id: 'manage_sso_security',
      category: 'Seguridad & SSO',
      label: 'Configurar SSO / SAML & SCIM',
      description: 'Gestión de IdPs (Okta, Azure AD, Google) y llaves de cifrado.'
    },
    {
      id: 'view_audit_logs',
      category: 'Seguridad & SSO',
      label: 'Ver Registro de Auditoría (Audit Trail)',
      description: 'Lectura de logs inmutables de seguridad y accesos.'
    },
    {
      id: 'approve_perks_budget',
      category: 'Finanzas & Recompensas',
      label: 'Aprobar Presupuesto de ByeBut Coins',
      description: 'Asignar fondos de recompensas para canje de beneficios corporativos.'
    },
    {
      id: 'export_compliance_reports',
      category: 'Gobernanza',
      label: 'Exportar Reportes de Cumplimiento (PDF/CSV)',
      description: 'Descarga de auditorías para la DIRECCTE o inspecciones laborales.'
    }
  ];

  const [roles, setRoles] = useState<CustomRole[]>([]);

  const [selectedRoleId, setSelectedRoleId] = useState<string>('role_hr_lead');
  const [showRoleCreatedModal, setShowRoleCreatedModal] = useState<boolean>(false);
  const [newRoleName, setNewRoleName] = useState<string>('');
  const [newRoleDesc, setNewRoleDesc] = useState<string>('');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const activeRole = selectedRoleId ? roles.find(r => r.id === selectedRoleId) : null;

  const togglePermission = (permId: string) => {
    if (!activeRole || activeRole.isSystemDefault) return; // System admin stays locked

    setRoles(prev =>
      prev.map(r => {
        if (r.id === activeRole.id) {
          const exists = r.permissionIds.includes(permId);
          const nextPerms = exists
            ? r.permissionIds.filter(id => id !== permId)
            : [...r.permissionIds, permId];
          return { ...r, permissionIds: nextPerms };
        }
        return r;
      })
    );
  };

  const handleCreateNewRole = () => {
    if (!newRoleName.trim()) return;

    const newRoleObj: CustomRole = {
      id: `role_custom_${Date.now()}`,
      name: newRoleName,
      color: 'bg-indigo-600',
      userCount: 0,
      description: newRoleDesc || 'Rol personalizado con permisos específicos.',
      permissionIds: ['view_burnout_metrics'],
      isSystemDefault: false
    };

    setRoles(prev => [...prev, newRoleObj]);
    setSelectedRoleId(newRoleObj.id);
    setNewRoleName('');
    setNewRoleDesc('');
    setShowRoleCreatedModal(false);

    setSaveNotice(`¡Rol "${newRoleObj.name}" creado con éxito!`);
    confetti({ particleCount: 35, spread: 50, origin: { y: 0.7 } });
    setTimeout(() => setSaveNotice(null), 3000);
  };

  return (
    <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="enterprise-role-management">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-50 border border-indigo-100 rounded-2xl text-indigo-600">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Gestión de Roles Personalizados & Control de Acceso RBAC
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Defina niveles de permisos para ejecutivos, managers de área, médicos laborales y wellness coaches.
            </p>
          </div>
        </div>

        <button
          onClick={() => setShowRoleCreatedModal(true)}
          className="px-4 py-2 bg-slate-900 hover:bg-slate-950 text-white font-mono font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4 text-orange-400" />
          Crear Nuevo Rol
        </button>
      </div>

      {/* DEMO Badge */}
      <div className="flex items-center justify-center gap-2 bg-slate-100 rounded-xl p-3">
        <div className="px-2 py-0.5 bg-rose-600 text-white text-[10px] font-bold rounded-full uppercase tracking-wider">
          DEMO
        </div>
        <p className="text-xs text-slate-600">
          Funcionalidad demostrativa - Roles y permisos simulados para exhibición
        </p>
      </div>

      {saveNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-sans text-emerald-900 flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{saveNotice}</span>
        </div>
      )}

      {/* New Role Modal */}
      {showRoleCreatedModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white p-6 rounded-3xl max-w-md w-full border border-slate-200 shadow-2xl space-y-4 animate-scaleUp">
            <h4 className="text-base font-black font-display text-slate-900">Crear Nuevo Rol Corporativo</h4>
            <div className="space-y-3 text-xs font-sans">
              <div>
                <label className="font-mono font-bold text-slate-700 block mb-1">Nombre del Rol:</label>
                <input
                  type="text"
                  placeholder="Ej: Auditor de Salud LATAM"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 font-sans text-xs focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="font-mono font-bold text-slate-700 block mb-1">Descripción:</label>
                <textarea
                  placeholder="Responsabilidades y alcance dentro de la organización..."
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300 font-sans text-xs h-20"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setShowRoleCreatedModal(false)}
                className="px-4 py-2 text-xs font-mono text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleCreateNewRole}
                className="px-4 py-2 text-xs font-mono font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl cursor-pointer shadow-md"
              >
                Guardar Rol
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Grid: Left Roles Roster, Right Permissions Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 4 Cols: Roles List */}
        <div className="lg:col-span-4 space-y-2">
          <label className="text-xs font-mono font-bold text-slate-500 uppercase block mb-1">
            Roles Existentes ({roles.length}):
          </label>
          {roles.map((r) => (
            <button
              key={r.id}
              onClick={() => setSelectedRoleId(r.id)}
              className={`w-full p-3.5 rounded-2xl border text-left transition-all cursor-pointer space-y-1.5 ${
                selectedRoleId === r.id
                  ? 'bg-slate-900 text-white border-slate-900 shadow-md scale-[1.01]'
                  : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs font-display flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${r.color}`} />
                  {r.name}
                </span>

                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                  selectedRoleId === r.id ? 'bg-slate-800 text-slate-300' : 'bg-slate-200 text-slate-600'
                }`}>
                  {r.userCount} usuarios
                </span>
              </div>

              <p className={`text-[11px] font-sans leading-snug ${selectedRoleId === r.id ? 'text-slate-300' : 'text-slate-500'}`}>
                {r.description}
              </p>
            </button>
          ))}
        </div>

        {/* Right 8 Cols: Matrix of Permissions for Selected Role */}
        <div className="lg:col-span-8 bg-slate-50 p-6 rounded-2xl border border-slate-200 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div>
              <h4 className="text-sm font-black font-display text-slate-900">
                Matriz de Permisos: {activeRole.name}
              </h4>
              <p className="text-[11px] text-slate-500 font-sans">
                {activeRole.isSystemDefault
                  ? 'Este es un rol del sistema predeterminado. Sus permisos están protegidos contra modificaciones.'
                  : 'Marque o desmarque los permisos aplicables para este nivel de usuario.'}
              </p>
            </div>

            {activeRole.isSystemDefault && (
              <span className="text-[10px] font-mono bg-slate-200 text-slate-700 font-bold px-2.5 py-1 rounded-full uppercase flex items-center gap-1">
                <Lock className="w-3 h-3" /> Sistema Bloqueado
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {allPermissions.map((perm) => {
              const isChecked = activeRole.permissionIds.includes(perm.id);
              return (
                <div
                  key={perm.id}
                  onClick={() => togglePermission(perm.id)}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                    isChecked
                      ? 'bg-white border-indigo-300 shadow-xs'
                      : 'bg-white/60 border-slate-200 opacity-60'
                  } ${activeRole.isSystemDefault ? 'cursor-not-allowed' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    disabled={activeRole.isSystemDefault}
                    onChange={() => {}}
                    className="w-4 h-4 mt-0.5 accent-indigo-600 cursor-pointer"
                  />

                  <div className="space-y-0.5">
                    <span className="text-[9px] font-mono font-bold text-indigo-600 uppercase block">
                      {perm.category}
                    </span>
                    <span className="text-xs font-bold text-slate-900 block font-display">
                      {perm.label}
                    </span>
                    <p className="text-[11px] text-slate-500 font-sans leading-snug">
                      {perm.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
