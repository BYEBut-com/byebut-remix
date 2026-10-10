/**
 * Navigation Configuration
 * Defines navigation items by account type with role-based permissions.
 *
 * Icons are stored as string identifiers to avoid JSX in plain .ts files.
 * The rendering component (DashboardShell) maps icon names to Lucide components.
 */

export type AccountType = 'family' | 'enterprise' | 'school' | 'government';
export type Role = 'owner' | 'admin' | 'manager' | 'parent' | 'teacher' | 'staff' | 'employee';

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
  | 'Dices';

export interface NavItem {
  href: string;
  label: string;
  icon: NavIconName;
  accountTypes: AccountType[];
  roles?: Role[];
  requiresSubscription?: boolean;
}

// All navigation items across account types, de-duplicated by href.
// NOTE: /generator and /dashboard/my-apps removed - now only accessible via /ide (admin only)
export const NAV_ITEMS: NavItem[] = [
  // ── Shared across all account types ──────────────────────────────────────
  {
    href: '/dashboard',
    label: 'navigation.dashboard',
    icon: 'LayoutDashboard',
    accountTypes: ['family', 'enterprise', 'school', 'government'],
    roles: ['owner', 'admin', 'parent', 'manager', 'teacher', 'staff', 'employee'],
  },
  {
    href: '/dashboard/devices',
    label: 'dashboard.devices',
    icon: 'Smartphone',
    accountTypes: ['family', 'enterprise', 'school', 'government'],
    roles: ['owner', 'admin', 'parent', 'manager', 'teacher', 'staff', 'employee'],
  },
  {
    href: '/dashboard/carbon',
    label: 'navigation.carbon',
    icon: 'Leaf',
    accountTypes: ['family', 'enterprise', 'school', 'government'],
    roles: ['owner', 'admin', 'parent', 'manager', 'teacher', 'staff', 'employee'],
  },
  {
    href: '/dashboard/esg',
    label: 'navigation.esg',
    icon: 'BarChart3',
    accountTypes: ['family', 'enterprise', 'school', 'government'],
    roles: ['owner', 'admin', 'parent', 'manager', 'teacher', 'staff', 'employee'],
  },
  {
    href: '/dashboard/casino',
    label: 'dashboard.casino',
    icon: 'Dices',
    accountTypes: ['family', 'enterprise', 'school', 'government'],
    roles: ['owner', 'admin', 'parent', 'manager', 'teacher', 'staff', 'employee'],
  },
  {
    href: '/dashboard/video-studio',
    label: 'dashboard.videoStudio',
    icon: 'Film',
    accountTypes: ['family', 'enterprise', 'school', 'government'],
    roles: ['owner', 'admin', 'parent', 'manager', 'teacher', 'staff', 'employee'],
  },
  {
    href: '/dashboard/marketplace',
    label: 'navigation.marketplace',
    icon: 'ShoppingBag',
    accountTypes: ['family', 'enterprise', 'school', 'government'],
    roles: ['owner', 'admin', 'parent', 'manager', 'teacher', 'staff', 'employee'],
    requiresSubscription: true,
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

  // ── Government only ───────────────────────────────────────────────────────
  {
    href: '/dashboard/government/institutions',
    label: 'dashboard.institutions',
    icon: 'Building2',
    accountTypes: ['government'],
    roles: ['owner', 'admin', 'manager'],
  },

  // ── Settings (admin/owner on all types) ───────────────────────────────────
  {
    href: '/dashboard/billing',
    label: 'navigation.billing',
    icon: 'CreditCard',
    accountTypes: ['family', 'enterprise', 'school', 'government'],
    roles: ['owner', 'admin', 'parent', 'manager', 'teacher'],
  },
  {
    href: '/dashboard/settings',
    label: 'header.settings',
    icon: 'Settings',
    accountTypes: ['family', 'enterprise', 'school', 'government'],
    roles: ['owner', 'admin', 'manager'],
  },
];

/**
 * Return navigation items visible to a given account type + role combination.
 */
export function getNavigationItems(accountType: AccountType, role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => {
    if (!item.accountTypes.includes(accountType)) return false;
    if (item.roles && item.roles.length > 0) {
      return item.roles.includes(role);
    }
    return true;
  });
}
