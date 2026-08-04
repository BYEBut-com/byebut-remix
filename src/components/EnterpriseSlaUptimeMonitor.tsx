import { useState } from 'react';
import { Activity, ShieldCheck, Server, AlertTriangle, FileText, CheckCircle2, Clock, Globe, Download, Award } from 'lucide-react';
import confetti from 'canvas-confetti';

interface RegionalNodeStatus {
  id: string;
  regionName: string;
  flag: string;
  uptimePct: number;
  p99LatencyMs: number;
  activeRequestsPerSec: number;
  status: 'OPERATIONAL' | 'DEGRADED' | 'MAINTENANCE';
}

export default function EnterpriseSlaUptimeMonitor() {
  const [downloadSuccessNotice, setDownloadSuccessNotice] = useState<string | null>(null);

  const nodes: RegionalNodeStatus[] = [
    {
      id: 'node_sa_east_1',
      regionName: 'América del Sur (São Paulo sa-east-1)',
      flag: '🇧🇷',
      uptimePct: 99.995,
      p99LatencyMs: 18,
      activeRequestsPerSec: 1420,
      status: 'OPERATIONAL'
    },
    {
      id: 'node_eu_west_1',
      regionName: 'Europa (Frankfurt eu-west-1)',
      flag: '🇪🇺',
      uptimePct: 99.998,
      p99LatencyMs: 22,
      activeRequestsPerSec: 2150,
      status: 'OPERATIONAL'
    },
    {
      id: 'node_us_east_1',
      regionName: 'Norteamérica (Virginia us-east-1)',
      flag: '🇺🇸',
      uptimePct: 99.991,
      p99LatencyMs: 25,
      activeRequestsPerSec: 3800,
      status: 'OPERATIONAL'
    },
    {
      id: 'node_ap_southeast_1',
      regionName: 'Asia Pacífico (Singapur ap-southeast-1)',
      flag: '🇸🇬',
      uptimePct: 99.989,
      p99LatencyMs: 34,
      activeRequestsPerSec: 940,
      status: 'OPERATIONAL'
    }
  ];

  const handleGenerateSlaReport = () => {
    setDownloadSuccessNotice('¡Reporte Oficial de Cumplimiento SLA 99.99% (PDF Certificado) generado para la auditoría institucional!');
    confetti({ particleCount: 35, spread: 50, origin: { y: 0.7 } });
    setTimeout(() => setDownloadSuccessNotice(null), 4000);
  };

  return (
    <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="enterprise-sla-uptime-monitor">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-50 border border-blue-100 rounded-2xl text-blue-600">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Garantía SLA 99.99% & Monitor de Uptime Corporativo (Banks & Healthcare)
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Seguimiento en tiempo real de disponibilidad de infraestructura, tiempo medio de recuperación (MTTR) y créditos de compensación.
            </p>
          </div>
        </div>

        <button
          onClick={handleGenerateSlaReport}
          className="px-4 py-2 bg-slate-900 hover:bg-slate-950 text-white font-mono font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Download className="w-4 h-4 text-emerald-400" />
          Descargar Reporte SLA en PDF
        </button>
      </div>

      {/* DEMO Badge */}
      <div className="flex items-center justify-center gap-2 bg-slate-100 rounded-xl p-3">
        <div className="px-2 py-0.5 bg-rose-600 text-white text-[10px] font-bold rounded-full uppercase tracking-wider">
          DEMO
        </div>
        <p className="text-xs text-slate-600">
          Monitoreo SLA demostrativo - Datos simulados para exhibición
        </p>
      </div>

      {downloadSuccessNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-sans text-emerald-900 flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-bold">{downloadSuccessNotice}</span>
        </div>
      )}

      {/* SLA KPI Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs font-sans">
        <div className="p-4 bg-emerald-50/80 rounded-2xl border border-emerald-200 space-y-1">
          <span className="text-[10px] font-mono text-emerald-800 uppercase font-bold block">
            Disponibilidad Global SLA (30 días)
          </span>
          <span className="text-xl font-black font-mono text-emerald-700">
            99.993%
          </span>
          <span className="text-[10px] text-emerald-600 font-mono block">Objetivo Contratado: 99.99%</span>
        </div>

        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
          <span className="text-[10px] font-mono text-slate-500 uppercase font-bold block">
            Latencia p99 Global
          </span>
          <span className="text-xl font-black font-mono text-slate-900">
            24 ms
          </span>
          <span className="text-[10px] text-slate-500 font-mono block">Edge Cloud Routing</span>
        </div>

        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
          <span className="text-[10px] font-mono text-slate-500 uppercase font-bold block">
            Tiempo Medio de Recuperación (MTTR)
          </span>
          <span className="text-xl font-black font-mono text-blue-600">
            1.4 min
          </span>
          <span className="text-[10px] text-slate-500 font-mono block">Zero Downtime Deployments</span>
        </div>

        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
          <span className="text-[10px] font-mono text-slate-500 uppercase font-bold block">
            Penalización por Incumplimiento SLA
          </span>
          <span className="text-xl font-black font-mono text-slate-900">
            0% Créditos
          </span>
          <span className="text-[10px] text-emerald-600 font-mono font-bold block">SLA Cumplido al 100%</span>
        </div>
      </div>

      {/* Regional Cloud Nodes Cards */}
      <div className="space-y-3">
        <label className="text-xs font-mono font-bold text-slate-700 uppercase block">
          Estado de los Nodos de Infraestructura Cloud en Vivo:
        </label>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {nodes.map((node) => (
            <div
              key={node.id}
              className="p-4 bg-slate-900 text-white rounded-2xl border border-slate-800 flex items-center justify-between gap-3 text-xs font-mono"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-lg">{node.flag}</span>
                  <span className="font-bold text-slate-200 text-xs font-display">
                    {node.regionName}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[10px] text-slate-400">
                  <span>Latencia p99: {node.p99LatencyMs}ms</span>
                  <span>Tráfico: {node.activeRequestsPerSec} req/s</span>
                </div>
              </div>

              <div className="text-right space-y-1">
                <span className="text-xs font-black text-emerald-400 block">
                  {node.uptimePct}%
                </span>
                <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase">
                  OPERATIONAL
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
