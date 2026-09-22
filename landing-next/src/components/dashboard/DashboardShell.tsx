'use client';

import { type ReactNode, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Smartphone,
  Leaf,
  ShoppingBag,
  Users,
  Trophy,
  Settings,
  Building2,
  BookOpen,
  Menu,
  Bell,
  User,
  X,
  ChevronRight,
  LogOut,
  CreditCard,
  Activity,
  Shield,
  LineChart,
  BarChart3,
  Database,
  Server,
  Lock,
  AlertTriangle,
  CheckCircle,
  Heart,
  type LucideProps,
} from 'lucide-react';
import {
  getNavigationItems,
  type AccountType,
  type NavIconName,
  type Role,
} from '@/lib/navigation-config';
import { useAuth } from '@/contexts/AuthContext';

// Map icon name strings → Lucide components (avoids JSX in the config file)
const ICON_MAP: Record<NavIconName, (props: LucideProps) => React.JSX.Element> = {
  LayoutDashboard: (p: LucideProps) => <LayoutDashboard {...p} />,
  Smartphone: (p: LucideProps) => <Smartphone {...p} />,
  Leaf: (p: LucideProps) => <Leaf {...p} />,
  ShoppingBag: (p: LucideProps) => <ShoppingBag {...p} />,
  Users: (p: LucideProps) => <Users {...p} />,
  Trophy: (p: LucideProps) => <Trophy {...p} />,
  Settings: (p: LucideProps) => <Settings {...p} />,
  Building2: (p: LucideProps) => <Building2 {...p} />,
  BookOpen: (p: LucideProps) => <BookOpen {...p} />,
  CreditCard: (p: LucideProps) => <CreditCard {...p} />,
  Activity: (p: LucideProps) => <Activity {...p} />,
  Shield: (p: LucideProps) => <Shield {...p} />,
  LineChart: (p: LucideProps) => <LineChart {...p} />,
  BarChart3: (p: LucideProps) => <BarChart3 {...p} />,
  Database: (p: LucideProps) => <Database {...p} />,
  Server: (p: LucideProps) => <Server {...p} />,
  Lock: (p: LucideProps) => <Lock {...p} />,
  AlertTriangle: (p: LucideProps) => <AlertTriangle {...p} />,
  CheckCircle: (p: LucideProps) => <CheckCircle {...p} />,
  Heart: (p: LucideProps) => <Heart {...p} />,
};

/**
 * DashboardShell
 * Main dashboard container with sidebar navigation.
 * Navigation items are filtered by account_type + role via navigation-config.ts.
 */
