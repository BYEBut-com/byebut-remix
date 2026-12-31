'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Smartphone,
  Leaf,
  BarChart3,
  ShoppingBag,
  Users,
  Trophy,
  Settings,
  Building2,
  BookOpen,
  Menu,
  User,
  X,
  ChevronRight,
  LogOut,
  CreditCard,
  Film,
  Brain,
  Activity,
  Calculator,
  Wallet,
  Gem,
  ShieldCheck,
  Fingerprint,
  Tv,
  MessageCircle,
  type LucideProps,
} from 'lucide-react';
import {
  getNavigationItems,
  type AccountType,
  type NavIconName,
  type Role,
} from '@/lib/navigation-config';
import { isInternalAdminRole, resolveModules } from '@/lib/modules';
import { resolveAccountType } from '@/lib/account-type';
import { useAuth } from '@/contexts/AuthContext';
import { useSubscription } from '@/hooks/useSubscription';
import { OrgSelector } from '@/components/OrgSelector';
import TrialBanner from '@/components/dashboard/TrialBanner';
import ModulePaywall from '@/components/dashboard/ModulePaywall';
import { ChronosCommandTrigger } from '@/components/interactive/ChronosOmniCommand';
import { resolveVerticalFromPath } from '@/lib/chronos-engine';
import { VerticalLegalNotice } from '@/components/legal/VerticalLegalNotice';

// Map icon name strings → Lucide components (avoids JSX in the config file)
const ICON_MAP: Record<NavIconName, (props: LucideProps) => React.JSX.Element> = {
  LayoutDashboard: (p: LucideProps) => <LayoutDashboard {...p} />,
  Smartphone: (p: LucideProps) => <Smartphone {...p} />,
  Leaf: (p: LucideProps) => <Leaf {...p} />,
  BarChart3: (p: LucideProps) => <BarChart3 {...p} />,
  ShoppingBag: (p: LucideProps) => <ShoppingBag {...p} />,
  Users: (p: LucideProps) => <Users {...p} />,
  Trophy: (p: LucideProps) => <Trophy {...p} />,
  Settings: (p: LucideProps) => <Settings {...p} />,
  Building2: (p: LucideProps) => <Building2 {...p} />,
  BookOpen: (p: LucideProps) => <BookOpen {...p} />,
  CreditCard: (p: LucideProps) => <CreditCard {...p} />,
  Film: (p: LucideProps) => <Film {...p} />,
  Brain: (p: LucideProps) => <Brain {...p} />,
  Activity: (p: LucideProps) => <Activity {...p} />,
  Calculator: (p: LucideProps) => <Calculator {...p} />,
  Wallet: (p: LucideProps) => <Wallet {...p} />,
  Gem: (p: LucideProps) => <Gem {...p} />,
  ShieldCheck: (p: LucideProps) => <ShieldCheck {...p} />,
  Fingerprint: (p: LucideProps) => <Fingerprint {...p} />,
  Tv: (p: LucideProps) => <Tv {...p} />,
  MessageCircle: (p: LucideProps) => <MessageCircle {...p} />,
};

/**
 * DashboardShell
 * Main dashboard container with sidebar navigation.
 * Navigation items are filtered by account_type + role via navigation-config.ts.
 */
/**
 * Rutas de dashboard que exigen suscripción activa (espejo de
 * `requiresSubscription`/`requiredModule: 'carbon_esg'` en
 * src/lib/navigation-config.ts). [prefijo, labelKey para ModulePaywall].
 * Las páginas hijas quedan cubiertas por prefijo de segmento.
 */
