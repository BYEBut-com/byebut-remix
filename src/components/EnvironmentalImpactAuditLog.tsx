import { useState } from 'react';
import { ShieldCheck, FileText, Download, Calendar, Filter, Sparkles, CheckCircle2, Lock, ArrowUpRight, Search, FileSpreadsheet, RefreshCw } from 'lucide-react';
import confetti from 'canvas-confetti';

interface AuditEntry {
  id: string;
  quarter: string;
  year: number;
  co2SavedTn: number;
  scope2KwhSaved: number;
  scope3CommuteKmAvoided: number;
  regulatoryStandard: 'CSRD' | 'GHG_PROTOCOL' | 'GRI' | 'ISO_14064';
  verificationHash: string;
  auditorStatus: 'Audited & Verified' | 'Filing Pending' | 'Under Review';
  auditorFirm: string;
  filingDate: string;
}

export default function EnvironmentalImpactAuditLog() {
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [selectedStandard, setSelectedStandard] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [notification, setNotification] = useState<string | null>(null);

  const initialAuditEntries: AuditEntry[] = [
    {
      id: 'AUD-2026-Q2-984',
      quarter: 'Q2 (Abr - Jun)',
      year: 2026,
      co2SavedTn: 14.8,
      scope2KwhSaved: 12450,
      scope3CommuteKmAvoided: 48200,
      regulatoryStandard: 'CSRD',
      verificationHash: '0x8f3a...4e91c7a2b',
      auditorStatus: 'Filing Pending',
      auditorFirm: 'Deloitte ESG Assurance',
      filingDate: '2026-07-01'
    },
    {
      id: 'AUD-2026-Q1-732',
      quarter: 'Q1 (Ene - Mar)',
      year: 2026,
      co2SavedTn: 12.4,
      scope2KwhSaved: 10800,
      scope3CommuteKmAvoided: 41100,
      regulatoryStandard: 'CSRD',
      verificationHash: '0x7c2d...8b14e9f3',
      auditorStatus: 'Audited & Verified',
      auditorFirm: 'PwC Climate Risk',
      filingDate: '2026-04-05'
    },
    {
      id: 'AUD-2025-Q4-521',
      quarter: 'Q4 (Oct - Dic)',
      year: 2025,
      co2SavedTn: 11.2,
      scope2KwhSaved: 9800,
      scope3CommuteKmAvoided: 37500,
      regulatoryStandard: 'GHG_PROTOCOL',
      verificationHash: '0x3e1f...9a55c2d1',
      auditorStatus: 'Audited & Verified',
      auditorFirm: 'KPMG Sustainability Services',
      filingDate: '2026-01-12'
    },
    {
      id: 'AUD-2025-Q3-389',
      quarter: 'Q3 (Jul - Sep)',
      year: 2025,
      co2SavedTn: 9.6,
      scope2KwhSaved: 8500,
      scope3CommuteKmAvoided: 32000,
      regulatoryStandard: 'GRI',
      verificationHash: '0x1b4a...7f88e01d',
      auditorStatus: 'Audited & Verified',
      auditorFirm: 'EY Climate Change Services',
      filingDate: '2025-10-08'
    },
    {
      id: 'AUD-2025-Q2-210',
      quarter: 'Q2 (Abr - Jun)',
      year: 2025,
      co2SavedTn: 8.1,
      scope2KwhSaved: 7200,
      scope3CommuteKmAvoided: 26800,
      regulatoryStandard: 'ISO_14064',
      verificationHash: '0x5d9e...2a33f11b',
      auditorStatus: 'Audited & Verified',
      auditorFirm: 'TÜV Rheinland ESG Audit',
      filingDate: '2025-07-10'
    }
  ];

  const [entries, setEntries] = useState<AuditEntry[]>(initialAuditEntries);

  const filteredEntries = entries.filter(e => {
    const matchesYear = selectedYear === 'all' || e.year.toString() === selectedYear;
    const matchesStandard = selectedStandard === 'all' || e.regulatoryStandard === selectedStandard;
    const matchesSearch = e.quarter.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          e.auditorFirm.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          e.id.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesYear && matchesStandard && matchesSearch;
  });

  const totalCO2TnAll = entries.reduce((acc, curr) => acc + curr.co2SavedTn, 0).toFixed(1);
  const totalKwhAll = entries.reduce((acc, curr) => acc + curr.scope2KwhSaved, 0).toLocaleString();

  const handleExportPackage = (entry: AuditEntry) => {
    setNotification(`¡Paquete Oficial de Presentación Regulatoria (${entry.regulatoryStandard} - ${entry.quarter} ${entry.year}) generado con firma digital SHA-256!`);
    confetti({ particleCount: 40, spread: 60, origin: { y: 0.7 } });
    setTimeout(() => setNotification(null), 4500);
  };

  const handleSimulateNewAuditQuarter = () => {
    const newEntry: AuditEntry = {
      id: `AUD-2026-Q3-${Math.floor(Math.random() * 900 + 100)}`,
      quarter: 'Q3 (Jul - Sep)',
      year: 2026,
      co2SavedTn: 16.5,
      scope2KwhSaved: 13900,
      scope3CommuteKmAvoided: 52400,
      regulatoryStandard: 'CSRD',
      verificationHash: `0x${Math.random().toString(16).substr(2, 8)}...${Math.random().toString(16).substr(2, 8)}`,
      auditorStatus: 'Under Review',
      auditorFirm: 'Deloitte ESG Assurance',
      filingDate: '2026-07-21'
    };

    setEntries([newEntry, ...entries]);
    setNotification('¡Nuevo registro trimestral auditado agregado exitosamente al historial regulatorio!');
    confetti({ particleCount: 50, spread: 70, origin: { y: 0.6 } });
    setTimeout(() => setNotification(null), 4500);
  };

  return (
    <div className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="environmental-impact-audit-log">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-600">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-black font-display text-slate-900">
                Registro Histórico de Auditoría de Impacto Medioambiental (Audit Log)
              </h3>
              <span className="text-[10px] font-mono font-bold bg-emerald-100 text-emerald-900 px-2.5 py-0.5 rounded-full uppercase">
                Cumplimiento Trimestral CSRD / SEC
              </span>
            </div>
            <p className="text-xs text-slate-500 font-sans">
              Seguimiento inmutable de la evolución de mitigación de carbono CO₂ para declaraciones normativas ante organismos de control.
            </p>
          </div>
        </div>

        <button
          onClick={handleSimulateNewAuditQuarter}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5 font-mono self-start sm:self-auto"
        >
          <Sparkles className="w-3.5 h-3.5" />
          + Simular Cierre Trimestral
        </button>
      </div>

      {notification && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs font-sans text-emerald-900 flex items-center gap-3 animate-fadeIn">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="font-bold leading-relaxed">{notification}</span>
        </div>
      )}

      {/* KPI Cumulative Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs">
        <div className="p-4 bg-slate-900 text-white rounded-2xl border border-slate-800 space-y-1">
          <span className="text-[10px] text-slate-400 uppercase font-bold block">Total CO₂ Mitigado Acumulado:</span>
          <span className="text-2xl font-black text-emerald-400 block font-display">{totalCO2TnAll} Tn CO₂</span>
          <p className="text-[10px] text-slate-400 font-sans">Auditado en 5 trimestres consecutivos</p>
        </div>

        <div className="p-4 bg-slate-900 text-white rounded-2xl border border-slate-800 space-y-1">
          <span className="text-[10px] text-slate-400 uppercase font-bold block">Energía Cloud Evitada:</span>
          <span className="text-2xl font-black text-amber-400 block font-display">{totalKwhAll} kWh</span>
          <p className="text-[10px] text-slate-400 font-sans">Scope 2 (Curfew Nocturno Servidores)</p>
        </div>

        <div className="p-4 bg-slate-900 text-white rounded-2xl border border-slate-800 space-y-1">
          <span className="text-[10px] text-slate-400 uppercase font-bold block">Estándar Regulador Primario:</span>
          <span className="text-2xl font-black text-blue-400 block font-display">CSRD Directiva UE</span>
          <p className="text-[10px] text-slate-400 font-sans">Con firma hash SHA-256 en Blockchain</p>
        </div>
      </div>

      {/* Filter Controls Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200/80 font-sans text-xs">
        <div className="flex items-center gap-2">
          <Search className="w-4 h-4 text-slate-400 ml-1" />
          <input
            type="text"
            placeholder="Buscar por trimestre, auditor o id..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-transparent text-slate-800 text-xs font-sans focus:outline-none w-48 sm:w-64"
          />
        </div>

        <div className="flex items-center gap-2 font-mono text-xs overflow-x-auto">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="p-1.5 bg-white border border-slate-200 rounded-lg text-slate-800 font-bold text-xs"
          >
            <option value="all">Año: Todos</option>
            <option value="2026">2026</option>
            <option value="2025">2025</option>
          </select>

          <select
            value={selectedStandard}
            onChange={(e) => setSelectedStandard(e.target.value)}
            className="p-1.5 bg-white border border-slate-200 rounded-lg text-slate-800 font-bold text-xs"
          >
            <option value="all">Estándar: Todos</option>
            <option value="CSRD">CSRD (Unión Europea)</option>
            <option value="GHG_PROTOCOL">GHG Protocol</option>
            <option value="GRI">GRI Standard</option>
            <option value="ISO_14064">ISO 14064</option>
          </select>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 font-sans text-xs">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-100 text-slate-700 font-mono text-[11px] uppercase border-b border-slate-200">
              <th className="p-3.5 font-bold">Trimestre / ID</th>
              <th className="p-3.5 font-bold">Reducción CO₂</th>
              <th className="p-3.5 font-bold">Scope 2 & 3</th>
              <th className="p-3.5 font-bold">Estándar & Hash</th>
              <th className="p-3.5 font-bold">Estado Auditor</th>
              <th className="p-3.5 font-bold text-right">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {filteredEntries.map((entry) => (
              <tr key={entry.id} className="hover:bg-slate-50 transition-colors">
                <td className="p-3.5 font-mono">
                  <span className="font-extrabold text-slate-900 block">{entry.quarter} {entry.year}</span>
                  <span className="text-[10px] text-slate-400 block">{entry.id}</span>
                </td>

                <td className="p-3.5 font-mono">
                  <span className="font-black text-emerald-700 text-sm block">-{entry.co2SavedTn} Tn CO₂</span>
                  <span className="text-[10px] text-slate-500 font-sans">Presentación Regulatoria</span>
                </td>

                <td className="p-3.5 font-mono text-[11px]">
                  <div className="text-slate-700 font-bold">{entry.scope2KwhSaved.toLocaleString()} kWh (Scope 2)</div>
                  <div className="text-slate-500 text-[10px]">{entry.scope3CommuteKmAvoided.toLocaleString()} km commute (Scope 3)</div>
                </td>

                <td className="p-3.5 font-mono">
                  <span className="bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded-md font-bold text-[10px] inline-block mb-1">
                    {entry.regulatoryStandard}
                  </span>
                  <span className="text-[9.5px] text-slate-400 block truncate w-32" title={entry.verificationHash}>
                    {entry.verificationHash}
                  </span>
                </td>

                <td className="p-3.5">
                  <span className={`px-2.5 py-1 rounded-full font-mono font-bold text-[10px] inline-flex items-center gap-1 ${
                    entry.auditorStatus === 'Audited & Verified'
                      ? 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                      : entry.auditorStatus === 'Filing Pending'
                      ? 'bg-amber-100 text-amber-900 border border-amber-200'
                      : 'bg-slate-100 text-slate-800 border border-slate-200'
                  }`}>
                    <CheckCircle2 className="w-3 h-3" />
                    {entry.auditorStatus}
                  </span>
                  <span className="text-[10px] text-slate-500 block mt-0.5">{entry.auditorFirm}</span>
                </td>

                <td className="p-3.5 text-right font-mono">
                  <button
                    onClick={() => handleExportPackage(entry)}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-slate-950 text-white rounded-lg text-[11px] font-bold transition-all cursor-pointer inline-flex items-center gap-1 shadow-xs"
                  >
                    <Download className="w-3 h-3 text-emerald-400" />
                    Descargar PDF
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
