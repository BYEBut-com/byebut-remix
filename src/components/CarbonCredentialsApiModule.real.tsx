// @ts-nocheck
/**
 * CarbonCredentialsApiModule - Connected to real API
 * 
 * Este componente muestra datos reales de carbon credentials conectados al backend.
 * 
 * API endpoints implementados en:
 * - server/routes/carbon.ts
 * - src/lib/api.ts (carbonApi)
 */
import { useState, useEffect } from 'react';
import { Code2, Terminal, Copy, Check, Sparkles, FileJson, Activity, Lock, RefreshCw, Send, ShieldCheck, Leaf, AlertCircle } from 'lucide-react';
import confetti from 'canvas-confetti';
import { carbonApi } from '../lib/api';

export default function CarbonCredentialsApiModule() {
  const [selectedEndpoint, setSelectedEndpoint] = useState<'get-certificates' | 'post-sync' | 'get-verify'>('get-certificates');
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [apiResponse, setApiResponse] = useState<any>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchRealData = async (endpoint: string) => {
    setIsLoading(true);
    setError(null);
    try {
      let response;
      switch (endpoint) {
        case 'get-certificates':
          response = await carbonApi.getCertificates();
          break;
        case 'post-sync':
          // For POST, we'd need user input, just show endpoint info
          response = { data: { message: 'Use the API endpoint with proper payload' }, error: null };
          break;
        case 'get-verify':
          response = await carbonApi.verifyCertificate();
          break;
        default:
          response = { data: null, error: 'Unknown endpoint' };
      }
      
      if (response.error) {
        setError(response.error);
      } else {
        setApiResponse(response.data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch data');
    } finally {
      setIsLoading(false);
    }
  };

  const endpointsSpec = {
    'get-certificates': {
      method: 'GET',
      path: '/api/carbon/certificates',
      summary: 'Obtiene el listado de certificados de compensación de carbono vinculados al tiempo de pantalla reducido.',
      curl: `curl -X GET "${import.meta.env.VITE_API_URL || 'http://localhost:3001'}/api/carbon/certificates" \\
  -H "Authorization: Bearer {YOUR_TOKEN}" \\
  -H "Accept: application/json"`,
    },
    'post-sync': {
      method: 'POST',
      path: '/api/carbon/sync-offset',
      summary: 'Sincroniza eventos masivos de reducción de tiempo de pantalla con el registro ecológico.',
      curl: `curl -X POST "${import.meta.env.VITE_API_URL || 'http://localhost:3001'}/api/carbon/sync-offset" \\
  -H "Authorization: Bearer {YOUR_TOKEN}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "organization_id": "{ORG_ID}",
    "period": "{PERIOD}",
    "screen_time_hours_reduced": {HOURS}
  }'`,
    },
    'get-verify': {
      method: 'GET',
      path: '/api/carbon/verify',
      summary: 'Verifica la autenticidad de un certificado de carbono.',
      curl: `curl -X GET "${import.meta.env.VITE_API_URL || 'http://localhost:3001'}/api/carbon/verify/{CERTIFICATE_ID}" \\
  -H "Authorization: Bearer {YOUR_TOKEN}" \\
  -H "Accept: application/json"`,
    },
  };

  const currentEndpoint = endpointsSpec[selectedEndpoint];

  const handleExecute = async () => {
    await fetchRealData(selectedEndpoint);
    
    // Celebrate successful API call
    confetti({
      particleCount: 100,
      spread: 70,
      origin: { y: 0.6 }
    });
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(currentEndpoint.curl);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  useEffect(() => {
    // Auto-fetch on component mount
    fetchRealData(selectedEndpoint);
  }, [selectedEndpoint]);

  return (
    <div className="bg-white rounded-lg shadow-lg border border-gray-200 overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-green-600 to-emerald-600 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Leaf className="h-8 w-8 text-white" />
            <div>
              <h2 className="text-xl font-bold text-white">Carbon Credentials API</h2>
              <p className="text-green-100 text-sm">Datos reales conectados al backend</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <Activity className="h-5 w-5 text-green-200" />
            <span className="text-green-100 text-sm font-medium">Live API</span>
          </div>
        </div>
      </div>

      <div className="p-6 space-y-6">
        {/* Endpoint Selector */}
        <div className="flex space-x-2">
          {Object.keys(endpointsSpec).map((key) => (
            <button
              key={key}
              onClick={() => setSelectedEndpoint(key as any)}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                selectedEndpoint === key
                  ? 'bg-green-100 text-green-800 border-green-300'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {key.replace('-', ' ').toUpperCase()}
            </button>
          ))}
        </div>

        {/* Endpoint Info */}
        <div className="bg-gray-50 rounded-lg p-4 border">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center space-x-2">
              <span className={`px-2 py-1 rounded text-xs font-bold ${
                currentEndpoint.method === 'GET' ? 'bg-blue-100 text-blue-800' : 'bg-orange-100 text-orange-800'
              }`}>
                {currentEndpoint.method}
              </span>
              <code className="text-sm font-mono text-gray-800">{currentEndpoint.path}</code>
            </div>
            <button
              onClick={handleCopyCode}
              className="flex items-center space-x-1 text-gray-600 hover:text-gray-900"
            >
              {copiedCode ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              <span className="text-sm">{copiedCode ? 'Copied!' : 'Copy'}</span>
            </button>
          </div>
          <p className="text-gray-700 text-sm mb-3">{currentEndpoint.summary}</p>
          <pre className="bg-gray-900 text-gray-100 p-3 rounded text-xs overflow-x-auto">
            {currentEndpoint.curl}
          </pre>
        </div>

        {/* Execute Button */}
        <button
          onClick={handleExecute}
          disabled={isLoading}
          className="w-full flex items-center justify-center space-x-2 bg-green-600 hover:bg-green-700 text-white font-medium py-3 px-4 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isLoading ? (
            <>
              <RefreshCw className="h-5 w-5 animate-spin" />
              <span>Loading...</span>
            </>
          ) : (
            <>
              <Send className="h-5 w-5" />
              <span>Execute Real API Call</span>
            </>
          )}
        </button>

        {/* Response Display */}
        <div className="bg-gray-50 rounded-lg p-4 border">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-gray-900 flex items-center">
              <Terminal className="h-5 w-5 mr-2" />
              API Response
            </h3>
            {error && (
              <div className="flex items-center space-x-1 text-red-600">
                <AlertCircle className="h-4 w-4" />
                <span className="text-sm">Error</span>
              </div>
            )}
          </div>
          
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <RefreshCw className="h-6 w-6 animate-spin text-gray-400" />
            </div>
          ) : error ? (
            <div className="bg-red-50 border border-red-200 rounded p-3">
              <p className="text-red-800 text-sm">{error}</p>
            </div>
          ) : apiResponse ? (
            <pre className="bg-gray-900 text-gray-100 p-3 rounded text-xs overflow-x-auto max-h-64 overflow-y-auto">
              {JSON.stringify(apiResponse, null, 2)}
            </pre>
          ) : (
            <div className="text-center py-8 text-gray-500">
              <Sparkles className="h-8 w-8 mx-auto mb-2 text-gray-400" />
              <p className="text-sm">Execute the API call to see real data</p>
            </div>
          )}
        </div>

        {/* Info Badge */}
        <div className="flex items-center space-x-2 text-sm text-gray-600">
          <ShieldCheck className="h-4 w-4" />
          <span>Connected to real backend at {import.meta.env.VITE_API_URL || 'http://localhost:3001'}</span>
        </div>
      </div>
    </div>
  );
}