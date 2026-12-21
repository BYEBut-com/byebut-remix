/**
 * Navigation Configuration
 * Defines navigation items by account type with role-based permissions.
 *
 * Icons are stored as string identifiers to avoid JSX in plain .ts files.
 * The rendering component (DashboardShell) maps icon names to Lucide components.
 */

import type { ModuleId } from './modules';
import type { AccountType } from './account-type';

export type { AccountType } from './account-type';
export type Role =
  'owner' | 'admin' | 'manager' | 'parent' | 'teacher' | 'staff' | 'employee' | 'professional';

export type NavIconName =
  | 'LayoutDashboard'
  | 'Smartphone'
  | 'Leaf'
  | 'BarChart3'
  | 'ShoppingBag'
  | 'Users'
  | 'Trophy'
  | 'Settings'
  | 'Building2'
  | 'BookOpen'
  | 'CreditCard'
  | 'Film'
  | 'Brain'
  | 'Activity'
  | 'Calculator'
  | 'Wallet'
  | 'Gem'
  | 'ShieldCheck'
  | 'Fingerprint'
  | 'Tv'
  | 'MessageCircle';

export interface NavItem {
  href: string;
  label: string;
  icon: NavIconName;
  accountTypes: AccountType[];
  roles?: Role[];
  requiresSubscription?: boolean;
  /** Módulo comercial requerido (ver src/lib/modules.ts). Si está presente,
   *  el item solo se muestra cuando resolveModules() lo incluye. */
  requiredModule?: ModuleId;
}

