import Link from 'next/link';
import {
  ShieldAlert,
  Sparkles,
  Bot,
  ListTodo,
  BrainCircuit,
  Workflow,
  FileWarning,
  Boxes,
  Network,
  MonitorSmartphone,
  ExternalLink,
  Gauge,
  Activity,
  TrendingUp,
  GitCommit,
  Calculator,
  Megaphone,
  BadgeCheck,
  Smartphone,
  Settings,
  Building2,
  BarChart3,
} from 'lucide-react';

export const metadata = {
  title: 'Herramientas internas | ByeBut Admin',
};

const CONSOLES = [
  {
    href: '/admin/internal/system',
    icon: Gauge,
    title: 'Sistema',
    desc: 'Compass, Escuadra, Pulso, agentes, eventos, logs, batería y código.',
  },
  {
    href: '/admin/internal/monitoring',
    icon: Activity,
    title: 'Monitoreo',
    desc: 'Analytics y reportes de plataforma (B2B, en evaluación de scope).',
  },
  {
    href: '/admin/internal/incidents',
    icon: ShieldAlert,
    title: 'Incidentes',
    desc: 'Incident command: error rate, deploys correlacionados y timelines de triage.',
  },
  {
    href: '/admin/internal/predictions',
    icon: TrendingUp,
    title: 'Predicciones',
    desc: 'Métricas del motor de predicción por dominio y auto-tuning.',
  },
  {
    href: '/admin/internal/provenance',
    icon: GitCommit,
    title: 'Provenance',
    desc: 'Consulta admin-only de commits Git y sus metadatos de origen.',
  },
  {
    href: '/admin/internal/valuation',
    icon: Calculator,
    title: 'Valuation',
    desc: 'Valoración interna de la plataforma (admin-only).',
  },
  {
    href: '/admin/internal/marketing',
    icon: Megaphone,
    title: 'Marketing',
    desc: 'Métricas de funnel, campañas y audiencia.',
  },
  {
    href: '/admin/internal/kyc',
    icon: BadgeCheck,
    title: 'KYC',
    desc: 'Verificación de identidad y compliance.',
  },
  {
    href: '/admin/internal/devices',
    icon: Smartphone,
    title: 'Dispositivos',
    desc: 'Flota de dispositivos, Smart TVs, reglas y vinculación.',
  },
  {
    href: '/admin/internal/settings',
    icon: Settings,
    title: 'Ajustes',
    desc: 'Configuración de cuenta y preferencias.',
  },
  {
    href: '/admin/internal/org-admin',
    icon: Building2,
    title: 'Organizaciones',
    desc: 'Gestión de orgs, miembros e invitaciones.',
  },
  {
    href: '/admin/internal/innovation',
    icon: Sparkles,
    title: 'Innovation Hub',
    desc: 'Orquestador de 6 motores: DIANA, SPARK, OMNI-TEST, NEXUS, CHRONOS y GUARDIAN.',
  },
  {
    href: '/admin/internal/agent',
    icon: Bot,
    title: 'Agent · Operator Console',
    desc: 'Consola de operación del agente ByeBut.',
  },
  {
    href: '/admin/internal/agent-tasks',
    icon: ListTodo,
    title: 'Agent Tasks',
    desc: 'Delegación de tareas en tiempo real.',
  },
  {
    href: '/admin/internal/ai',
    icon: BrainCircuit,
    title: 'AI Orchestrator',
    desc: 'Pipeline de ejecución en 7 pasos con métricas de latencia y SLA.',
  },
  {
    href: '/admin/internal/automation',
    icon: Workflow,
    title: 'Automation',
    desc: 'Métricas de healing y predicción, optimización de thresholds.',
  },
  {
    href: '/admin/internal/debt-technical',
    icon: FileWarning,
    title: 'Deuda técnica',
    desc: 'Items de deuda, endpoints sin auth y hallazgos de remediación.',
  },
  {
    href: '/admin/internal/subagent-executor',
    icon: Boxes,
    title: 'Subagent Executor',
    desc: 'Ejecución de subagentes y roadmaps.',
  },
  {
    href: '/admin/internal/swarm-intelligence',
    icon: Network,
    title: 'Swarm Intelligence',
    desc: 'AI Sovereign Orchestrator — multi-agent swarm dashboard.',
  },
  {
    href: '/admin/internal/ui-optimization',
    icon: MonitorSmartphone,
    title: 'UI Optimization',
    desc: 'Predicciones y A/B tests de optimización de interfaz.',
  },
  {
    href: '/admin/internal/asset-tracker',
    icon: BarChart3,
    title: 'Asset Tracker',
    desc: 'Sistema unificado de tracking de activos con gamificación.',
  },
];

export default function AdminInternalHub() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">Herramientas internas</h1>
        <p className="mt-1 text-sm text-slate-400">
          Consolas de desarrollo y operación. No visibles para usuarios finales.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CONSOLES.map((c) => (
          <Link
            key={c.href}
            href={c.href}
            className="group rounded-xl border border-white/[0.08] bg-[#151B2E] p-5 transition-colors hover:border-emerald-500/40"
          >
            <div className="mb-3 flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
                <c.icon className="h-5 w-5" />
              </span>
              <h2 className="font-semibold text-white">{c.title}</h2>
            </div>
            <p className="text-sm text-slate-400">{c.desc}</p>
          </Link>
        ))}

        <a
          href="/ide"
          className="group rounded-xl border border-dashed border-white/[0.15] bg-transparent p-5 transition-colors hover:border-emerald-500/40"
        >
          <div className="mb-3 flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/[0.05] text-slate-300">
              <ExternalLink className="h-5 w-5" />
            </span>
            <h2 className="font-semibold text-white">IDE / Studio</h2>
          </div>
          <p className="text-sm text-slate-400">
            Entorno de desarrollo integrado y generador de apps (ruta propia /ide).
          </p>
        </a>
      </div>
    </main>
  );
}
