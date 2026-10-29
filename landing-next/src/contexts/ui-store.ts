/**
 * UI Store - Zustand
 *
 * Reemplaza AppUIContext con Zustand para mejor performance y simplicidad.
 * No requiere Provider wrapper - usar directamente en cualquier componente.
 *
 * Usage:
 * ```tsx
 * const { showAuthModal, openAuthModal, closeAuthModal } = useUIStore();
 * ```
 */

import { create } from 'zustand';
import type { AppSegmentType, OnboardingData, CorporateFormData, CustomChallenge } from '@/types';

interface UIState {
  // Auth Modal
  showAuthModal: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;

  // Install Wizard
  showInstallWizard: boolean;
  openInstallWizard: () => void;
  closeInstallWizard: () => void;

  // Onboarding
  showOnboarding: boolean;
  openOnboarding: () => void;
  closeOnboarding: () => void;

  showGuidedOnboarding: boolean;
  openGuidedOnboarding: () => void;
  closeGuidedOnboarding: () => void;

  // Form Data
  onboardingData: OnboardingData | null;
  setOnboardingData: (data: OnboardingData | null) => void;

  corporateFormData: CorporateFormData | null;
  setCorporateFormData: (data: CorporateFormData | null) => void;

  // User/Segment Type
  userType: 'family' | 'corporate' | null;
  setUserType: (type: 'family' | 'corporate' | null) => void;

  // Custom Challenge
  customChallenge: CustomChallenge | null;
  setCustomChallenge: (challenge: CustomChallenge | null) => void;

  // Bulk operations
  resetUIState: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  // Auth Modal
  showAuthModal: false,
  openAuthModal: () => set({ showAuthModal: true }),
  closeAuthModal: () => set({ showAuthModal: false }),

  // Install Wizard
  showInstallWizard: false,
  openInstallWizard: () => set({ showInstallWizard: true }),
  closeInstallWizard: () => set({ showInstallWizard: false }),

  // Onboarding
  showOnboarding: false,
  openOnboarding: () => set({ showOnboarding: true }),
  closeOnboarding: () => set({ showOnboarding: false }),

  showGuidedOnboarding: false,
  openGuidedOnboarding: () => set({ showGuidedOnboarding: true }),
  closeGuidedOnboarding: () => set({ showGuidedOnboarding: false }),

  // Form Data
  onboardingData: null,
  setOnboardingData: (data) => set({ onboardingData: data }),

  corporateFormData: null,
  setCorporateFormData: (data) => set({ corporateFormData: data }),

  // User Type & Challenge
  userType: null,
  setUserType: (type) => set({ userType: type }),

  customChallenge: null,
  setCustomChallenge: (challenge) => set({ customChallenge: challenge }),

  // Reset all UI state
  resetUIState: () =>
    set({
      showAuthModal: false,
      showInstallWizard: false,
      showOnboarding: false,
      showGuidedOnboarding: false,
      onboardingData: null,
      corporateFormData: null,
      userType: null,
      customChallenge: null,
    }),
}));