// All navigation items across account types, de-duplicated by href.
// NOTE: /generator and /dashboard/my-apps removed - now only accessible via /ide (admin only)
export const NAV_ITEMS: NavItem[] = [
  // ── Shared across all account types ──────────────────────────────────────
  {
    href: '/dashboard',
    label: 'navigation.dashboard',
    icon: 'LayoutDashboard',
    accountTypes: ['family', 'enterprise', 'school', 'government', 'healthcare'],
    roles: ['owner', 'admin', 'parent', 'manager', 'teacher', 'staff', 'employee', 'professional'],
  },
  {
    href: '/dashboard/carbon',
    label: 'navigation.carbon',
    icon: 'Leaf',
    // Reporte de emisiones = vertical organizacional (no aplica a familia;
    // la familia tiene su propio widget de huella en /dashboard/family).
    accountTypes: ['enterprise', 'school', 'government', 'healthcare'],
    roles: ['owner', 'admin', 'parent', 'manager', 'teacher', 'staff', 'employee', 'professional'],
    requiredModule: 'carbon_esg',
  },
  {
    href: '/dashboard/esg',
    label: 'navigation.esg',
    icon: 'BarChart3',
    accountTypes: ['enterprise', 'school', 'government', 'healthcare'],
    roles: ['owner', 'admin', 'parent', 'manager', 'teacher', 'staff', 'employee', 'professional'],
    requiredModule: 'carbon_esg',
  },
  {
    href: '/admin/internal/video-studio',
    label: 'dashboard.videoStudio',
    icon: 'Film',
    accountTypes: ['family', 'enterprise', 'school', 'government', 'healthcare'],
    roles: ['owner', 'admin', 'parent', 'manager', 'teacher', 'staff', 'employee', 'professional'],
    requiredModule: 'video_studio',
  },
  {
    href: '/dashboard/marketplace',
    label: 'navigation.marketplace',
    icon: 'ShoppingBag',
    accountTypes: ['family', 'enterprise', 'school', 'government', 'healthcare'],
    roles: ['owner', 'admin', 'parent', 'manager', 'teacher', 'staff', 'employee', 'professional'],
    requiresSubscription: true,
  },
  {
    href: '/dashboard/wallet',
    label: 'navigation.wallet',
    icon: 'Wallet',
    accountTypes: ['family', 'enterprise', 'school', 'government', 'healthcare'],
    roles: ['owner', 'admin', 'parent', 'manager', 'teacher', 'staff', 'employee', 'professional'],
    // Add-on pago del ecosistema — visible solo con suscripción activa.
    // TODO(fase-3): mover a entitlement por producto cuando exista el catálogo.
    requiresSubscription: true,
  },
  {
    href: '/dashboard/nft',
    label: 'navigation.nft',
    icon: 'Gem',
    accountTypes: ['family', 'enterprise', 'school', 'government', 'healthcare'],
    roles: ['owner', 'admin', 'parent', 'manager', 'teacher', 'staff', 'employee', 'professional'],
    requiresSubscription: true,
  },
  {
    href: '/dashboard/zkp',
    label: 'navigation.zkp',
    icon: 'ShieldCheck',
    accountTypes: ['family', 'enterprise', 'school', 'government', 'healthcare'],
    roles: ['owner', 'admin', 'parent', 'manager', 'teacher', 'staff', 'employee', 'professional'],
    requiresSubscription: true,
  },
  {
    href: '/dashboard/identity',
    label: 'navigation.identity',
    icon: 'Fingerprint',
    accountTypes: ['family', 'enterprise', 'school', 'government', 'healthcare'],
    roles: ['owner', 'admin', 'parent', 'manager', 'teacher', 'staff', 'employee', 'professional'],
    requiresSubscription: true,
  },
  {
    href: '/dashboard/tv-fleet',
    label: 'navigation.tvFleet',
    icon: 'Tv',
    // Flotas de TV = vertical B2B (energía/ESG para empresas).
    accountTypes: ['enterprise'],
    roles: ['owner', 'admin', 'manager'],
  },

  // ── Family only ───────────────────────────────────────────────────────────
  {
    href: '/dashboard/family/children',
    label: 'dashboard.children',
    icon: 'Users',
    accountTypes: ['family'],
    roles: ['owner', 'admin', 'parent'],
  },
  {
    href: '/dashboard/family/challenges',
    label: 'dashboard.challenges',
    icon: 'Trophy',
    accountTypes: ['family'],
    roles: ['owner', 'admin', 'parent'],
  },
  {
    href: '/dashboard/family/community',
    label: 'dashboard.community',
    icon: 'MessageCircle',
    accountTypes: ['family'],
    roles: ['owner', 'admin', 'parent'],
  },

  // ── Enterprise only ───────────────────────────────────────────────────────
  {
    href: '/dashboard/enterprise/employees',
    label: 'dashboard.employees',
    icon: 'Users',
    accountTypes: ['enterprise'],
    roles: ['owner', 'admin', 'manager'],
  },
  {
    href: '/dashboard/enterprise/departments',
    label: 'dashboard.departments',
    icon: 'Building2',
    accountTypes: ['enterprise'],
    roles: ['owner', 'admin', 'manager'],
  },

  // ── School only ───────────────────────────────────────────────────────────
  {
    href: '/dashboard/school/students',
    label: 'dashboard.students',
    icon: 'Users',
    accountTypes: ['school'],
    roles: ['owner', 'admin', 'teacher', 'staff'],
  },
  {
    href: '/dashboard/school/classrooms',
    label: 'dashboard.classrooms',
    icon: 'BookOpen',
    accountTypes: ['school'],
    roles: ['owner', 'admin', 'teacher', 'staff'],
  },

  // ── Government: página única /dashboard/government (no hay sub-ruta
  //    /institutions — era un link muerto) ──────────────────────────────────

  // ── Healthcare only ─────────────────────────────────────────────────────
  {
    href: '/dashboard/healthcare/professionals',
    label: 'dashboard.professionals',
    icon: 'Users',
    accountTypes: ['healthcare'],
    roles: ['owner', 'admin', 'manager', 'professional'],
  },
  {
    href: '/dashboard/healthcare/departments',
    label: 'dashboard.departments',
    icon: 'Building2',
    accountTypes: ['healthcare'],
    roles: ['owner', 'admin', 'manager'],
  },

  // ── Settings (admin/owner on all types) ───────────────────────────────────
  {
    href: '/dashboard/billing',
    label: 'navigation.billing',
    icon: 'CreditCard',
    accountTypes: ['family', 'enterprise', 'school', 'government', 'healthcare'],
    roles: ['owner', 'admin', 'parent', 'manager', 'teacher', 'professional'],
  },
];

/**
 * Return navigation items visible to a given account type + role combination.
 *
 * @param accountType - The user's account type (family, enterprise, school, government)
 * @param role        - The user's role within their account
 * @param hasSubscription - Whether the user has an active paid subscription (default: false).
 *                         Items marked requiresSubscription: true are hidden when false.
 */
export function getNavigationItems(
  accountType: AccountType,
  role: Role,
  hasSubscription: boolean = false,
  modules: ReadonlySet<ModuleId> = new Set()
): NavItem[] {
  return NAV_ITEMS.filter((item) => {
    if (!item.accountTypes.includes(accountType)) return false;
    if (item.roles && item.roles.length > 0) {
      if (!item.roles.includes(role)) return false;
    }
    // Hide paid-tier features from users without an active subscription
    if (item.requiresSubscription && !hasSubscription) return false;
    // Hide module-gated features the account didn't purchase
    if (item.requiredModule && !modules.has(item.requiredModule)) return false;
    return true;
  });
}
