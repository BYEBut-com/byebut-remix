import { useState, useEffect } from 'react';
import { Activity, Server, Zap, AlertCircle, CheckCircle2, RefreshCw, BarChart2, Filter, Radio } from 'lucide-react';

interface ApiRequestMetric {
  id: string;
  timestamp: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  endpoint: string;
  statusCode: 200 | 201 | 429 | 500;
  latencyMs: number;
  clientOrganization: string;
  payloadSizeBytes: number;
}

export default function ApiActivityLog() {
  const [filterStatus, setFilterStatus] = useState<'all' | '200' | '429' | '500'>('all');
  const [isLiveStreaming, setIsLiveStreaming] = useState<boolean>(true);

  const [requests, setRequests] = useState<ApiRequestMetric[]>([]);

  // Simulated live feed of API calls
  useEffect(() => {
    if (!isLiveStreaming) return;

    const interval = setInterval(() => {
      const endpoints = [
        { ep: '/api/v1/mobile/sync/health-data', method: 'POST' as const, avgLat: 35 },
        { ep: '/api/v1/focus/session/start', method: 'POST' as const, avgLat: 22 },
        { ep: '/api/v1/enterprise/data-sync/rate-limited', method: 'POST' as const, avgLat: 15 },
        { ep: '/api/v1/analytics/burnout-risk', method: 'GET' as const, avgLat: 48 },
      ];
      const orgs = ['Organization A', 'Organization B', 'Organization C', 'Organization D', 'Organization E'];
      const pick = endpoints[Math.floor(Math.random() * endpoints.length)];
      const randomOrg = orgs[Math.floor(Math.random() * orgs.length)];

      const isRateLimited = Math.random() < 0.18;
      const isError = !isRateLimited && Math.random() < 0.05;
      const statusCode = isRateLimited ? 429 : isError ? 500 : 200;

      const newMetric: ApiRequestMetric = {
        id: `req_${Date.now()}`,
        timestamp: new Date().toLocaleTimeString(),
        method: pick.method,
        endpoint: pick.ep,
        statusCode,
        latencyMs: isRateLimited ? 11 : pick.avgLat + Math.floor(Math.random() * 20),
        clientOrganization: randomOrg,
        payloadSizeBytes: Math.floor(Math.random() * 3000) + 400
      };

      setRequests(prev => [newMetric, ...prev.slice(0, 19)]);
    }, 3500);

    return () => clearInterval(interval);
  }, [isLiveStreaming]);

  const filteredRequests = requests.filter(r => {
    if (filterStatus === 'all') return true;
    return r.statusCode.toString() === filterStatus;
  });

  // Aggregated stats
  const totalCalls = requests.length;
  const success200Count = requests.filter(r => r.statusCode === 200 || r.statusCode === 201).length;
  const rateLimit429Count = requests.filter(r => r.statusCode === 429).length;
  const error500Count = requests.filter(r => r.statusCode === 500).length;
  const avgLatency = Math.round(requests.reduce((acc, r) => acc + r.latencyMs, 0) / (totalCalls || 1));
  const successRatePercentage = Math.round((success200Count / (totalCalls || 1)) * 100);

  return (
    <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="api-activity-log">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-600">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              API Activity Log & Telemetría en Tiempo Real
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Monitoreo de tráfico REST/Webhooks, tiempos de respuesta (p99 latency) y eventos de Rate Limiting.
            </p>
          </div>
        </div>

        <button
          onClick={() => setIsLiveStreaming(!isLiveStreaming)}
          className={`px-3.5 py-1.5 rounded-xl font-mono text-xs font-bold transition-all cursor-pointer flex items-center gap-2 self-start sm:self-auto ${
            isLiveStreaming
              ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
              : 'bg-slate-100 text-slate-600 border border-slate-300'
          }`}
        >
          <Radio className={`w-3.5 h-3.5 ${isLiveStreaming ? 'text-emerald-600 animate-pulse' : 'text-slate-400'}`} />
          {isLiveStreaming ? 'Streaming En Vivo (ON)' : 'Pausado'}
        </button>
      </div>

      {/* Empty State */}
      {requests.length === 0 && (
        <div className="text-center py-12">
          <div className="p-4 bg-slate-50 rounded-2xl inline-flex mb-4">
            <Activity className="w-8 h-8 text-slate-400" />
          </div>
          <h4 className="text-sm font-bold text-slate-900 mb-2">Sin actividad de API</h4>
          <p className="text-xs text-slate-500 max-w-xs mx-auto">
            No hay datos de telemetría disponibles. Inicia el streaming para ver actividad en tiempo real.
          </p>
        </div>
      )}

      {/* Content */}
      {requests.length > 0 && (
        <>
        {/* KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
          <span className="text-[10px] font-mono text-slate-500 uppercase font-bold block">
            Tasa de Éxito HTTP (200 OK)
          </span>
          <span className="text-xl font-black font-mono text-emerald-600">
            {successRatePercentage}%
          </span>
        </div>

        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
          <span className="text-[10px] font-mono text-slate-500 uppercase font-bold block">
            Latencia Promedio
          </span>
          <span className="text-xl font-black font-mono text-slate-900">
            {avgLatency} ms
          </span>
        </div>

        <div className="p-4 bg-amber-50/70 rounded-2xl border border-amber-200/80 space-y-1">
          <span className="text-[10px] font-mono text-amber-800 uppercase font-bold block">
            Rate Limited (429 Too Many)
          </span>
          <span className="text-xl font-black font-mono text-amber-700">
            {rateLimit429Count} solicitudes
          </span>
        </div>

        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-1">
          <span className="text-[10px] font-mono text-slate-500 uppercase font-bold block">
            Total Peticiones Monitoreadas
          </span>
          <span className="text-xl font-black font-mono text-purple-600">
            {totalCalls} reqs
          </span>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between gap-3 bg-slate-50 p-2.5 rounded-2xl border border-slate-200 text-xs">
        <span className="font-mono font-bold text-slate-600 pl-2">Filtrar por Código HTTP:</span>
        <div className="flex items-center gap-1">
          {[
            { id: 'all', label: 'Todos' },
            { id: '200', label: '200 OK' },
            { id: '429', label: '429 Rate Limited' },
            { id: '500', label: '500 Server Error' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setFilterStatus(tab.id as any)}
              className={`px-3 py-1 rounded-xl font-mono text-[11px] font-bold cursor-pointer transition-all ${
                filterStatus === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Requests Table */}
      <div className="space-y-2">
        {filteredRequests.map((req) => (
          <div
            key={req.id}
            className="p-3 bg-slate-900 text-slate-200 rounded-2xl font-mono text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 border border-slate-800 hover:border-slate-700 transition-all"
          >
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                req.method === 'POST' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
              }`}>
                {req.method}
              </span>

              <span className="font-bold text-white text-[11px]">
                {req.endpoint}
              </span>

              <span className="text-[10px] text-slate-400 bg-slate-800 px-2 py-0.5 rounded">
                {req.clientOrganization}
              </span>
            </div>

            <div className="flex items-center gap-3 text-[11px] self-end sm:self-auto">
              <span className="text-slate-400">{req.latencyMs}ms</span>
              <span className="text-slate-500">{(req.payloadSizeBytes / 1024).toFixed(1)} KB</span>

              <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                req.statusCode === 200 || req.statusCode === 201
                  ? 'bg-emerald-500 text-slate-950'
                  : req.statusCode === 429
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-rose-500 text-white'
              }`}>
                {req.statusCode}
              </span>

              <span className="text-[10px] text-slate-500">{req.timestamp}</span>
            </div>
          </div>
        ))}
      </div>
      </>
      )}
    </div>
  );
}
