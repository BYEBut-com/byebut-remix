import { useState } from 'react';
import { Bot, Sparkles, Send, Copy, Check, RefreshCw } from 'lucide-react';
import confetti from 'canvas-confetti';

const SNIPPET_HMAC = [
  '// Rust: Validando HMAC SHA-256 de Webhook ByeBut',
  'use hmac::{Hmac, Mac};',
  'use sha2::Sha256;',
  'type HmacSha256 = Hmac<Sha256>;',
  '',
  'pub fn verify_signature(payload, signature_header, secret) -> bool {',
  '    let mut mac = HmacSha256::new_from_slice(secret.as_bytes()).unwrap();',
  '    mac.update(payload);',
  '    let expected = hex::encode(mac.finalize().into_bytes());',
  '    signature_header.contains(&expected)',
  '}',
].join('\n');

const SNIPPET_RETRY = [
  '// TypeScript / Fetch con Exponential Backoff',
  'async function fetchWithRetry(url, retries, delay) {',
  '  const res = await fetch(url);',
  '  if (res.status === 429 && retries > 0) {',
  '    const waitTime = delay * 2;',
  "    console.warn('Rate limited. Retrying in ' + waitTime + 'ms...');",
  '    await new Promise(r => setTimeout(r, waitTime));',
  '    return fetchWithRetry(url, retries - 1, waitTime);',
  '  }',
  '  return res;',
  '}',
].join('\n');

const SNIPPET_SCIM = [
  '// Ejemplo Payload SCIM v2.0',
  '{',
  '  "schemas": ["urn:ietf:params:scim:schemas:core:2.0:User"],',
  '  "userName": "maria.gonzalez@mi-empresa.com",',
  '  "name": { "givenName": "Maria", "familyName": "Gonzalez" },',
  '  "emails": [{ "value": "maria.gonzalez@mi-empresa.com", "primary": true }],',
  '  "active": true',
  '}',
].join('\n');

const presetIssues = [
  {
    id: 'issue_webhook_sig',
    title: 'Verificacion de Firma HMAC SHA-256 en Webhooks',
    category: 'Seguridad and HMAC',
    prompt: 'Como valido la firma HMAC-SHA256 del webhook de ByeBut?',
    solutionText: 'Los webhooks de ByeBut envian un encabezado X-ByeBut-Signature. Debe extraer el timestamp y el payload raw para calcular el HMAC SHA-256.',
    codeSnippet: SNIPPET_HMAC,
  },
  {
    id: 'issue_rate_limit_429',
    title: 'Manejo de Rate Limiting 429',
    category: 'REST API and Retry',
    prompt: 'Recibo HTTP 429 Too Many Requests al sincronizar.',
    solutionText: 'Cuando la API responde 429, consulte la cabecera Retry-After. Implemente retry con Backoff Exponencial.',
    codeSnippet: SNIPPET_RETRY,
  },
  {
    id: 'issue_scim_provisioning',
    title: 'Aprovisionamiento Automatico de Usuarios SCIM v2.0',
    category: 'SSO and Identity',
    prompt: 'Como mapear los campos SCIM v2.0 con Azure AD u Okta?',
    solutionText: 'ByeBut cumple con RFC 7644 (SCIM 2.0). Mapee userName al correo corporativo.',
    codeSnippet: SNIPPET_SCIM,
  },
];

export default function DeveloperIntegrationAssistant() {
  const [selectedIssueId, setSelectedIssueId] = useState('issue_webhook_sig');
  const [userQuery, setUserQuery] = useState('');
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  const activeIssue = presetIssues.find(i => i.id === selectedIssueId) || presetIssues[0];

  const handleAskCustomQuery = () => {
    if (!userQuery.trim()) return;
    setIsAiThinking(true);
    setTimeout(() => {
      setIsAiThinking(false);
      setUserQuery('');
      confetti({ particleCount: 25, spread: 40, origin: { y: 0.7 } });
    }, 1200);
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(activeIssue.codeSnippet);
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 2000);
  };

  return (
    <div className="bg-white p-7 rounded-3xl border border-slate-200 shadow-md space-y-6 text-left">
      <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-50 border border-indigo-100 rounded-2xl text-indigo-600">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-black font-display text-slate-900">Developer Integration Assistant</h3>
              <span className="text-xs font-mono bg-amber-100 text-amber-800 font-extrabold px-2 py-0.5 rounded-full uppercase">PREVIEW</span>
            </div>
            <p className="text-xs text-slate-500">Asistente con conocimientos del esquema ByeBut API, SDK Rust y webhooks.</p>
            <p className="text-xs text-amber-600 font-semibold mt-1">Vista previa - Respuestas ilustrativas, no conectadas a backend AI real.</p>
          </div>
        </div>
        <span className="text-xs font-mono bg-indigo-100 text-indigo-900 font-extrabold px-3 py-1 rounded-full uppercase shrink-0">AI Copilot - PREVIEW</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 font-sans text-xs">
        <div className="lg:col-span-4 space-y-2">
          <label className="font-mono font-bold text-slate-500 uppercase block mb-1">Consultas Frecuentes:</label>
          {presetIssues.map((issue) => (
            <button key={issue.id} onClick={() => setSelectedIssueId(issue.id)}
              className={
                'w-full p-3.5 rounded-2xl border text-left transition-all cursor-pointer space-y-1 ' +
                (selectedIssueId === issue.id ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 border-slate-200 hover:bg-slate-100')
              }>
              <span className={
                'text-xs font-mono font-bold px-2 py-0.5 rounded uppercase block w-fit ' +
                (selectedIssueId === issue.id ? 'bg-indigo-500 text-white' : 'bg-slate-200 text-slate-700')
              }>{issue.category}</span>
              <span className="font-bold text-xs block">{issue.title}</span>
            </button>
          ))}
          <div className="pt-3 border-t border-slate-200 space-y-2">
            <label className="font-mono font-bold text-slate-800 uppercase block">Tiene un error?</label>
            <div className="flex gap-2">
              <input id="userQuery" name="userQuery" type="text" placeholder="Ej: Como deserializar JSON en Rust?" value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAskCustomQuery()}
                className="w-full p-2.5 rounded-xl border border-slate-300 font-sans text-xs" />
              <button onClick={handleAskCustomQuery} disabled={isAiThinking}
                className="p-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl shrink-0 cursor-pointer">
                {isAiThinking ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </div>
        </div>
        </div>
        <div className="lg:col-span-8 bg-slate-950 text-slate-200 p-6 rounded-2xl border border-slate-800 space-y-4 font-mono">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              <span className="font-bold text-white text-xs">Diagnostico Sugerido por AI</span>
            </div>
          </div>
          <p className="text-slate-300 font-sans text-xs bg-slate-900 p-3.5 rounded-xl border border-slate-800">{activeIssue.solutionText}</p>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Codigo Ilustrativo:</span>
              <button onClick={handleCopyCode} className="text-indigo-400 hover:text-indigo-300 flex items-center gap-1 cursor-pointer font-bold">
                {copiedSnippet ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedSnippet ? 'Copiado' : 'Copiar'}
              </button>
            </div>
            <pre className="p-4 bg-slate-900 rounded-xl border border-slate-800 text-xs text-indigo-200 overflow-x-auto goesHere">{activeIssue.codeSnippet}</pre>
          </div>
        </div>
      </div>
    </div>
  );
}
