export interface UserRoutingMetadata {
  user_type?: string | null;
  account_type?: string | null;
  vertical?: string | null;
  onboarding_completed?: boolean | null;
  needs_onboarding?: boolean | null;
}

const ONBOARDING_VERTICALS = new Set([
  'enterprise',
  'school',
  'government',
  'healthcare',
  'retail',
  'office',
  'eco-timing',
  'family',
]);

const VERTICAL_DASHBOARD_MAP: Record<string, string> = {
  family: '/dashboard/family',
  school: '/dashboard/school',
  enterprise: '/dashboard/enterprise',
  healthcare: '/dashboard/healthcare',
  government: '/dashboard/government',
  retail: '/dashboard/retail',
  office: '/dashboard/office',
  'eco-timing': '/dashboard/eco-timing',
  casino: '/dashboard/eco-timing',
  agro: '/dashboard/agro',
  fintech: '/dashboard/fintech',
  legal: '/dashboard/legal',
  energy: '/dashboard/energy',
  logistics: '/dashboard/logistics',
  manufacturing: '/dashboard/manufacturing',
  'real-estate': '/dashboard/real-estate',
  api: '/dashboard/api',
  esg: '/dashboard/esg',
  'esg-certificates': '/dashboard/esg-certificates',
  'video-studio': '/admin/internal/video-studio',
};

/**
 * Resuelve la ruta de destino post-login/registro según la vertical del usuario
 * y si ya completó su onboarding.
 */
export function resolveUserDestination(meta?: UserRoutingMetadata | null): string {
  if (!meta) return '/dashboard';

  const rawType = (meta.vertical || meta.user_type || meta.account_type || '')
    .toString()
    .trim()
    .toLowerCase();

  if (!rawType) return '/dashboard';

  const normalized = rawType === 'casino' ? 'eco-timing' : rawType;
  const needsOnboarding = meta.onboarding_completed === false || meta.needs_onboarding === true;

  if (needsOnboarding && ONBOARDING_VERTICALS.has(normalized)) {
    return `/onboarding/${normalized}`;
  }

  return VERTICAL_DASHBOARD_MAP[normalized] ?? '/dashboard';
}
