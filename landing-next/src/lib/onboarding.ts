'use client';

import { authenticatedFetch } from '@/lib/api';

/**
 * Marca el onboarding del usuario como completado en Supabase
 * (user_metadata.onboarding_completed vía PUT /api/v1/user/profile).
 * El dashboard layout usa ese flag para decidir si redirige al wizard.
 */
export async function markOnboardingCompleted(onboardingData?: unknown): Promise<boolean> {
  try {
    const res = await authenticatedFetch('/api/v1/user/profile', {
      method: 'PUT',
      body: JSON.stringify({
        onboarding_completed: true,
        // Las respuestas del wizard se persisten en user_metadata para no
        // perderlas (personalización, prefill, analytics).
        ...(onboardingData !== undefined && { onboarding_data: onboardingData }),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