export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();

  const t = (key: string) => {
    const map: Record<string, string> = {
      'header.account': 'Account',
      'header.signOut': 'Sign Out',
      'header.notifications': 'Notifications',
      'navigation.menu': 'Menu',
      'navigation.dashboard': 'Dashboard',
      'dashboard.devices': 'Devices',
      'navigation.carbon': 'Carbon',
      'navigation.marketplace': 'Marketplace',
      'dashboard.children': 'Children',
      'dashboard.challenges': 'Challenges',
      'dashboard.employees': 'Employees',
      'dashboard.departments': 'Departments',
      'dashboard.students': 'Students',
      'dashboard.classrooms': 'Classrooms',
      'dashboard.institutions': 'Institutions',
      'navigation.billing': 'Suscripción',
      'header.settings': 'Settings',
    };
    return map[key] ?? key;
  };

  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  // TODO: replace with real values from account context once accounts table is wired
  const accountType: AccountType = 'family';
  const role: Role = 'parent';

  const navItems = getNavigationItems(accountType, role);

  // ── Sign-out handler ────────────────────────────────────────────────────
  const handleSignOut = async () => {
    setIsUserMenuOpen(false);
    await signOut();
    router.push('/login');
  };

  // ── User display name ───────────────────────────────────────────────────
  const displayEmail = user?.email
    ? user.email.length > 20
      ? `${user.email.slice(0, 20)}…`
      : user.email
    : t('header.account');

  return (
    <div className="min-h-screen bg-background">
      {/* ── Top Navigation Bar ──────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container flex h-16 items-center">
          {/* Logo */}
          <Link href="/dashboard" className="mr-6 flex items-center space-x-2">
            <span className="font-bold text-xl">ByeBut</span>
          </Link>

          {/* Account switcher */}
          <div className="flex-1 flex items-center space-x-4">
            <div className="relative">
              <button
                className="flex items-center space-x-2 rounded-md border px-3 py-2 text-sm hover:bg-accent"
                type="button"
                aria-haspopup="true"
                aria-expanded={isUserMenuOpen}
                onClick={() => setIsUserMenuOpen((prev) => !prev)}
              >
                <User className="h-4 w-4 shrink-0" />
                <span className="max-w-[160px] truncate">{displayEmail}</span>
              </button>

              {isUserMenuOpen && (
                <div className="absolute left-0 top-full mt-1 z-50 min-w-[180px] rounded-md border bg-background shadow-md py-1">
                  <div className="px-3 py-2 text-xs text-muted-foreground border-b truncate">
                    {user?.email ?? '—'}
                  </div>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-accent text-left"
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
          <div className="flex items-center space-x-4">
            <button
              className="relative rounded-md p-2 hover:bg-accent"
              title={t('header.notifications')}
              type="button"
              aria-label={t('header.notifications')}
            >
              <Bell className="h-5 w-5" />
              <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
            </button>

            {/* Mobile menu toggle */}
            <button
              className="md:hidden rounded-md p-2 hover:bg-accent"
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
            className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm md:hidden"
            aria-hidden="true"
            onClick={() => setIsMobileOpen(false)}
          />

          {/* Slide-in panel */}
          <div
            id="mobile-sidebar"
            role="dialog"
            aria-modal="true"
            aria-label={t('navigation.dashboard')}
            className="fixed inset-y-0 left-0 z-50 w-64 bg-background border-r shadow-xl flex flex-col md:hidden"
          >
            <div className="flex items-center justify-between px-4 h-16 border-b shrink-0">
              <span className="font-bold text-xl">ByeBut</span>
              <button
                type="button"
                className="rounded-md p-2 hover:bg-accent"
                aria-label="Close menu"
                onClick={() => setIsMobileOpen(false)}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex flex-col space-y-1 p-4 overflow-y-auto" aria-label={t('navigation.dashboard')}>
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
        <aside className="fixed top-16 z-30 hidden h-[calc(100vh-4rem)] w-full shrink-0 md:sticky md:block border-r">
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
          {/* Breadcrumb */}
          <Breadcrumb pathname={pathname} />

          {children}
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
        'flex items-center space-x-3 rounded-md px-3 py-2 text-sm transition-colors',
        isActive
          ? 'bg-accent text-accent-foreground font-semibold'
          : 'font-medium hover:bg-accent hover:text-accent-foreground',
      ].join(' ')}
    >
      {icon}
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

  // Build cumulative href for each segment
  const crumbs = segments.map((segment, index) => ({
    label: segment.charAt(0).toUpperCase() + segment.slice(1),
    href: '/' + segments.slice(0, index + 1).join('/'),
    isLast: index === segments.length - 1,
  }));

  return (
    <nav
      aria-label="breadcrumb"
      className="mb-4 flex items-center gap-1 text-sm text-muted-foreground"
    >
      <Link href="/" className="hover:text-foreground transition-colors">
        Home
      </Link>

      {crumbs.map((crumb) => (
        <span key={crumb.href} className="flex items-center gap-1">
          <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {crumb.isLast ? (
            <span aria-current="page" className="text-foreground">
              {crumb.label}
            </span>
          ) : (
            <Link href={crumb.href} className="hover:text-foreground transition-colors">
              {crumb.label}
            </Link>
          )}
        </span>
      ))}
    </nav>
  );
}
