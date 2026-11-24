'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search,
  CornerDownLeft,
  MonitorSmartphone,
  Leaf,
  ShieldCheck,
  Gem,
  ShoppingBag,
  Wallet,
  TrendingUp,
  Eye,
  LayoutGrid,
  CreditCard,
  BadgeCheck,
  Megaphone,
  Gift,
  Settings,
  Cpu,
  KeyRound,
  Code2,
  ArrowUpRight,
  LayoutDashboard,
  type LucideIcon,
} from 'lucide-react';

interface HubEntry {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
  accent: string;
  keywords: string;
}

const GROUPS: { id: string; label: string; entries: HubEntry[] }[] = [
  {
    id: 'todo',
    label: 'Todo',
    entries: [
      {
        href: '/dashboard/devices',
        label: 'Dispositivos',
        description: 'Flota, reglas y Smart TVs',
        icon: MonitorSmartphone,
        accent: 'text-emerald-400',
        keywords: 'devices dispositivos tv reglas',
      },
      {
        href: '/dashboard/carbon',
        label: 'Carbono',
        description: 'Huella y créditos CO₂',
        icon: Leaf,
        accent: 'text-green-400',
        keywords: 'carbon co2 huella ambiental',
      },
      {
        href: '/dashboard/esg',
        label: 'ESG',
        description: 'Reportes y métricas',
        icon: ShieldCheck,
        accent: 'text-blue-400',
        keywords: 'esg sostenibilidad reportes',
      },
      {
        href: '/dashboard/esg-certificates',
        label: 'Certificados',
        description: 'Credenciales verificables',
        icon: BadgeCheck,
        accent: 'text-indigo-400',
        keywords: 'certificados esg credenciales',
      },
      {
        href: '/dashboard/nft',
        label: 'NFT',
        description: 'Miners y ecosistema Web3',
        icon: Gem,
        accent: 'text-purple-400',
        keywords: 'nft web3 miners blockchain',
      },
      {
        href: '/dashboard/marketplace',
        label: 'Marketplace',
        description: 'Puntos y recompensas',
        icon: ShoppingBag,
        accent: 'text-amber-400',
        keywords: 'marketplace tienda puntos',
      },
      {
        href: '/dashboard/wallet',
        label: 'Wallet',
        description: 'Cripto y balances',
        icon: Wallet,
        accent: 'text-yellow-400',
        keywords: 'wallet cripto dinero',
      },
      {
        href: '/dashboard/zkp',
        label: 'ZKP',
        description: 'Pruebas de conocimiento cero',
        icon: KeyRound,
        accent: 'text-slate-300',
        keywords: 'zkp privacidad pruebas',
      },
      {
        href: '/dashboard/predictions',
        label: 'Predicciones',
        description: 'Forecasts por dominio',
        icon: TrendingUp,
        accent: 'text-sky-400',
        keywords: 'predicciones forecast ai',
      },
      {
        href: '/dashboard/monitoring',
        label: 'Monitoreo',
        description: 'Analytics y reportes',
        icon: Eye,
        accent: 'text-cyan-300',
        keywords: 'monitoring analytics métricas',
      },
      {
        href: '/dashboard/my-apps',
        label: 'Mis Apps',
        description: 'Apps generadas',
        icon: LayoutGrid,
        accent: 'text-lime-400',
        keywords: 'apps aplicaciones generadas',
      },
      {
        href: '/dashboard/billing',
        label: 'Facturación',
        description: 'Plan y pagos',
        icon: CreditCard,
        accent: 'text-emerald-300',
        keywords: 'billing pagos suscripción',
      },
      {
        href: '/dashboard/kyc',
        label: 'KYC',
        description: 'Verificación de identidad',
        icon: BadgeCheck,
        accent: 'text-teal-300',
        keywords: 'kyc identidad verificación',
      },
      {
        href: '/dashboard/marketing',
        label: 'Marketing',
        description: 'Campañas y audiencia',
        icon: Megaphone,
        accent: 'text-pink-400',
        keywords: 'marketing campañas',
      },
      {
        href: '/dashboard/referrals',
        label: 'Referidos',
        description: 'Invitá y ganá',
        icon: Gift,
        accent: 'text-rose-300',
        keywords: 'referidos invites amigos',
      },
      {
        href: '/dashboard/api',
        label: 'API',
        description: 'Llaves y documentación',
        icon: Code2,
        accent: 'text-slate-400',
        keywords: 'api developers llaves',
      },
      {
        href: '/dashboard/system',
        label: 'Sistema',
        description: 'Salud de la plataforma',
        icon: Cpu,
        accent: 'text-slate-300',
        keywords: 'sistema health status',
      },
      {
        href: '/dashboard/settings',
        label: 'Configuración',
        description: 'Preferencias de cuenta',
        icon: Settings,
        accent: 'text-slate-400',
        keywords: 'settings ajustes cuenta',
      },
    ],
  },
  {
    id: 'ecosistema',
    label: 'Ecosistema',
    entries: [
      {
        href: '/dashboard/devices',
        label: 'Dispositivos',
        description: 'Flota, reglas y Smart TVs',
        icon: MonitorSmartphone,
        accent: 'text-emerald-400',
        keywords: 'devices dispositivos tv reglas',
      },
      {
        href: '/dashboard/carbon',
        label: 'Carbono',
        description: 'Huella y créditos CO₂',
        icon: Leaf,
        accent: 'text-green-400',
        keywords: 'carbon co2 huella ambiental',
      },
      {
        href: '/dashboard/esg',
        label: 'ESG',
        description: 'Reportes y métricas',
        icon: ShieldCheck,
        accent: 'text-blue-400',
        keywords: 'esg sostenibilidad reportes',
      },
      {
        href: '/dashboard/esg-certificates',
        label: 'Certificados',
        description: 'Credenciales verificables',
        icon: BadgeCheck,
        accent: 'text-indigo-400',
        keywords: 'certificados esg credenciales',
      },
      {
        href: '/dashboard/nft',
        label: 'NFT',
        description: 'Miners y ecosistema Web3',
        icon: Gem,
        accent: 'text-purple-400',
        keywords: 'nft web3 miners blockchain',
      },
      {
        href: '/dashboard/marketplace',
        label: 'Marketplace',
        description: 'Puntos y recompensas',
        icon: ShoppingBag,
        accent: 'text-amber-400',
        keywords: 'marketplace tienda puntos',
      },
      {
        href: '/dashboard/wallet',
        label: 'Wallet',
        description: 'Cripto y balances',
        icon: Wallet,
        accent: 'text-yellow-400',
        keywords: 'wallet cripto dinero',
      },
      {
        href: '/dashboard/zkp',
        label: 'ZKP',
        description: 'Pruebas de conocimiento cero',
        icon: KeyRound,
        accent: 'text-slate-300',
        keywords: 'zkp privacidad pruebas',
      },
    ],
  },
  {
    id: 'gestion',
    label: 'Gestión',
    entries: [
      {
        href: '/dashboard/predictions',
        label: 'Predicciones',
        description: 'Forecasts por dominio',
        icon: TrendingUp,
        accent: 'text-sky-400',
        keywords: 'predicciones forecast ai',
      },
      {
        href: '/dashboard/monitoring',
        label: 'Monitoreo',
        description: 'Analytics y reportes',
        icon: Eye,
        accent: 'text-cyan-300',
        keywords: 'monitoring analytics métricas',
      },
      {
        href: '/dashboard/my-apps',
        label: 'Mis Apps',
        description: 'Apps generadas',
        icon: LayoutGrid,
        accent: 'text-lime-400',
        keywords: 'apps aplicaciones generadas',
      },
      {
        href: '/dashboard/billing',
        label: 'Facturación',
        description: 'Plan y pagos',
        icon: CreditCard,
        accent: 'text-emerald-300',
        keywords: 'billing pagos suscripción',
      },
      {
        href: '/dashboard/kyc',
        label: 'KYC',
        description: 'Verificación de identidad',
        icon: BadgeCheck,
        accent: 'text-teal-300',
        keywords: 'kyc identidad verificación',
      },
      {
        href: '/dashboard/marketing',
        label: 'Marketing',
        description: 'Campañas y audiencia',
        icon: Megaphone,
        accent: 'text-pink-400',
        keywords: 'marketing campañas',
      },
      {
        href: '/dashboard/referrals',
        label: 'Referidos',
        description: 'Invitá y ganá',
        icon: Gift,
        accent: 'text-rose-300',
        keywords: 'referidos invites amigos',
      },
      {
        href: '/dashboard/api',
        label: 'API',
        description: 'Llaves y documentación',
        icon: Code2,
        accent: 'text-slate-400',
        keywords: 'api developers llaves',
      },
      {
        href: '/dashboard/system',
        label: 'Sistema',
        description: 'Salud de la plataforma',
        icon: Cpu,
        accent: 'text-slate-300',
        keywords: 'sistema health status',
      },
      {
        href: '/dashboard/settings',
        label: 'Configuración',
        description: 'Preferencias de cuenta',
        icon: Settings,
        accent: 'text-slate-400',
        keywords: 'settings ajustes cuenta',
      },
    ],
  },
];

