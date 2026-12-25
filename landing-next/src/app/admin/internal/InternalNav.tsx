'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/admin/internal', label: 'Hub', exact: true },
  { href: '/admin/internal/system', label: 'Sistema' },
  { href: '/admin/internal/monitoring', label: 'Monitoreo' },
  { href: '/admin/internal/incidents', label: 'Incidentes' },
  { href: '/admin/internal/predictions', label: 'Predicciones' },
  { href: '/admin/internal/oracle-flow', label: 'Oracle Flow' },
  { href: '/admin/internal/provenance', label: 'Provenance' },
  { href: '/admin/internal/valuation', label: 'Valuation' },
  { href: '/admin/internal/market-research', label: 'Research' },
  { href: '/admin/internal/marketing', label: 'Marketing' },
  { href: '/admin/internal/growth', label: 'Growth' },
  { href: '/admin/internal/kyc', label: 'KYC' },
  { href: '/admin/internal/devices', label: 'Dispositivos' },
  { href: '/admin/internal/arita', label: 'Arita' },
  { href: '/admin/internal/settings', label: 'Ajustes' },
  { href: '/admin/internal/org-admin', label: 'Organizaciones' },
  { href: '/admin/internal/guardian', label: 'Guardian' },
  { href: '/admin/internal/innovation', label: 'Innovation Hub' },
  { href: '/admin/internal/agent', label: 'Agent' },
  { href: '/admin/internal/agent-tasks', label: 'Agent Tasks' },
  { href: '/admin/internal/chat-hub', label: 'Chat Hub' },
  { href: '/admin/internal/ai', label: 'AI' },
  { href: '/admin/internal/automation', label: 'Automation' },
  { href: '/admin/internal/debt-technical', label: 'Deuda técnica' },
  { href: '/admin/internal/subagent-executor', label: 'Subagentes' },
  { href: '/admin/internal/glyphs', label: 'Glyphs' },
  { href: '/admin/internal/packs', label: 'Packs' },
  { href: '/admin/internal/swarm-intelligence', label: 'Swarm' },
  { href: '/admin/internal/ui-optimization', label: 'UI Optimization' },
  { href: '/admin/internal/repairs', label: 'Repairs' },
  { href: '/admin/internal/swarm-trainer', label: 'Swarm Trainer' },
  { href: '/admin/internal/video-studio', label: 'Video Studio' },
  { href: '/ide', label: 'IDE' },
];

export function InternalNav() {
  const pathname = usePathname();

  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname.startsWith(href);

  return (
    <nav className="flex items-center gap-1 overflow-x-auto px-4 py-2">
      {LINKS.map((link) => {
        const active = isActive(link.href, link.exact);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              active
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
            }`}
          >
            {link.label}
          </Link>
        );
      })}
      <span className="mx-2 h-4 w-px bg-white/10" />
      <Link
        href="/admin"
        className="whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-slate-400 transition-colors hover:bg-white/5 hover:text-slate-200"
      >
        ← Admin
      </Link>
      <Link
        href="/dashboard"
        className="whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-slate-400 transition-colors hover:bg-white/5 hover:text-slate-200"
      >
        Dashboard cliente
      </Link>
    </nav>
  );
}
