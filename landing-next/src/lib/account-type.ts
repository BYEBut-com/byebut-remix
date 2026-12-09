/**
 * Resolución canónica del tipo de cuenta del usuario.
 *
 * Campo canónico: `user_metadata.user_type` (lo escribe el registro en
 * /api/auth/register y supabase.auth.signUp). `user_metadata.account_type`
 * quedó como alias legacy — algunos lectores viejos lo consultaban pero
 * nunca se escribía, así que todos caían al default 'family'.
 *
 * `account_type` también existe como columna de la tabla `dashboard_accounts`
 * (cuentas secundarias dentro del dashboard) — NO confundir: esta función
 * solo resuelve el tipo del USUARIO desde user_metadata.
 */

export type AccountType = 'family' | 'enterprise' | 'school' | 'government' | 'healthcare';

export const VALID_ACCOUNT_TYPES: readonly AccountType[] = [
  'family',
  'enterprise',
  'school',
  'government',
  'healthcare',
] as const;

/**
 * Devuelve el AccountType del usuario o undefined si no es un tipo válido.
 * Prioridad: user_type (canónico) → account_type (alias legacy).
 */
export function resolveAccountType(
  metadata: Record<string, unknown> | null | undefined
): AccountType | undefined {
  if (!metadata) return undefined;
  const candidates = [metadata.user_type, metadata.account_type];
  for (const c of candidates) {
    if (typeof c === 'string' && (VALID_ACCOUNT_TYPES as readonly string[]).includes(c)) {
      return c as AccountType;
    }
  }
  return undefined;
}

/** Ruta del sub-dashboard propio de cada tipo de cuenta. */
export const ACCOUNT_TYPE_HOME: Record<AccountType, string> = {
  family: '/dashboard/family',
  enterprise: '/dashboard/enterprise',
  school: '/dashboard/school',
  government: '/dashboard/government',
  healthcare: '/dashboard/healthcare',
};

/**
 * Segmento de URL → tipo de cuenta requerido.
 * Solo cubre los 5 verticales canónicos; el resto de /dashboard/*
 * (billing, wallet, productos) son rutas compartidas y no se gatean acá.
 */
export const VERTICAL_ROUTE_TYPES: Record<string, AccountType> = {
  family: 'family',
  enterprise: 'enterprise',
  school: 'school',
  government: 'government',
  healthcare: 'healthcare',
};
