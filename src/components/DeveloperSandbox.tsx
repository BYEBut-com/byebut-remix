import { useState } from 'react';
import { Terminal, Play, Copy, Check, Code2, Sparkles, RefreshCw, Server, Send } from 'lucide-react';
import confetti from 'canvas-confetti';

export default function DeveloperSandbox() {
  const [selectedEndpoint, setSelectedEndpoint] = useState<'/api/v1/analytics/burnout-risk' | '/api/v1/enterprise/policy-eval' | '/api/v1/health/sync'>('/api/v1/analytics/burnout-risk');
  const [orgId, setOrgId] = useState<string>('org_cocacola_latam');
  const [deptName, setDeptName] = useState<string>('Tecnología e Infraestructura');
  const [employeeCount, setEmployeeCount] = useState<number>(140);
  const [overtimeFactor, setOvertimeFactor] = useState<number>(35); // percentage
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [copiedPayload, setCopiedPayload] = useState<boolean>(false);

  // Calculated Mock Output Payload
  const calculatedRiskIndex = Math.min(98, Math.max(12, Math.round(overtimeFactor * 1.8 + 15)));
  const riskStatus = calculatedRiskIndex > 70 ? 'HIGH_BURNOUT_RISK' : calculatedRiskIndex > 40 ? 'MODERATE_STRESS' : 'OPTIMAL_HEALTH';

  const mockResponsePayload = {
    status: 200,
    requestId: `req_sandbox_${Date.now()}`,
    timestamp: new Date().toISOString(),
    organization: orgId,
    department: deptName,
    metrics: {
      totalEmployeesMonitored: employeeCount,
      burnoutIndexScore: calculatedRiskIndex,
      riskLevelCategory: riskStatus,
      lateNightMessagingRatio: `${overtimeFactor}%`,
      recommendedAction: calculatedRiskIndex > 70
        ? 'Activar protocolo de desconexión nocturna de emergencia (Art. L. 2242-17)'
        : 'Pausas ergonómicas recomendadas cada 90 minutos.'
    },
    complianceAuditing: {
      gdprAnonymized: true,
      encryptionCipher: 'AES-256-GCM',
      dataResidency: 'sa-east-1 (São Paulo)'
    }
  };

  const curlSnippet = `curl -X POST "https://api.byebut.com${selectedEndpoint}" \\
  -H "Authorization: Bearer sk_test_bye_89f123abc456" \\
  -H "Content-Type: application/json" \\
  -d '{
    "orgId": "${orgId}",
    "department": "${deptName}",
    "sampleEmployees": ${employeeCount},
    "overtimeThresholdPct": ${overtimeFactor}
  }'`;

  const handleRunSimulation = () => {
    setIsSimulating(true);
    setTimeout(() => {
      setIsSimulating(false);
      confetti({ particleCount: 30, spread: 45, origin: { y: 0.7 } });
    }, 600);
  };

  const handleCopyCurl = () => {
    navigator.clipboard.writeText(curlSnippet);
    setCopiedPayload(true);
    setTimeout(() => setCopiedPayload(false), 2000);
  };

  return (
    <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6 text-left" id="developer-sandbox">
      {/* Demo Banner */}
      <div className="bg-amber-100 border border-amber-300 rounded-xl p-4 flex items-center gap-3">
        <Sparkles className="w-5 h-5 text-amber-600" />
        <div className="flex-1">
          <p className="text-sm font-bold text-amber-800">Demo de Developer Sandbox - Respuestas Mock</p>
          <p className="text-xs text-amber-700">Este componente genera respuestas JSON simuladas localmente. No se conecta a APIs reales.</p>
        </div>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-purple-50 border border-purple-100 rounded-2xl text-purple-600">
            <Terminal className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black font-display text-slate-900">
              Developer Sandbox & Generador de Payloads API
            </h3>
            <p className="text-xs text-slate-500 font-sans">
              Pruebe respuestas JSON simuladas y genere snippets cURL para integrar el motor de riesgo de burnout con su software interno.
            </p>
          </div>
        </div>

        <span className="text-[10px] font-mono bg-purple-100 text-purple-900 font-extrabold px-3 py-1 rounded-full uppercase self-start sm:self-auto">
          REST API v1 Sandbox
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 5 Cols: Input Controls */}
        <div className="lg:col-span-5 space-y-4 font-sans text-xs">
          <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
            <label htmlFor="sandbox-endpoint" className="font-mono font-bold text-slate-800 uppercase block">
              1. Seleccionar Endpoint REST:
            </label>
            <select
              id="sandbox-endpoint"
              name="sandbox-endpoint"
              value={selectedEndpoint}
              onChange={(e) => setSelectedEndpoint(e.target.value as any)}
              className="w-full p-2.5 rounded-xl border border-slate-300 bg-white font-mono text-xs text-slate-900 font-bold"
            >
              <option value="/api/v1/analytics/burnout-risk">GET /api/v1/analytics/burnout-risk</option>
              <option value="/api/v1/enterprise/policy-eval">POST /api/v1/enterprise/policy-eval</option>
              <option value="/api/v1/health/sync">POST /api/v1/health/sync</option>
            </select>

            <div>
              <label htmlFor="sandbox-org-id" className="font-mono font-bold text-slate-700 block mb-1">ID de Organización Client:</label>
              <input
                id="sandbox-org-id"
                name="sandbox-org-id"
                type="text"
                value={orgId}
                onChange={(e) => setOrgId(e.target.value)}
                className="w-full p-2 rounded-xl border border-slate-300 bg-white font-mono text-xs"
              />
            </div>

            <div>
              <label htmlFor="sandbox-dept-name" className="font-mono font-bold text-slate-700 block mb-1">Departamento Evaluación:</label>
              <input
                id="sandbox-dept-name"
                name="sandbox-dept-name"
                type="text"
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                className="w-full p-2 rounded-xl border border-slate-300 bg-white font-mono text-xs"
              />
            </div>

            <div>
              <div className="flex justify-between font-mono font-bold text-slate-700 mb-1">
                <label htmlFor="sandbox-overtime">% Trabajo Nocturno (Overtime):</label>
                <span className="text-purple-600">{overtimeFactor}%</span>
              </div>
              <input
                id="sandbox-overtime"
                name="sandbox-overtime"
                type="range"
                min="5"
                max="85"
                value={overtimeFactor}
                onChange={(e) => setOvertimeFactor(Number(e.target.value))}
                className="w-full accent-purple-600 cursor-pointer"
              />
            </div>

            <button
              onClick={handleRunSimulation}
              disabled={isSimulating}
              className="w-full py-3 bg-purple-600 hover:bg-purple-700 text-white font-mono font-bold text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 uppercase tracking-wider mt-2"
            >
              {isSimulating ? (
                <RefreshCw className="w-4 h-4 animate-spin text-purple-200" />
              ) : (
                <Play className="w-4 h-4 fill-white" />
              )}
              {isSimulating ? 'Generando Response...' : 'Ejecutar Request de Prueba'}
            </button>
          </div>

          {/* cURL Snippet Box */}
          <div className="p-4 bg-slate-900 text-slate-200 rounded-2xl border border-slate-800 space-y-2 font-mono text-[11px]">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <span className="text-purple-400 font-bold">Comando cURL de Muestra:</span>
              <button
                onClick={handleCopyCurl}
                className="text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
              >
                {copiedPayload ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedPayload ? 'Copiado' : 'Copiar'}
              </button>
            </div>
            <pre className="overflow-x-auto text-[10px] text-slate-300 leading-snug p-2 bg-slate-950 rounded-xl">
              {curlSnippet}
            </pre>
          </div>
        </div>

        {/* Right 7 Cols: Mock JSON Response Output */}
        <div className="lg:col-span-7 bg-slate-950 text-emerald-400 p-5 rounded-2xl border border-slate-800 space-y-3 font-mono text-xs shadow-inner flex flex-col justify-between">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-white font-bold">HTTP/1.1 200 OK — Live Sandbox Response</span>
            </div>
            <span className="text-[10px] text-slate-400">Content-Type: application/json</span>
          </div>

          <pre className="overflow-x-auto text-[11px] leading-relaxed text-slate-200 bg-slate-900/80 p-4 rounded-xl border border-slate-800/80">
            {JSON.stringify(mockResponsePayload, null, 2)}
          </pre>

          <div className="p-3 bg-slate-900/90 rounded-xl border border-slate-800 text-[10px] text-slate-400 flex items-center justify-between font-sans">
            <span>Latencia: 18ms (Cloud Run)</span>
            <span>Cifrado: TLS 1.3 / HMAC SHA-256</span>
          </div>
        </div>
      </div>
    </div>
  );
}
