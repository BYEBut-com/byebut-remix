import { supabaseAdmin } from './supabaseClient.js';

const REQUIRED_REMOTE_STORAGE_CONSENTS = [
  'privacy_policy',
  'terms_of_service',
  'parental_consent',
  'data_sharing',
] as const;

export async function hasRemoteStorageConsent(userId: string): Promise<boolean> {
  for (const consentType of REQUIRED_REMOTE_STORAGE_CONSENTS) {
    const { data, error } = await supabaseAdmin
      .from('user_consents')
      .select('consent_type')
      .eq('user_id', userId)
      .eq('consent_type', consentType)
      .eq('is_active', true)
      .maybeSingle();

    if (error || !data) return false;
  }

  return true;
}
