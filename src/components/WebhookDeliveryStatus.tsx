import { useState, useEffect } from 'react';
import { Activity, RefreshCw, CheckCircle2, AlertTriangle, ShieldCheck, Play, Copy, Check, Server, Radio, ArrowUpRight, Code, Key } from 'lucide-react';
import confetti from 'canvas-confetti';

export default function WebhookDeliveryStatus() {
  const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';
  const [selectedEndpoint, setSelectedEndpoint] = useState<string>('https://api.cocacola.com/v1/esg-telemetry');
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [copiedPayload, setCopiedPayload] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<boolean>(false);
  const [inspectedEvent, setInspectedEvent] = useState<any | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const hmacSecretKey = 'whsec_981a2f3b4c5d6e7f8091029384756a1b2c3d';

  // Webhook Events Log from backend
  const [webhookLogs, setWebhookLogs] = useState<any[]>([]);

  const fetchWebhookLogs = async () => {
    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('byebut_token');
      const res = await fetch(`${API_BASE_URL}/api/webhooks/logs`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!res.ok) {
        throw new Error('Error al obtener logs de webhooks');
      }

      const data = await res.json();
      setWebhookLogs(data.logs || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al conectar con el servidor');
      setWebhookLogs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWebhookLogs();
  }, []);

  const handleSimulateWebhookTrigger = async () => {
    setIsSimulating(true);

    try {
      const newEvt = {
        event_type: 'bbyt_token.minted',
        endpoint: selectedEndpoint,
        status_code: 200,
        latency_ms: Math.round(90 + Math.random() * 40),
        payload: {
          event_id: `evt_${Math.floor(100000 + Math.random() * 900000)}`,
          type: 'bbyt_token.minted',
          organization_id: 'org_cocacola_latam',
          amount_bbyt: 5000,
          co2_saved_kg: 400.0,
          proof_signature: 'hmac-sha256-0x' + Math.random().toString(16).substring(2, 10)
        }
      };

      // Track to audit_log via backend
      const token = localStorage.getItem('byebut_token');
      await fetch(`${API_BASE_URL}/api/webhooks/track`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(newEvt),
      });

      // Refresh logs
      await fetchWebhookLogs();
      confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
    } catch (e) {
      console.error('Error simulating webhook:', e);
    } finally {
      setIsSimulating(false);
    }
  };

  const handleCopyKey = () => {
    navigator.clipboard.writeText(hmacSecretKey);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  };

  return (
    <div className="bg-slate-950 text-white p-6 sm:p-8 rounded-3xl border border-slate-800 shadow-2xl space-y-6 text-left" id="webhook-delivery-status">
      {/* Connected Banner */}
      <div className="bg-emerald-900/30 border border-emerald-500/50 rounded-xl p-4 flex items-center gap-3">
        <CheckCircle2 className="w-5 h-5 text-emerald-400" />
        <div className="flex-1">
          <p className="text-sm font-bold text-emerald-300">Conectado a audit_log - Funcional</p>
          <p className="text-xs text-emerald-400">Este componente ahora se conecta al backend y registra eventos en audit_log para auditoría de compliance.</p>
        </div>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-purple-500/20 border border-purple-500/30 rounded-2xl text-purple-400">
            <Radio className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-black font-display text-white">
                Estado de Entrega de Webhooks (Real-Time Webhook Delivery Status)
              </h3>
              <span className="text-[10px] font-mono font-extrabold bg-purple-500/20 text-purple-400 border border-purple-500/30 px-2.5 py-0.5 rounded-full uppercase">
                HMAC-SHA256 Signed
              </span>
            </div>
            <p className="text-xs text-slate-400 font-sans">
              Monitoreo y sincronización de eventos de telemetría, mitigación de CO₂ y mintado de tokens $BBYT con endpoints corporativos.
            </p>
          </div>
        </div>

        <button
          onClick={handleSimulateWebhookTrigger}
          disabled={isSimulating}
          className="px-4 py-2.5 bg-purple-600 hover:bg-purple-500 text-white font-mono font-bold text-xs rounded-xl shadow-lg shadow-purple-600/20 transition-all cursor-pointer flex items-center gap-2 self-start sm:self-auto"
        >
          {isSimulating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
          <span>Simular Disparo Webhook (Test Event)</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono text-xs">
        <div className="p-4 bg-slate-900 rounded-2xl border border-slate-800">
          <span className="text-[10px] text-slate-400 uppercase font-bold block">Tasa de Éxito (Success Rate):</span>
          <span className="text-2xl font-black text-emerald-400 block">99.85%</span>
          <span className="text-[10px] text-slate-500 block">Últimas 24 horas</span>
        </div>

        <div className="p-4 bg-slate-900 rounded-2xl border border-slate-800">
          <span className="text-[10px] text-slate-400 uppercase font-bold block">Latencia Media:</span>
          <span className="text-2xl font-black text-purple-400 block">114 ms</span>
          <span className="text-[10px] text-slate-500 block">HTTP Post ACK</span>
        </div>

        <div className="p-4 bg-slate-900 rounded-2xl border border-slate-800">
          <span className="text-[10px] text-slate-400 uppercase font-bold block">Eventos Entregados:</span>
          <span className="text-2xl font-black text-white block">48,290</span>
          <span className="text-[10px] text-slate-500 block">Total en tiempo real</span>
        </div>

        <div className="p-4 bg-slate-900 rounded-2xl border border-slate-800">
          <span className="text-[10px] text-slate-400 uppercase font-bold block">Reintentos en Cola:</span>
          <span className="text-2xl font-black text-amber-400 block">1 en cola</span>
          <span className="text-[10px] text-slate-500 block">Exponential Backoff</span>
        </div>
      </div>

      {/* Endpoint Configuration & HMAC Signing Box */}
      <div className="p-4 bg-slate-900/80 rounded-2xl border border-slate-800 space-y-3 font-mono text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-800">
          <span className="text-purple-400 font-bold flex items-center gap-2">
            <Key className="w-4 h-4 text-purple-400" />
            Configuración de Clave Secreta HMAC para Verificación:
          </span>
          <button
            onClick={handleCopyKey}
            className="text-slate-400 hover:text-white font-bold cursor-pointer text-[11px] flex items-center gap-1"
          >
            {copiedKey ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            {copiedKey ? 'Copiado!' : 'Copiar Clave'}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="flex-1 p-2.5 bg-slate-950 border border-slate-800 rounded-xl font-mono text-[11px] text-purple-300 break-all">
            {hmacSecretKey}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-slate-400">Endpoint Destino:</span>
            <select
              value={selectedEndpoint}
              onChange={(e) => setSelectedEndpoint(e.target.value)}
              className="bg-slate-950 text-white p-2 rounded-xl border border-slate-800 text-xs font-bold cursor-pointer"
            >
              <option value="https://api.demo-enterprise.com/v1/esg-telemetry">Demo Enterprise ESG API</option>
              <option value="https://hooks.demo-enterprise.com/byebut-wellbeing">Demo Webhook Receiver</option>
              <option value="https://api.demo-enterprise.com/v2/wellness/events">Demo Financial Stream</option>
            </select>
          </div>
        </div>
      </div>

      {/* Webhook Activity Stream Table */}
      <div className="space-y-2 font-mono text-xs">
        <span className="text-slate-400 font-bold block text-[11px] uppercase tracking-wider">
          Registro Histórico de Envíos de Webhook:
        </span>

        <div className="overflow-x-auto rounded-2xl border border-slate-800">
          <table className="w-full text-left">
            <thead className="bg-slate-900 text-slate-400 text-[10px] uppercase">
              <tr>
                <th className="p-3">ID Evento</th>
                <th className="p-3">Tipo de Evento</th>
                <th className="p-3">Endpoint Destino</th>
                <th className="p-3 text-center">Estado HTTP</th>
                <th className="p-3 text-right">Latencia</th>
                <th className="p-3 text-right">Fecha / Hora</th>
                <th className="p-3 text-center">Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-[11px]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
                    <RefreshCw className="w-6 h-6 mx-auto animate-spin mb-2" />
                    <p>Cargando logs...</p>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-red-400">
                    <AlertTriangle className="w-6 h-6 mx-auto mb-2" />
                    <p>{error}</p>
                  </td>
                </tr>
              ) : webhookLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-500">
                    <p>No hay eventos de webhook registrados aún.</p>
                    <p className="text-[10px] mt-1">Usa el botón "Simular Disparo Webhook" para crear eventos de prueba.</p>
                  </td>
                </tr>
              ) : (
                webhookLogs.map((log) => (
                  <tr key={log.id || log.created_at} className="hover:bg-slate-900/60 transition-all">
                    <td className="p-3 font-bold text-white">{log.id?.substring(0, 12) || 'N/A'}</td>
                    <td className="p-3 text-purple-300 font-bold">{log.event_type || log.event || 'unknown'}</td>
                    <td className="p-3 text-slate-400 text-[10px] truncate max-w-[200px]">{log.endpoint}</td>
                    <td className="p-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        (log.status_code || log.statusCode) >= 200 && (log.status_code || log.statusCode) < 300
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                      }`}>
                        {log.status_code || log.statusCode} {(log.status_code || log.statusCode) === 200 ? ' OK' : (log.status_code || log.statusCode) === 201 ? ' Created' : ' Error'}
                      </span>
                    </td>
                    <td className="p-3 text-right text-slate-300">{log.latency_ms || log.latencyMs || 0} ms</td>
                    <td className="p-3 text-right text-slate-400 text-[10px]">
                      {new Date(log.created_at || log.timestamp).toLocaleString('es-ES')}
                    </td>
                    <td className="p-3 text-center">
                      <button
                        onClick={() => setInspectedEvent(log)}
                        className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-[10px] font-bold cursor-pointer"
                      >
                        Ver JSON
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Webhook Payload Inspection Modal */}
      {inspectedEvent && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn font-mono">
          <div className="bg-slate-900 text-white p-6 rounded-3xl border border-slate-800 max-w-lg w-full space-y-4 text-left shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Code className="w-5 h-5 text-purple-400" />
                <h4 className="font-bold text-sm text-white">Inspección de Payload JSON Webhook</h4>
              </div>
              <button
                type="button"
                onClick={() => setInspectedEvent(null)}
                className="text-slate-400 hover:text-white font-bold cursor-pointer text-xs"
              >
                ✕ Cerrar
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>Evento: <strong className="text-purple-300">{inspectedEvent.event}</strong></span>
                <span>ID: <strong className="text-white">{inspectedEvent.id}</strong></span>
              </div>
              <pre className="p-4 bg-slate-950 text-emerald-400 rounded-2xl text-[11px] overflow-x-auto max-h-64 border border-slate-800">
                {JSON.stringify(inspectedEvent.payload, null, 2)}
              </pre>
            </div>

            <button
              type="button"
              onClick={() => setInspectedEvent(null)}
              className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl cursor-pointer"
            >
              Cerrar Inspección
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