const ALL_ENTRIES = GROUPS[0].entries;

export function CommandHub() {
  const [active, setActive] = useState('todo');
  const [query, setQuery] = useState('');
  const router = useRouter();

  // Paleta Ctrl+K
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [paletteIndex, setPaletteIndex] = useState(0);
  const paletteInputRef = useRef<HTMLInputElement>(null);

  const paletteResults = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return ALL_ENTRIES;
    return ALL_ENTRIES.filter(
      (e) =>
        e.label.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        e.keywords.includes(q)
    );
  }, [paletteQuery]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        setPaletteQuery('');
        setPaletteIndex(0);
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (paletteOpen) {
      setPaletteIndex(0);
      setTimeout(() => paletteInputRef.current?.focus(), 30);
    }
  }, [paletteOpen, paletteQuery]);

  const go = (href: string) => {
    setPaletteOpen(false);
    router.push(href);
  };

  const group = GROUPS.find((g) => g.id === active) ?? GROUPS[0];
  const q = query.trim().toLowerCase();
  const entries = q
    ? GROUPS[0].entries.filter(
        (e) =>
          e.label.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q) ||
          e.keywords.includes(q)
      )
    : group.entries;

  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[#0D1117]/60 overflow-hidden">
      {/* Header con tabs + búsqueda */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 pt-4 pb-3 border-b border-white/[0.06]">
        <div className="flex items-center gap-1 rounded-xl bg-white/[0.04] p-1 w-fit">
          {GROUPS.map((g) => (
            <button
              key={g.id}
              onClick={() => setActive(g.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 ${
                active === g.id
                  ? 'bg-[#1E293B] text-white shadow-sm border border-white/[0.08]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {g.label}
              <span className="ml-1.5 text-[10px] text-slate-500">{g.entries.length}</span>
            </button>
          ))}
        </div>
        <div className="relative sm:ml-auto w-full sm:w-56">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar módulo…"
            onKeyDown={(e) => {
              if (e.key === 'k' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                setPaletteOpen(true);
              }
            }}
            className="w-full bg-white/[0.04] border border-white/[0.08] rounded-lg pl-3 pr-8 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/40 focus:bg-white/[0.06] transition-colors"
          />
          <button
            onClick={() => setPaletteOpen(true)}
            className="absolute right-2 top-1/2 -translate-y-1/2 hidden sm:flex items-center gap-1 rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:text-slate-300 hover:border-white/[0.15] transition-colors"
            title="Abrir paleta de comandos"
          >
            <Search className="h-3 w-3" />
            Ctrl K
          </button>
          {q && (
            <button
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 text-xs"
              aria-label="Limpiar búsqueda"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Grid compacto */}
      <div className="p-3">
        {entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <LayoutDashboard className="h-8 w-8 text-slate-600 mb-2" />
            <p className="text-sm text-slate-400">No hay módulos que coincidan con “{query}”</p>
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {entries.map((entry) => (
              <Link
                key={entry.href}
                href={entry.href}
                className="group relative flex items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 hover:border-white/[0.1] hover:bg-white/[0.04] transition-all duration-200"
              >
                <div className="shrink-0 rounded-lg bg-white/[0.05] p-2 group-hover:bg-white/[0.08] group-hover:scale-105 transition-all">
                  <entry.icon className={`h-4 w-4 ${entry.accent}`} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-slate-200 truncate">
                      {entry.label}
                    </span>
                    <ArrowUpRight className="h-3 w-3 text-slate-600 group-hover:text-emerald-400 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">{entry.description}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Paleta de comandos Ctrl+K */}
      {paletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-sm pt-[12vh] px-4"
          onClick={() => setPaletteOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-white/[0.1] bg-[#0D1117] shadow-2xl shadow-black/50 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3">
              <Search className="h-4 w-4 text-slate-500 shrink-0" />
              <input
                ref={paletteInputRef}
                type="text"
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setPaletteIndex((i) => Math.min(i + 1, paletteResults.length - 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setPaletteIndex((i) => Math.max(i - 1, 0));
                  } else if (e.key === 'Enter' && paletteResults[paletteIndex]) {
                    go(paletteResults[paletteIndex].href);
                  }
                }}
                placeholder="Ir a… (escribí para filtrar)"
                className="flex-1 bg-transparent text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none"
              />
              <kbd className="hidden sm:block rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 text-[10px] text-slate-500">
                ESC
              </kbd>
            </div>
            <div className="max-h-[50vh] overflow-y-auto p-2">
              {paletteResults.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-slate-500">
                  Sin resultados para “{paletteQuery}”
                </p>
              ) : (
                paletteResults.map((entry, i) => (
                  <button
                    key={entry.href}
                    onMouseEnter={() => setPaletteIndex(i)}
                    onClick={() => go(entry.href)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                      i === paletteIndex ? 'bg-white/[0.06]' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="shrink-0 rounded-lg bg-white/[0.05] p-2">
                      <entry.icon className={`h-4 w-4 ${entry.accent}`} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-slate-200 truncate">
                        {entry.label}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">{entry.description}</p>
                    </div>
                    {i === paletteIndex && (
                      <CornerDownLeft className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                    )}
                  </button>
                ))
              )}
            </div>
            <div className="flex items-center gap-4 border-t border-white/[0.08] px-4 py-2 text-[10px] text-slate-600">
              <span>↑↓ navegar</span>
              <span>↵ abrir</span>
              <span>esc cerrar</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