const GATED_ROUTE_PREFIXES: ReadonlyArray<readonly [string, string]> = [
  ['/dashboard/carbon', 'navigation.carbon'],
  ['/dashboard/esg', 'navigation.esg'],
  ['/dashboard/esg-certificates', 'dashboard.esgCertificates'],
  ['/dashboard/marketplace', 'navigation.marketplace'],
  ['/dashboard/wallet', 'navigation.wallet'],
  ['/dashboard/nft', 'navigation.nft'],
  ['/dashboard/zkp', 'navigation.zkp'],
  ['/dashboard/identity', 'navigation.identity'],
];

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();

  const t = (key: string) => {
    const map: Record<string, string> = {
      'header.account': 'Cuenta',
      'header.signOut': 'Cerrar sesión',
      'header.notifications': 'Notificaciones',
      'navigation.menu': 'Menú',
      'navigation.dashboard': 'Dashboard',
      'dashboard.devices': 'Dispositivos',
      'navigation.carbon': 'Carbono',
      'dashboard.videoStudio': 'Video Studio',
      'navigation.marketplace': 'Marketplace',
      'dashboard.children': 'Dispositivos conectados',
      'dashboard.challenges': 'Desafíos',
      'dashboard.community': 'Comunidad',
      'dashboard.employees': 'Empleados',
      'dashboard.departments': 'Departamentos',
      'dashboard.students': 'Estudiantes',
      'dashboard.classrooms': 'Aulas',
      'dashboard.institutions': 'Instituciones',
      'dashboard.professionals': 'Profesionales',
      'navigation.billing': 'Suscripción',
      'header.settings': 'Configuración',
      'navigation.esg': 'Panel ESG',
      'navigation.predictions': 'Predicciones',
      'navigation.valuation': 'Valuación',
      'navigation.monitoring': 'Monitoreo',
      'navigation.wallet': 'Wallet',
      'navigation.nft': 'NFT',
      'navigation.zkp': 'ZKP',
      'navigation.identity': 'Identidad digital',
      'navigation.tvFleet': 'TV Fleet',
      'dashboard.esgCertificates': 'Certificados ESG',
    };
    return map[key] ?? key;
  };

  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Cierra el menú de usuario con click afuera o Escape
  useEffect(() => {
    if (!isUserMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsUserMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isUserMenuOpen]);

  // ── Subscription state ──────────────────────────────────────────────────
  const { subscription, isLoading: subLoading } = useSubscription();
  const hasSubscription = subscription.hasActiveSubscription;

  // ── Route-level paywall ─────────────────────────────────────────────────
  // El nav oculta items sin suscripción/módulo, pero la URL directa los
  // abría igual (fuga de revenue). Este mapa cierra ese bypass para todas
  // las rutas `requiresSubscription`/`carbon_esg` de navigation-config.
  // Match por segmento: '/dashboard/esg' NO captura '/dashboard/esg-certificates'.
  const gatedLabelKey = GATED_ROUTE_PREFIXES.find(
    ([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )?.[1];
  const showRoutePaywall = Boolean(gatedLabelKey) && !subLoading && !hasSubscription;

  // ── Account type & role — derived from Supabase Auth user_metadata ──────
  // Source: user.user_metadata.account_type / user.user_metadata.role
  // Set at sign-up or updated via updateProfile().
  // TODO(@byebu/platform) 2026-11-30: migrar a tabla `accounts` (account_type, role)
  //   una vez que exista la migración — leer desde /api/accounts/me en lugar de user_metadata.
  //   Acción: crear migración + endpoint GET /api/v1/accounts/me, actualizar DashboardShell.
  const VALID_ROLES: Role[] = [
    'owner',
    'admin',
    'manager',
    'parent',
    'teacher',
    'staff',
    'employee',
    'professional',
  ];

  // Tipo de cuenta canónico: user_metadata.user_type (fallback account_type).
  const resolvedAccountType = resolveAccountType(user?.user_metadata);
  const rawRole = user?.user_metadata?.role as string | undefined;

  const accountType: AccountType = resolvedAccountType ?? 'family'; // default: family dashboard

  // Default least-privilege: sin rol en metadata NO se asume owner.
  // family → 'parent' (head of household), orgs → 'employee' (genérico).
  const role: Role =
    rawRole && VALID_ROLES.includes(rawRole as Role)
      ? (rawRole as Role)
      : accountType === 'family'
        ? 'parent'
        : 'employee';

  // ── Módulos comerciales contratados (ver src/lib/modules.ts) ────────────
  const modules = resolveModules({
    hasActiveSubscription: hasSubscription,
    isInternalAdmin: isInternalAdminRole(user),
  });

  const navItems = getNavigationItems(accountType, role, hasSubscription, modules);

  // ── Sign-out handler ────────────────────────────────────────────────────
  const handleSignOut = async () => {
    setIsUserMenuOpen(false);
    await signOut();
    router.push('/auth?mode=login');
  };

  // ── User display name ───────────────────────────────────────────────────
  const displayEmail = user?.email
    ? user.email.length > 20
      ? `${user.email.slice(0, 20)}…`
      : user.email
    : t('header.account');

  const activeVertical = resolveVerticalFromPath(pathname);

  // Legal gate (docs/LEGAL_GATE.md): el segmento del dashboard determina si
  // la vertical está `pending` de evaluación regulatoria → banner de acceso
  // anticipado. resolveVerticalFromPath colapsa aliases (esg-certificates→esg),
  // así que usamos el segmento crudo del path.
  const dashSegment = pathname?.startsWith('/dashboard/')
    ? (pathname.split('/').filter(Boolean)[1] ?? null)
    : null;

  return (
    <div
      data-vertical={activeVertical}
      className="min-h-screen bg-[var(--bb-bg-canvas,#090D16)]"
      style={{
        // Imagen de fondo sutil: overlay oscuro ~92% sobre quantum-hand-atom
        backgroundImage:
          "linear-gradient(rgba(9,13,22,0.92), rgba(9,13,22,0.96)), url('/images/brand/quantum-hand-atom.jpg')",
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }}
    >
      {/* ── Top Navigation Bar ──────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 w-full border-b border-[var(--bb-border-subtle,#1F2937)] bg-[var(--bb-bg-surface,#111827)]/95 backdrop-blur supports-[backdrop-filter]:bg-[var(--bb-bg-surface,#111827)]/80">
        <div aria-hidden="true" className="chronos-dashboard-accent-bar w-full" />
        <div className="container flex h-14 items-center">
          {/* Logo */}
          <Link href="/dashboard" className="mr-6 flex items-center space-x-2">
            <Image
              src="/images/brand/byebut-sovereign-icon.jpg"
              alt="ByeBut Logo"
              width={32}
              height={32}
              className="rounded-lg"
              priority
            />
            <span className="font-bold text-xl text-white">ByeBut</span>
          </Link>

          {/* Account switcher */}
          <div className="flex-1 flex items-center space-x-4">
            <OrgSelector />
            <div className="relative" ref={userMenuRef}>
              <button
                className="flex items-center space-x-2 rounded-md border border-[var(--bb-border-subtle,#1F2937)] bg-[var(--bb-bg-surface,#111827)] px-3 py-1.5 text-sm text-slate-300 transition-colors duration-[180ms] hover:border-[var(--bb-border-active,rgba(5,150,105,0.45))] hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669]/60 motion-reduce:transition-none"
                type="button"
                aria-haspopup="true"
                aria-expanded={isUserMenuOpen}
                onClick={() => setIsUserMenuOpen((prev) => !prev)}
              >
                <User className="h-4 w-4 shrink-0" />
                <span className="max-w-[160px] truncate">{displayEmail}</span>
              </button>

              {isUserMenuOpen && (
                <div className="absolute left-0 top-full mt-1 z-50 min-w-[180px] origin-top-left animate-scaleIn motion-reduce:animate-none rounded-md border border-[var(--bb-border-subtle,#1F2937)] bg-[var(--bb-bg-surface,#111827)] shadow-md py-1">
                  <div className="px-3 py-2 text-xs text-slate-400 border-b border-[var(--bb-border-subtle,#1F2937)] truncate">
                    {user?.email ?? '—'}
                  </div>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 px-3 py-2 text-sm text-slate-300 hover:bg-white/[0.05] hover:text-white text-left"
                    onClick={handleSignOut}
                  >
                    <LogOut className="h-4 w-4" />
                    {t('header.signOut')}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right actions */}
          <div className="flex items-center space-x-3">
            <ChronosCommandTrigger />
            {/* Mobile menu toggle */}
            <button
              className="md:hidden rounded-md p-2 hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
              title={t('navigation.menu')}
              type="button"
              aria-label={t('navigation.menu')}
              aria-expanded={isMobileOpen}
              aria-controls="mobile-sidebar"
              onClick={() => setIsMobileOpen((prev) => !prev)}
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* ── Mobile Sidebar Overlay ──────────────────────────────────────── */}
      {isMobileOpen && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-40 animate-fadeIn bg-background/80 backdrop-blur-sm md:hidden"
            aria-hidden="true"
            onClick={() => setIsMobileOpen(false)}
          />

          {/* Slide-in panel */}
          <div
            id="mobile-sidebar"
            role="dialog"
            aria-modal="true"
            aria-label={t('navigation.dashboard')}
            className="fixed inset-y-0 left-0 z-50 w-64 animate-fadeInLeft motion-reduce:animate-none border-r border-[var(--bb-border-subtle,#1F2937)] bg-[var(--bb-bg-surface,#111827)] shadow-xl flex flex-col md:hidden [animation-duration:360ms]"
          >
            <div className="flex items-center justify-between px-4 h-14 border-b border-[var(--bb-border-subtle,#1F2937)] shrink-0">
              <span className="font-bold text-xl text-white">ByeBut</span>
              <button
                type="button"
                className="rounded-md p-2 text-slate-400 hover:bg-white/[0.05] hover:text-white"
                aria-label="Cerrar menú"
                onClick={() => setIsMobileOpen(false)}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav
              className="flex flex-col space-y-1 p-4 overflow-y-auto"
              aria-label={t('navigation.dashboard')}
            >
              {navItems.map((item) => {
                const Icon = ICON_MAP[item.icon];
                return (
                  <NavItem
                    key={item.href}
                    href={item.href}
                    icon={<Icon className="h-5 w-5" />}
                    isActive={pathname === item.href}
                    onClick={() => setIsMobileOpen(false)}
                  >
                    {t(item.label as Parameters<typeof t>[0])}
                  </NavItem>
                );
              })}
            </nav>
          </div>
        </>
      )}

      {/* ── Main Layout ─────────────────────────────────────────────────── */}
      <div className="container flex-1 items-start md:grid md:grid-cols-[220px_minmax(0,1fr)] md:gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-10">
        {/* Desktop Sidebar */}
        <aside className="fixed top-14 z-30 hidden h-[calc(100vh-3.5rem)] w-full shrink-0 md:sticky md:block border-r border-[var(--bb-border-subtle,#1F2937)] bg-[var(--bb-bg-surface,#111827)]/80">
          <nav className="flex flex-col space-y-1 p-4" aria-label={t('navigation.dashboard')}>
            {navItems.map((item) => {
              const Icon = ICON_MAP[item.icon];
              return (
                <NavItem
                  key={item.href}
                  href={item.href}
                  icon={<Icon className="h-5 w-5" />}
                  isActive={pathname === item.href}
                >
                  {t(item.label as Parameters<typeof t>[0])}
                </NavItem>
              );
            })}
          </nav>
        </aside>

        {/* Page content */}
        <main className="flex w-full flex-col overflow-hidden py-6">
          {/* Trial / soft-paywall banner — solo clientes, no renderiza nada
              para admins, pagos activos ni cuentas free sin trial. */}
          <TrialBanner />

          {/* Breadcrumb */}
          <Breadcrumb pathname={pathname} />

          {/* Legal gate: aviso de acceso anticipado en verticales pending */}
          <VerticalLegalNotice vertical={dashSegment} />

          {/* Route paywall: rutas gated por suscripción muestran
              ModulePaywall en vez del contenido. Mientras resuelve la
              suscripción se muestra loader (evita flash de contenido pago).
              key={pathname}: la entrada animada (dashboardPageIn) se
              re-dispara en cada navegación entre verticales. */}
          <div key={pathname} className="animate-dashboardPageIn motion-reduce:animate-none">
            {gatedLabelKey && subLoading ? (
              <div className="min-h-[40vh] flex items-center justify-center text-slate-400 text-sm">
                Cargando…
              </div>
            ) : showRoutePaywall && gatedLabelKey ? (
              <ModulePaywall moduleName={t(gatedLabelKey)} />
            ) : (
              children
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

// ── NavItem ────────────────────────────────────────────────────────────────

function NavItem({
  href,
  icon,
  children,
  isActive,
  onClick,
}: {
  href: string;
  icon: ReactNode;
  children: ReactNode;
  isActive?: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={isActive ? 'page' : undefined}
      className={[
        'group relative flex items-center space-x-3 rounded-md px-3 py-2 text-sm transition-colors duration-[180ms] motion-reduce:transition-none',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669]/60',
        isActive
          ? 'bg-white/[0.08] text-white font-semibold'
          : 'font-medium text-slate-300 hover:bg-white/[0.05] hover:text-white',
      ].join(' ')}
    >
      {/* Indicador activo: barra emerald a la izquierda (GPU-only, opacity/transform) */}
      <span
        aria-hidden="true"
        className={[
          'absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-[var(--chronos-accent,#059669)] shadow-[0_0_10px_rgba(var(--chronos-accent-rgb),0.8)] transition-all duration-[180ms] motion-reduce:transition-none',
          isActive ? 'opacity-100 scale-y-100' : 'opacity-0 scale-y-50',
        ].join(' ')}
      />
      <span
        className={[
          'transition-transform duration-[180ms] motion-reduce:transition-none',
          isActive
            ? 'text-[var(--chronos-accent,#0d9488)] scale-105'
            : 'text-slate-400 group-hover:text-slate-200 group-hover:scale-105',
        ].join(' ')}
      >
        {icon}
      </span>
      <span>{children}</span>
    </Link>
  );
}

// ── Breadcrumb ─────────────────────────────────────────────────────────────

/**
 * Derives breadcrumb segments from the current pathname.
 *
 * /dashboard/family/children → Home > Dashboard > Family > Children
 *
 * Ancestors are clickable Links; the last segment is plain text.
 */
function Breadcrumb({ pathname }: { pathname: string }) {
  // Filter out empty strings produced by leading/trailing slashes
  const segments = pathname.split('/').filter(Boolean);

  if (segments.length === 0) return null;

  // Etiquetas en español para segmentos conocidos del path
  const SEGMENT_LABELS: Record<string, string> = {
    dashboard: 'Panel',
    devices: 'Dispositivos',
    carbon: 'Carbono',
    marketplace: 'Marketplace',
    esg: 'ESG',
    'esg-certificates': 'Certificados ESG',
    nft: 'NFT',
    wallet: 'Wallet',
    zkp: 'ZKP',
    identity: 'Identidad digital',
    predictions: 'Predicciones',
    valuation: 'Valuación',
    monitoring: 'Monitoreo',
    billing: 'Suscripción',
    kyc: 'KYC',
    marketing: 'Marketing',
    referrals: 'Referidos',
    api: 'API',
    system: 'Sistema',
    settings: 'Configuración',
    family: 'Familia',
    children: 'Dispositivos conectados',
    challenges: 'Desafíos',
    community: 'Comunidad',
    enterprise: 'Empresa',
    employees: 'Empleados',
    departments: 'Departamentos',
    school: 'Escuela',
    students: 'Estudiantes',
    classrooms: 'Aulas',
    government: 'Gobierno',
    healthcare: 'Salud',
    professionals: 'Profesionales',
    'video-studio': 'Video Studio',
    'org-admin': 'Organización',
    consumer: 'Consumidor',
    validation: 'Validación',
    ide: 'IDE',
  };

  // Build cumulative href for each segment
  const crumbs = segments.map((segment, index) => ({
    label:
      SEGMENT_LABELS[segment] ??
      segment
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' '),
    href: '/' + segments.slice(0, index + 1).join('/'),
    isLast: index === segments.length - 1,
  }));

  return (
    <nav aria-label="breadcrumb" className="mb-4 flex items-center gap-1 text-sm text-slate-400">
      <Link href="/" className="hover:text-slate-200 transition-colors">
        Inicio
      </Link>

      {crumbs.map((crumb) => (
        <span key={crumb.href} className="flex items-center gap-1">
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden="true" />
          {crumb.isLast ? (
            <span aria-current="page" className="text-slate-200">
              {crumb.label}
            </span>
          ) : (
            <Link href={crumb.href} className="hover:text-slate-200 transition-colors">
              {crumb.label}
            </Link>
          )}
        </span>
      ))}
    </nav>
  );
}
