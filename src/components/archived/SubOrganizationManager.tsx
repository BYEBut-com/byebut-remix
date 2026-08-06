import { useState } from 'react';
import { Building, Plus, Users, Shield, CheckCircle2, Globe, Settings, Lock } from 'lucide-react';
import confetti from 'canvas-confetti';

interface SubOrg {
  id: string;
  name: string;
  code: string;
  country: string;
  flag: string;
  assignedSeats: number;
  subAdminEmail: string;
  nightCurfewActive: boolean;
  dataIsolationLevel: 'STRICT_MULTI_TENANT' | 'SHARED_VAULT';
}

export default function SubOrganizationManager() {
  const [subOrgs, setSubOrgs] = useState<SubOrg[]>([]);

  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [newOrgName, setNewOrgName] = useState<string>('');
  const [newOrgCode, setNewOrgCode] = useState<string>('');
  const [newSeats, setNewSeats] = useState<number>(100);
  const [newSubAdminEmail, setNewSubAdminEmail] = useState<string>('');
  const [newCountry, setNewCountry] = useState<string>('México');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const handleCreateSubOrg = () => {
    if (!newOrgName.trim() || !newSubAdminEmail.trim()) return;

    const created: SubOrg = {
      id: `sub_${Date.now()}`,
      name: newOrgName,
      code: newOrgCode || `ORG-${Math.floor(Math.random() * 900 + 100)}`,
      country: newCountry,
      flag: newCountry === 'México' ? '🇲🇽' : newCountry === 'Brasil' ? '🇧🇷' : newCountry === 'España' ? '🇪🇸' : '🇦🇷',
      assignedSeats: newSeats,
      subAdminEmail: newSubAdminEmail,
      nightCurfewActive: true,
      dataIsolationLevel: 'STRICT_MULTI_TENANT'
    };

    setSubOrgs(prev => [...prev, created]);
    setShowCreateModal(false);
    setNewOrgName('');
    setNewOrgCode('');
    setNewSubAdminEmail('');

    setSaveNotice(`¡Sub-organización "${created.name}" creada e independizada correctamente!`);
    confetti({ particleCount: 35, spread: 50, origin: { y: 0.7 } });
    setTimeout(() => setSaveNotice(null), 3500);
  };

  const toggleCurfew = (id: string) => {
    setSubOrgs(prev => prev.map(s => s.id === id ? { ...s, nightCurfewActive: !s.nightCurfewActive } : s));
  };

  return (
    <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="sub-organization-manager">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-orange-50 border border-orange-100 rounded-2xl text-orange-600">
            <Building className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Gestor de Sub-Organizaciones & Filiales Regionales (Multi-Tenant HQ)
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Cree y administre entornos de salud independientes para filiales locales, plantas industriales o departamentos con administradores propios.
            </p>
          </div>
        </div>

        <button
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2 bg-slate-900 hover:bg-slate-950 text-white font-mono font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4 text-orange-400" />
          Nueva Sub-Organización
        </button>
      </div>

      {saveNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-sans text-emerald-900 flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{saveNotice}</span>
        </div>
      )}

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white p-6 rounded-3xl max-w-md w-full border border-slate-200 shadow-2xl space-y-4 animate-scaleUp text-left">
            <h4 className="text-base font-black font-display text-slate-900">Crear Filial / Sub-Organización</h4>
            <div className="space-y-3 text-xs font-sans">
              <div>
                <label className="font-mono font-bold text-slate-700 block mb-1">Nombre de la Filial o Planta:</label>
                <input
                  type="text"
                  placeholder="Ej: Mercado Libre — Centro de Distribución Querétaro"
                  value={newOrgName}
                  onChange={(e) => setNewOrgName(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-mono font-bold text-slate-700 block mb-1">Código Interno:</label>
                  <input
                    type="text"
                    placeholder="MX-QRO-01"
                    value={newOrgCode}
                    onChange={(e) => setNewOrgCode(e.target.value)}
                    className="w-full p-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="font-mono font-bold text-slate-700 block mb-1">País Sede:</label>
                  <select
                    value={newCountry}
                    onChange={(e) => setNewCountry(e.target.value)}
                    className="w-full p-2 rounded-xl border border-slate-300"
                  >
                    <option value="México">México 🇲🇽</option>
                    <option value="Argentina">Argentina 🇦🇷</option>
                    <option value="Brasil">Brasil 🇧🇷</option>
                    <option value="España">España 🇪🇸</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-mono font-bold text-slate-700 block mb-1">Email del Administrador Local:</label>
                <input
                  type="email"
                  placeholder="rrhh.local@empresa.com"
                  value={newSubAdminEmail}
                  onChange={(e) => setNewSubAdminEmail(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="font-mono font-bold text-slate-700 block mb-1">Cupo de Licencias (Seats):</label>
                <input
                  type="number"
                  value={newSeats}
                  onChange={(e) => setNewSeats(Number(e.target.value))}
                  className="w-full p-2 rounded-xl border border-slate-300 font-mono"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-xs font-mono text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleCreateSubOrg}
                className="px-4 py-2 text-xs font-mono font-bold bg-orange-600 hover:bg-orange-700 text-white rounded-xl shadow-md cursor-pointer"
              >
                Guardar Sub-Organización
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sub Organizations Roster */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-sans text-xs">
        {subOrgs.map((sub) => (
          <div
            key={sub.id}
            className="p-5 bg-slate-50 rounded-2xl border border-slate-200/90 hover:border-slate-300 transition-all space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xl">{sub.flag}</span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-700">
                {sub.code}
              </span>
            </div>

            <div>
              <h4 className="font-bold text-slate-900 text-xs font-display">{sub.name}</h4>
              <p className="text-[11px] text-slate-500 font-sans">{sub.subAdminEmail}</p>
            </div>

            <div className="pt-2 border-t border-slate-200 space-y-2 text-[11px]">
              <div className="flex justify-between text-slate-600 font-mono">
                <span>Licencias Asignadas:</span>
                <span className="font-bold text-slate-900">{sub.assignedSeats} seats</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-600">Toque de Queda Nocturno:</span>
                <button
                  onClick={() => toggleCurfew(sub.id)}
                  className={`px-2.5 py-0.5 rounded font-mono text-[10px] font-bold cursor-pointer transition-colors ${
                    sub.nightCurfewActive ? 'bg-emerald-100 text-emerald-900 border border-emerald-300' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {sub.nightCurfewActive ? 'ACTIVADO' : 'DESACTIVADO'}
                </button>
              </div>

              <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono pt-1">
                <span className="flex items-center gap-1">
                  <Lock className="w-3 h-3 text-slate-400" /> Aislamiento de Datos
                </span>
                <span className="text-indigo-600 font-bold">STRICT_TENANT</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
