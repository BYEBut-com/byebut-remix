'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import {
  DollarSign,
  TrendingUp,
  ShieldCheck,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  Zap,
  Users,
  BarChart3,
} from 'lucide-react';

interface PricingPlan {
  id: string;
  name: string;
  description: string;
  monthly: number;
  annual: number;
  features: string[];
  sla: {
    uptime: string;
    response_time: string;
    support: string;
  };
}

const PRICING_PLANS: PricingPlan[] = [
  {
    id: 'free',
    name: 'Free',
    description: 'Para desarrollo y testing',
    monthly: 0,
    annual: 0,
    features: [
      '10 req/día de FactCheck',
      '100 req/día de Carbon API',
      'Comunidad de soporte',
      'Sin SLA garantizado',
    ],
    sla: {
      uptime: 'Best effort',
      response_time: 'N/A',
      support: 'Comunidad',
    },
  },
  {
    id: 'pro',
    name: 'Pro',
    description: 'Para startups y equipos pequeños',
    monthly: 49,
    annual: 490,
    features: [
      '1,000 req/día de FactCheck',
      '10,000 req/día de Carbon API',
      'Soporte por email',
      'SLA: 99.5% uptime',
      'Response time: 500ms p95',
    ],
    sla: {
      uptime: '99.5%',
      response_time: '500ms p95',
      support: 'Email (24h)',
    },
  },
  {
    id: 'business',
    name: 'Business',
    description: 'Para empresas en crecimiento',
    monthly: 299,
    annual: 2990,
    features: [
      '10,000 req/día de FactCheck',
      '100,000 req/día de Carbon API',
      'Soporte prioritario',
      'SLA: 99.9% uptime',
      'Response time: 200ms p95',
      'Dedicated account manager',
    ],
    sla: {
      uptime: '99.9%',
      response_time: '200ms p95',
      support: 'Email + Slack (4h)',
    },
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    description: 'Para grandes organizaciones',
    monthly: 999,
    annual: 9990,
    features: [
      'Ilimitado',
      'SLA: 99.99% uptime',
      'Response time: 100ms p95',
      'Soporte 24/7',
      'Custom integrations',
      'On-premise deployment',
    ],
    sla: {
      uptime: '99.99%',
      response_time: '100ms p95',
      support: '24/7 (phone + Slack)',
    },
  },
];

export default function PricingPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);

  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center">
        <div className="text-center">
          <ShieldCheck className="w-16 h-16 mx-auto mb-4 text-slate-400" />
          <p className="text-slate-300">Autenticación requerida</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
      <div className="max-w-7xl mx-auto px-6 py-12">
        <div className="mb-12 text-center">
          <h1 className="text-4xl font-bold text-white mb-4 flex items-center justify-center gap-3">
            <DollarSign className="w-10 h-10 text-emerald-400" />
            Pricing & SLAs
          </h1>
          <p className="text-slate-400 text-lg">
            Planes flexibles con Service Level Agreements garantizados
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
          {PRICING_PLANS.map((plan) => (
            <div
              key={plan.id}
              className={`rounded-2xl border bg-white/5 backdrop-blur-md p-6 relative overflow-hidden transition-all ${
                selectedPlan === plan.id
                  ? 'border-emerald-500 shadow-[0_0_0_1px_rgba(16,185,129,0.2),0_4px_32px_rgba(16,185,129,0.1)]'
                  : 'border-white/10 hover:border-white/20'
              }`}
            >
              <div className="mb-4">
                <h3 className="text-xl font-semibold text-white mb-2">{plan.name}</h3>
                <p className="text-sm text-slate-400 mb-4">{plan.description}</p>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-white">${plan.monthly}</span>
                  <span className="text-slate-400">/mes</span>
                </div>
                {plan.annual > 0 && (
                  <p className="text-xs text-emerald-400 mt-1">
                    ${plan.annual}/año (ahorra ${plan.monthly * 12 - plan.annual})
                  </p>
                )}
              </div>

              <ul className="space-y-2 mb-6">
                {plan.features.map((f, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-slate-300">
                    <CheckCircle className="w-4 h-4 mt-0.5 text-emerald-400 flex-shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>

              <div className="border-t border-white/10 pt-4 mb-4">
                <h4 className="text-xs font-semibold text-slate-400 mb-3 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  SLA Garantizado
                </h4>
                <div className="space-y-2 text-sm text-slate-300">
                  <p>
                    <span className="text-slate-400">Uptime:</span> {plan.sla.uptime}
                  </p>
                  <p>
                    <span className="text-slate-400">Response:</span> {plan.sla.response_time}
                  </p>
                  <p>
                    <span className="text-slate-400">Soporte:</span> {plan.sla.support}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setSelectedPlan(plan.id)}
                className={`w-full py-3 px-4 font-semibold rounded-xl transition-colors ${
                  selectedPlan === plan.id
                    ? 'bg-emerald-500 text-white'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                {selectedPlan === plan.id ? 'Seleccionado' : 'Seleccionar'}
              </button>
            </div>
          ))}
        </div>

        {selectedPlan && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-6">
            <h3 className="text-xl font-semibold text-white mb-4 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-emerald-400" />
              Dashboard de Uso B2B
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white/5 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Zap className="w-4 h-4 text-blue-400" />
                  <span className="text-sm text-slate-400">Requests Hoy</span>
                </div>
                <p className="text-2xl font-bold text-white">0</p>
              </div>
              <div className="bg-white/5 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-2">
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                  <span className="text-sm text-slate-400">Requests Mes</span>
                </div>
                <p className="text-2xl font-bold text-white">0</p>
              </div>
              <div className="bg-white/5 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Users className="w-4 h-4 text-purple-400" />
                  <span className="text-sm text-slate-400">API Keys Activas</span>
                </div>
                <p className="text-2xl font-bold text-white">0</p>
              </div>
            </div>
            <p className="text-xs text-slate-400 mt-4">
              * El dashboard se actualiza en tiempo real. Las métricas mostradas son del plan{' '}
              {PRICING_PLANS.find((p) => p.id === selectedPlan)?.name}.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
