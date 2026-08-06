import { useState } from 'react';
import { History, ShieldCheck, Key, UserCheck, Settings, Download, Search, Filter, CheckCircle2, Clock } from 'lucide-react';
import confetti from 'canvas-confetti';

export interface AuditEvent {
  id: string;
  timestamp: string;
  actorEmail: string;
  actorRole: string;
  actionType: 'SSO_CONFIG_UPDATED' | 'API_KEY_ROTATED' | 'SEATS_SCALED' | 'POLICY_MODIFIED' | 'ROLE_PERMISSION_CHANGED';
  category: 'Security' | 'Billing' | 'Compliance' | 'Access Control';
  description: string;
  ipAddress: string;
  severity: 'low' | 'medium' | 'high';
}

export default function AccountAuditTrail() {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [downloadNotice, setDownloadNotice] = useState<boolean>(false);

  const [auditLogs, setAuditLogs] = useState<AuditEvent[]>([
    {
      id: 'aud_9921',
      timestamp: '2026-07-21 10:12:04 AM',
      actorEmail: 'admin.securite@empresa-demo.com',
      actorRole: 'Global Security Lead',
      actionType: 'SSO_CONFIG_UPDATED',
      category: 'Security',
      description: 'Habilitada autenticación Okta SAML 2.0 con aprovisionamiento automático SCIM v2.0.',
      ipAddress: '190.210.45.12 (Buenos Aires, AR)',
      severity: 'medium'
    },
    {
      id: 'aud_9920',
      timestamp: '2026-07-21 09:45:11 AM',
      actorEmail: 'rrhh.director@empresa-demo.com',
      actorRole: 'HR Executive Admin',
      actionType: 'POLICY_MODIFIED',
      category: 'Compliance',
      description: 'Activado "Curfew de Desconexión Nocturna" (18:30 a 08:00) para departamento de Ventas & Mktg.',
      ipAddress: '201.252.18.99 (Santiago, CL)',
      severity: 'low'
    },
    {
      id: 'aud_9919',
      timestamp: '2026-07-20 16:30:00 PM',
      actorEmail: 'it.sec@empresa-demo.com',
      actorRole: 'DevOps Manager',
      actionType: 'API_KEY_ROTATED',
      category: 'Security',
      description: 'Rotación periódica de API Key para endpoint /api/v1/mobile/sync/health-data (Secret ID: sec_hp_8812).',
      ipAddress: '187.189.33.04 (CDMX, MX)',
      severity: 'high'
    },
    {
      id: 'aud_9918',
      timestamp: '2026-07-20 14:15:22 PM',
      actorEmail: 'finance@coca-cola.com',
      actorRole: 'Billing Admin',
      actionType: 'SEATS_SCALED',
      category: 'Billing',
      description: 'Ampliación de licencias corporativas de 150 a 250 Seats pagadas via Mercado Pago Webhook.',
      ipAddress: '190.210.45.12 (Buenos Aires, AR)',
      severity: 'medium'
    },
    {
      id: 'aud_9917',
      timestamp: '2026-07-19 11:00:05 AM',
      actorEmail: 'admin.securite@empresa-demo.com',
      actorRole: 'Global Security Lead',
      actionType: 'ROLE_PERMISSION_CHANGED',
      category: 'Access Control',
      description: 'Creación del rol personalizado "Wellness Coach LATAM" con permisos de lectura anónima de métricas.',
      ipAddress: '190.210.45.12 (Buenos Aires, AR)',
      severity: 'low'
    }
  ]);

  const filteredLogs = auditLogs.filter(log => {
    const matchesCategory = selectedCategory === 'all' || log.category.toLowerCase() === selectedCategory.toLowerCase();
    const matchesSearch = log.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          log.actorEmail.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          log.actionType.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const handleExportAuditCsv = () => {
    const csvContent = "ID,Timestamp,Actor,Role,Action,Category,Description,IP,Severity\n" +
      filteredLogs.map(l => `"${l.id}","${l.timestamp}","${l.actorEmail}","${l.actorRole}","${l.actionType}","${l.category}","${l.description}","${l.ipAddress}","${l.severity}"`).join("\n");

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Account_Audit_Trail_Log_${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setDownloadNotice(true);
    confetti({ particleCount: 35, spread: 50, origin: { y: 0.7 } });
    setTimeout(() => setDownloadNotice(false), 3000);
  };

  return (
    <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="account-audit-trail-module">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-purple-50 border border-purple-100 rounded-2xl text-purple-600">
            <History className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Account Audit Trail & Registro Inmutable de Seguridad (SOC 2 / ISO 27001)
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Historial de eventos de administración, cambios de SSO, rotación de claves API e incrementos de licencias.
            </p>
          </div>
        </div>

        <button
          onClick={handleExportAuditCsv}
          className="px-4 py-2 bg-slate-900 hover:bg-slate-950 text-white font-mono font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5 text-orange-400" />
          Exportar Logs (CSV)
        </button>
      </div>

      {downloadNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-sans text-emerald-900 flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>¡Reporte de Auditoría SOC2 exportado en formato CSV!</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar evento, email o IP..."
            className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs font-sans bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-4 h-4 text-slate-400 shrink-0" />
          <span className="text-xs font-mono font-bold text-slate-600">Categoría:</span>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-sans bg-white cursor-pointer"
          >
            <option value="all">Todas ({auditLogs.length})</option>
            <option value="security">Security</option>
            <option value="compliance">Compliance</option>
            <option value="billing">Billing</option>
            <option value="access control">Access Control</option>
          </select>
        </div>
      </div>

      {/* Audit Trail List */}
      <div className="space-y-3">
        {filteredLogs.map((log) => (
          <div
            key={log.id}
            className="p-4 bg-slate-50 hover:bg-slate-100/80 rounded-2xl border border-slate-200/90 transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-black text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                  {log.actionType}
                </span>

                <span className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full uppercase ${
                  log.category === 'Security' ? 'bg-rose-100 text-rose-800' :
                  log.category === 'Compliance' ? 'bg-emerald-100 text-emerald-800' :
                  log.category === 'Billing' ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800'
                }`}>
                  {log.category}
                </span>

                <span className={`text-[9px] font-mono font-extrabold uppercase px-2 py-0.5 rounded ${
                  log.severity === 'high' ? 'bg-rose-500 text-white' :
                  log.severity === 'medium' ? 'bg-amber-500 text-white' : 'bg-slate-300 text-slate-800'
                }`}>
                  {log.severity}
                </span>
              </div>

              <p className="text-slate-700 font-sans leading-relaxed pt-0.5">
                {log.description}
              </p>

              <div className="flex items-center gap-3 text-[11px] text-slate-500 font-mono pt-1">
                <span>Actor: <strong className="text-slate-800">{log.actorEmail}</strong> ({log.actorRole})</span>
                <span>• IP: {log.ipAddress}</span>
              </div>
            </div>

            <div className="text-right shrink-0 text-[10px] font-mono text-slate-400 flex items-center gap-1.5 self-end md:self-auto">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>{log.timestamp}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
