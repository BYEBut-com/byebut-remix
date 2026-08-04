import { useState } from 'react';
import { BackendEndpointSpec } from '../types';
import { Code2, Database, ShieldCheck, Server, Terminal, Copy, Check, Lock, Layers, Globe2, Sparkles, FileJson, Activity, Cpu, Leaf, Coins, Gift } from 'lucide-react';
import confetti from 'canvas-confetti';
import ApiActivityLog from './ApiActivityLog';
import DeveloperSandbox from './DeveloperSandbox';
import DeveloperIntegrationAssistant from './DeveloperIntegrationAssistant';
import RustAgentSimulator from './RustAgentSimulator';
import RustAgentBridge from './RustAgentBridge';
import RustWorkerBridge from './RustWorkerBridge';
import CarbonCredentialsApiModule from './CarbonCredentialsApiModule';
import InstitutionalPolicyGenerator from './InstitutionalPolicyGenerator';
import RustCommunicationSchemas from './RustCommunicationSchemas';
import WebhookDeliveryStatus from './WebhookDeliveryStatus';

export default function BackendArchitectureBlueprint() {
  const [activeTab, setActiveTab] = useState<'policy-builder' | 'api' | 'carbon-credentials' | 'dev-assistant' | 'rust-agent' | 'rust-bridge' | 'rust-worker-bridge' | 'rust-schemas' | 'webhooks' | 'sandbox' | 'api-log' | 'schema' | 'security' | 'architecture'>('policy-builder');
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  // Policy Builder State
  const [selectedJurisdiction, setSelectedJurisdiction] = useState<'france' | 'latam' | 'spain' | 'usa'>('france');
  const [maxDailyScreenHours, setMaxDailyScreenHours] = useState<number>(8);
  const [enforceNightCurfew, setEnforceNightCurfew] = useState<boolean>(true);
  const [nightCurfewStart, setNightCurfewStart] = useState<string>('18:30');
  const [ergonomicBreakIntervalMin, setErgonomicBreakIntervalMin] = useState<number>(45);
  const [rewardMultiplier, setRewardMultiplier] = useState<number>(1.5);
  const [customPolicyJson, setCustomPolicyJson] = useState<string>('');

  // Sample OpenAPI API Specs including Rate Limited & Webhook Delivery status tracking
  const apiEndpoints: BackendEndpointSpec[] = [
    {
      method: 'POST',
      path: '/api/v1/enterprise/data-sync/rate-limited',
      module: 'Analytics & Compliance',
      summary: 'Endpoint de alta escala con Rate Limiting (Token Bucket) para sincronización masiva de eventos de colaboradores.',
      requestPayload: JSON.stringify({
        organization_id: "org_empresa_demo",
        batch_size: 500,
        sync_timestamp: "2026-07-21T10:30:00Z"
      }, null, 2),
      responseExample: JSON.stringify({
        status: "processed",
        rate_limit_headers: {
          "X-RateLimit-Limit": 100,
          "X-RateLimit-Remaining": 88,
          "X-RateLimit-Reset": 1782291000
        },
        error_429_schema_example: {
          error: "Too Many Requests",
          message: "Rate limit exceeded. Bucket refill rate: 10 req/sec.",
          retry_after_seconds: 6
        }
      }, null, 2)
    },
    {
      method: 'GET',
      path: '/api/v1/webhooks/deliveries/status',
      module: 'Mercado Pago Webhook',
      summary: 'Rastreo y auditoría de estado de entrega de Webhooks con política de reintentos exponencial (Exponential Backoff).',
      responseExample: JSON.stringify({
        webhook_id: "wh_del_8839201",
        event_type: "payment.approved",
        attempt_count: 2,
        last_http_status: 200,
        idempotency_key: "idemp_mp_cocacola_20260721",
        payload_sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        retry_backoff_policy: {
          max_retries: 5,
          next_retry_at: null,
          status: "DELIVERED_SUCCESSFULLY"
        }
      }, null, 2)
    },
    {
      method: 'POST',
      path: '/api/v1/payments/mercadopago/create-preference',
      module: 'Mercado Pago Webhook',
      summary: 'Crea una preferencia de pago en Mercado Pago API para licencias corporativas (Seats) de empresas demo.',
      requestPayload: JSON.stringify({
        organization_id: "org_cocacola_latam",
        seat_count: 150,
        billing_cycle: "annual",
        currency: "ARS",
        payer_email: "facturacion@empresa-demo.com"
      }, null, 2),
      responseExample: JSON.stringify({
        status: "success",
        preference_id: "MP-PREF-982341",
        init_point: "https://www.mercadopago.com/checkout/v1/redirect?pref_id=MP-PREF-982341",
        total_amount: 1250000,
        currency: "ARS"
      }, null, 2)
    },
    {
      method: 'POST',
      path: '/api/v1/mobile/sync/health-data',
      module: 'Mobile Sync & Health',
      summary: 'Sincroniza datos biométricos y de actividad física desde Apple HealthKit / Google Health Connect (minutos activos, variabilidad cardíaca y pausas en movimiento).',
      requestPayload: JSON.stringify({
        employee_id: "emp_demo_882",
        device_type: "iOS_HealthKit",
        sync_timestamp: "2026-07-21T10:15:00Z",
        metrics: {
          active_ergonomic_minutes: 45,
          postural_stretches_detected: 4,
          avg_heart_rate_variability_ms: 68,
          screen_time_hours_today: 5.2
        }
      }, null, 2),
      responseExample: JSON.stringify({
        status: "synced",
        sync_id: "msync_99210",
        coins_credited: 25,
        ai_wellness_feedback: "Ritmo saludable sostenido. Variabilidad cardíaca en rango de baja fatiga."
      }, null, 2)
    },
    {
      method: 'POST',
      path: '/api/v1/focus/session/start',
      module: 'Focus & Ergonomics',
      summary: 'Inicia un bloque de enfoque corporativo o pausa ergonómica para un empleado con token JWT verificado.',
      requestPayload: JSON.stringify({
        employee_id: "emp_demo_882",
        session_type: "deep_work",
        planned_duration_minutes: 25,
        device_id: "macbook_pro_16"
      }, null, 2),
      responseExample: JSON.stringify({
        session_id: "sess_f83921",
        status: "active",
        coins_reward_on_completion: 50,
        distraction_block_active: true
      }, null, 2)
    },
    {
      method: 'GET',
      path: '/api/v1/analytics/burnout-risk',
      module: 'Analytics & Compliance',
      summary: 'Obtiene el índice acumulado de riesgo de burnout y cumplimiento ergonómico por departamento o segmento.',
      responseExample: JSON.stringify({
        organization_id: "org_cocacola_latam",
        compliance_index_percentage: 96,
        burnout_reduction_rate: "34%",
        active_ergonomic_pausas: 8900,
        high_risk_flagged_employees: 2
      }, null, 2)
    },
    {
      method: 'POST',
      path: '/api/v1/referrals/invite',
      module: 'Decentralized Referrals & Network',
      summary: 'Genera enlaces de invitación descentralizados con firmas HMAC-SHA256 para referir otras empresas manteniendo la privacidad Zero-Knowledge.',
      requestPayload: JSON.stringify({
        referrer_org_id: "org_cocacola_latam",
        referrer_employee_id: "emp_carlos_mendoza",
        target_company_domain: "pepsico-latam.com",
        referral_tier: "Gold_Ambassador"
      }, null, 2),
      responseExample: JSON.stringify({
        status: "generated",
        referral_code: "BYEBUT-COCACOLA-2026-ESG",
        invitation_url: "https://byebut.app/join?ref=BYEBUT-COCACOLA-2026-ESG",
        hmac_proof: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        reward_incentive: "500 $BBYT + 1 Ton CO2"
      }, null, 2)
    },
    {
      method: 'GET',
      path: '/api/v1/referrals/validate/:code',
      module: 'Decentralized Referrals & Network',
      summary: 'Valida la autenticidad, vigencia y privacidad de un código de referido institucional en la red P2P de ByeBut.',
      responseExample: JSON.stringify({
        valid: true,
        referral_code: "BYEBUT-COCACOLA-2026-ESG",
        referrer_org_anonymized: "Organization (Region)",
        tier_perks: {
          bonus_bbyt: 500,
          verified_co2_offset_ton: 1.0,
          discount_subscription_pct: 15
        }
      }, null, 2)
    },
    {
      method: 'POST',
      path: '/api/v1/referrals/rewards/claim',
      module: 'Decentralized Referrals & Network',
      summary: 'Reclama de forma transparente bonos de $BBYT e impacto de carbono al completarse el onboarding de una organización referida.',
      requestPayload: JSON.stringify({
        referral_code: "BYEBUT-COCACOLA-2026-ESG",
        claimed_by_org_id: "org_cocacola_latam"
      }, null, 2),
      responseExample: JSON.stringify({
        claim_status: "credited",
        transaction_hash: "0x892a71f98234bc1029e87123aa2145e",
        bbyt_credited: 500,
        new_balance_bbyt: 3450
      }, null, 2)
    }
  ];

  const jurisdictions = [
    {
      id: 'france',
      flag: '🇫🇷',
      name: 'Francia — Droit à la Déconnexion (Art. L. 2242-17)',
      desc: 'Prohibición estricta de notificaciones laborales y correos electrónicos fuera del horario de oficina con auditorías laborales de la DIRECCTE.'
    },
    {
      id: 'latam',
      flag: '🌎',
      name: 'LATAM (Argentina / Chile / México) — Ley de Teletrabajo',
      desc: 'Protección de jornada laboral, micro-pausas ergonómicas posturales cada 1 hora y descanso digital obligatorio.'
    },
    {
      id: 'spain',
      flag: '🇪🇸',
      name: 'España — LOPDGDD Garantía de Derechos Digitales (Art. 88)',
      desc: 'Derecho a la desconexión digital en el trabajo y protección contra la fatiga informática y monitoreo invasivo.'
    },
    {
      id: 'usa',
      flag: '🇺🇸',
      name: 'EE.UU. / Global — Corporate Wellness & OSHA Ergonomic Standards',
      desc: 'Incentivos de bienestar corporativo con recompensas en ByeBut Coins y métricas voluntarias de salud postural.'
    }
  ];

  const handleGeneratePolicy = () => {
    const policyObj = {
      policy_id: `pol_${selectedJurisdiction}_${Date.now()}`,
      jurisdiction: selectedJurisdiction,
      effective_date: "2026-07-21",
      rules: {
        max_daily_screen_hours: maxDailyScreenHours,
        night_curfew: {
          enabled: enforceNightCurfew,
          start_time: nightCurfewStart
        },
        ergonomic_break_interval_minutes: ergonomicBreakIntervalMin,
        coins_reward_multiplier: rewardMultiplier
      },
      audit_status: "COMPLIANT_SLA_APPROVED"
    };

    setCustomPolicyJson(JSON.stringify(policyObj, null, 2));
    confetti({ particleCount: 40, spread: 50, origin: { y: 0.7 } });
  };

  const handleCopyCode = (code: string, idx: number) => {
    navigator.clipboard.writeText(code);
    setCopiedIndex(idx);
    setTimeout(() => setCopiedIndex(null), 1500);
  };

  return (
    <div className="space-y-8 animate-fadeIn text-left" id="backend-architecture-blueprint">
      {/* Top Banner */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 text-white p-8 rounded-3xl border border-slate-800 shadow-2xl space-y-3">
        <div className="flex items-center gap-2">
          <span className="bg-purple-500/20 text-purple-300 font-mono text-[10px] font-extrabold px-3 py-1 rounded-full uppercase tracking-wider border border-purple-500/30">
            Backend Architecture & Global Compliance Engine
          </span>
          <span className="bg-emerald-500/20 text-emerald-400 font-mono text-[10px] font-extrabold px-2.5 py-1 rounded-full uppercase tracking-wider">
            Enterprise Ready (Node.js + Postgres / Rate-Limited)
          </span>
        </div>
        <h2 className="text-2xl md:text-3xl font-black font-display text-white tracking-tight">
          Arquitectura del Backend, APIs & Creador de Políticas Institucionales
        </h2>
        <p className="text-slate-300 text-xs md:text-sm max-w-3xl font-sans">
          Plataforma de alta disponibilidad con rate limiting, trazabilidad de webhooks, autenticación SSO Zero Trust y políticas de salud digital ajustadas a legislaciones internacionales.
        </p>
      </div>

      {/* Tabs bar */}
      <div className="flex flex-wrap bg-white p-2 rounded-2xl border border-slate-200/80 shadow-xs gap-2">
        {[
          { id: 'policy-builder', label: 'Creador de Políticas Institucionales', icon: Globe2 },
          { id: 'api', label: 'Rutas REST & Webhooks API', icon: Code2 },
          { id: 'carbon-credentials', label: 'CarbonCredentials API', icon: Leaf },
          { id: 'dev-assistant', label: 'Asistente AI de Integración', icon: Sparkles },
          { id: 'rust-agent', label: 'Agente Nativo Rust (Daemon)', icon: Cpu },
          { id: 'rust-bridge', label: 'RustAgentBridge (Wasm/Sidecar)', icon: Server },
          { id: 'rust-worker-bridge', label: 'RustWorkerBridge (Sidecar gRPC)', icon: Cpu },
          { id: 'rust-schemas', label: 'Esquemas gRPC & WebSockets Rust', icon: Globe2 },
          { id: 'webhooks', label: 'Webhook Delivery Status', icon: Activity },
          { id: 'sandbox', label: 'Developer Sandbox', icon: Terminal },
          { id: 'api-log', label: 'Telemetría & API Activity Log', icon: Activity },
          { id: 'schema', label: 'Esquema Base de Datos', icon: Database },
          { id: 'security', label: 'Seguridad JWT & Webhooks', icon: Lock },
          { id: 'architecture', label: 'Diagrama de Componentes', icon: Layers },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex-1 py-3 px-4 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-2 ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="hidden md:inline">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB CONTENT: INSTITUTIONAL POLICY BUILDER TOOL */}
      {activeTab === 'policy-builder' && (
        <InstitutionalPolicyGenerator />
      )}

      {/* TAB CONTENT: API ENDPOINTS */}
      {activeTab === 'api' && (
        <div className="space-y-6">
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700 font-mono">
              Enterprise REST Endpoints API Specs (Incluye Rate Limiting & Webhook Tracking)
            </span>
            <span className="text-[10px] bg-slate-900 text-white font-mono font-bold px-2.5 py-1 rounded-lg">
              OpenAPI 3.0 / Express.js Compatible
            </span>
          </div>

          <div className="grid grid-cols-1 gap-6">
            {apiEndpoints.map((ep, idx) => (
              <div key={idx} className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-md space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <span className={`px-3 py-1 rounded-xl text-xs font-black font-mono ${
                      ep.method === 'POST' ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'
                    }`}>
                      {ep.method}
                    </span>
                    <span className="font-mono text-xs font-black text-slate-900">
                      {ep.path}
                    </span>
                  </div>

                  <span className="text-[10px] font-mono bg-slate-100 text-slate-600 font-bold px-2.5 py-1 rounded-full uppercase shrink-0">
                    Módulo: {ep.module}
                  </span>
                </div>

                <p className="text-xs text-slate-600 font-sans">
                  {ep.summary}
                </p>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
                  {ep.requestPayload && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 font-bold">
                        <span>Request Body Payload (JSON):</span>
                        <button
                          onClick={() => handleCopyCode(ep.requestPayload!, idx * 10)}
                          className="hover:text-slate-900 cursor-pointer flex items-center gap-1"
                        >
                          {copiedIndex === idx * 10 ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        </button>
                      </div>
                      <pre className="p-3.5 bg-slate-900 text-slate-200 rounded-2xl font-mono text-[11px] overflow-x-auto h-44 border border-slate-800">
                        {ep.requestPayload}
                      </pre>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 font-bold">
                      <span>Response Example (200 OK / 429 Rate Limit):</span>
                      <button
                        onClick={() => handleCopyCode(ep.responseExample, idx * 10 + 1)}
                        className="hover:text-slate-900 cursor-pointer flex items-center gap-1"
                      >
                        {copiedIndex === idx * 10 + 1 ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      </button>
                    </div>
                    <pre className="p-3.5 bg-slate-900 text-emerald-400 rounded-2xl font-mono text-[11px] overflow-x-auto h-44 border border-slate-800">
                      {ep.responseExample}
                    </pre>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB CONTENT: CARBON CREDENTIALS API MODULE */}
      {activeTab === 'carbon-credentials' && (
        <CarbonCredentialsApiModule />
      )}

      {/* TAB CONTENT: DEVELOPER INTEGRATION ASSISTANT */}
      {activeTab === 'dev-assistant' && (
        <DeveloperIntegrationAssistant />
      )}

      {/* TAB CONTENT: RUST AGENT SIMULATOR */}
      {activeTab === 'rust-agent' && (
        <RustAgentSimulator />
      )}

      {/* TAB CONTENT: RUST AGENT BRIDGE (Wasm / Sidecar) */}
      {activeTab === 'rust-bridge' && (
        <RustAgentBridge />
      )}

      {/* TAB CONTENT: RUST WORKER BRIDGE (High-Frequency Sidecar gRPC) */}
      {activeTab === 'rust-worker-bridge' && (
        <RustWorkerBridge />
      )}

      {/* TAB CONTENT: RUST COMMUNICATION SCHEMAS (gRPC & WEBSOCKETS) */}
      {activeTab === 'rust-schemas' && (
        <RustCommunicationSchemas />
      )}

      {/* TAB CONTENT: WEBHOOK DELIVERY STATUS */}
      {activeTab === 'webhooks' && (
        <WebhookDeliveryStatus />
      )}

      {/* TAB CONTENT: API ACTIVITY LOG */}
      {activeTab === 'api-log' && (
        <ApiActivityLog />
      )}

      {/* TAB CONTENT: DEVELOPER SANDBOX */}
      {activeTab === 'sandbox' && (
        <DeveloperSandbox />
      )}

      {/* TAB CONTENT: DATABASE SCHEMA */}
      {activeTab === 'schema' && (
        <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
            <Database className="w-6 h-6 text-purple-600" />
            <div>
              <h3 className="text-base font-black text-slate-900 font-display">
                Esquema Relacional Drizzle ORM / PostgreSQL
              </h3>
              <p className="text-xs text-slate-500 font-sans">
                Definición de tablas relacionales para organizaciones, usuarios, licencias, eventos webhook de Mercado Pago y auditoría de burnout.
              </p>
            </div>
          </div>

          <pre className="p-5 bg-slate-900 text-purple-300 rounded-2xl font-mono text-xs overflow-x-auto leading-relaxed border border-slate-800">
{`import { pgTable, text, integer, timestamp, boolean, varchar } from 'drizzle-orm/pg-core';

export const organizations = pgTable('organizations', {
  id: text('id').primaryKey(),
  brandName: varchar('brand_name', { length: 255 }).notNull(),
  segment: varchar('segment', { length: 50 }).notNull(), // 'enterprise' | 'hospital' | 'government'
  totalSeats: integer('total_seats').default(100),
  activeFocusHours: integer('active_focus_hours').default(0),
  complianceIndex: integer('compliance_index').default(95),
  createdAt: timestamp('created_at').defaultNow()
});

export const employees = pgTable('employees', {
  id: text('id').primaryKey(),
  orgId: text('org_id').references(() => organizations.id),
  email: varchar('email', { length: 255 }).unique().notNull(),
  role: varchar('role', { length: 50 }).default('employee'),
  byeButCoinsBalance: integer('byebut_coins_balance').default(0),
  lastErgonomicBreakAt: timestamp('last_ergonomic_break_at')
});

export const webhookEvents = pgTable('webhook_events', {
  id: text('id').primaryKey(),
  provider: varchar('provider', { length: 50 }).default('mercadopago'),
  externalId: varchar('external_id', { length: 255 }),
  eventType: varchar('event_type', { length: 100 }),
  status: varchar('status', { length: 50 }).default('processed'),
  payload: text('payload'),
  receivedAt: timestamp('received_at').defaultNow()
});`}
          </pre>
        </div>
      )}

      {/* TAB CONTENT: SECURITY */}
      {activeTab === 'security' && (
        <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
            <ShieldCheck className="w-6 h-6 text-emerald-600" />
            <div>
              <h3 className="text-base font-black text-slate-900 font-display">
                Seguridad, SSO Zero Trust & Verificación de Firma de Webhooks
              </h3>
              <p className="text-xs text-slate-500 font-sans">
                Protección mediante tokens HMAC-SHA256 para eventos de pago de Mercado Pago, firmas de tokens JWT y SSO Okta / Azure AD.
              </p>
            </div>
          </div>

          <div className="bg-slate-900 text-slate-200 p-5 rounded-2xl font-mono text-xs overflow-x-auto">
            <pre className="text-emerald-400">
{`// Express.js middleware to verify Mercado Pago HMAC-SHA256 Signature
import crypto from 'crypto';

export function verifyMercadoPagoSignature(req, res, next) {
  const xSignature = req.headers['x-signature'];
  const xRequestId = req.headers['x-request-id'];
  const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;

  if (!xSignature || !secret) {
    return res.status(401).json({ error: 'Missing security headers' });
  }

  // Parse ts and v1 from signature header
  const parts = xSignature.split(',');
  const ts = parts.find(p => p.startsWith('ts='))?.split('=')[1];
  const hash = parts.find(p => p.startsWith('v1='))?.split('=')[1];

  const manifest = \`id:\${req.query['data.id']};request-id:\${xRequestId};ts:\${ts};\`;
  const computedHash = crypto.createHmac('sha256', secret).update(manifest).digest('hex');

  if (computedHash !== hash) {
    return res.status(403).json({ error: 'Invalid webhook signature' });
  }

  next();
}`}
            </pre>
          </div>
        </div>
      )}

      {/* TAB CONTENT: ARCHITECTURE */}
      {activeTab === 'architecture' && (
        <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-md space-y-6">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
            <Server className="w-6 h-6 text-sky-600" />
            <div>
              <h3 className="text-base font-black text-slate-900 font-display">
                Diagrama de Flujo de Datos & Microservicios
              </h3>
              <p className="text-xs text-slate-500 font-sans">
                Interacción cliente React/Vite, Servidor Node.js API Gateway, Mercado Pago Webhooks y Postgres.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs font-mono text-center">
            <div className="bg-slate-100 p-4 rounded-2xl border border-slate-300 space-y-2">
              <span className="text-lg">💻</span>
              <div className="font-black text-slate-900">1. Client Apps</div>
              <p className="text-[10px] text-slate-500 font-sans">
                React SPA, iOS/Android Apps, Chrome Extension para bloqueo de distracciones.
              </p>
            </div>

            <div className="bg-sky-50 p-4 rounded-2xl border border-sky-300 space-y-2">
              <span className="text-lg">⚡</span>
              <div className="font-black text-sky-900">2. Node.js API Gateway</div>
              <p className="text-[10px] text-sky-700 font-sans">
                JWT Auth, Rate Limiting, Control de Seats corporativos y Puntos ByeBut Coins.
              </p>
            </div>

            <div className="bg-purple-50 p-4 rounded-2xl border border-purple-300 space-y-2">
              <span className="text-lg">🗄️</span>
              <div className="font-black text-purple-900">3. PostgreSQL / Drizzle</div>
              <p className="text-[10px] text-purple-700 font-sans">
                Almacenamiento persistente de organizaciones, empleados y métricas de burnout.
              </p>
            </div>

            <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-300 space-y-2">
              <span className="text-lg">💳</span>
              <div className="font-black text-emerald-900">4. Mercado Pago API</div>
              <p className="text-[10px] text-emerald-700 font-sans">
                Cobro recurrente de licencias B2B/B2G, facturación fiscal y eventos webhook.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
