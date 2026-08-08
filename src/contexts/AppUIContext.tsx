/**
 * AppUIContext - Application UI State Management
 * 
 * Manages modal states, wizard visibility, form data, and user type selection.
 * Centralizes all UI-related state to reduce props drilling.
 * 
 * Usage:
 * ```tsx
 * <AppUIProvider>
 *   <App />
 * </AppUIProvider>
 * 
 * // In component:
 * const { 
 *   showAuthModal, 
 *   openAuthModal, 
 *   closeAuthModal,
 *   onboardingData,
 *   setOnboardingData,
 *   // ... more state
 * } = useAppUI();
 * ```
 */

import { createContext, ReactNode, useState, useCallback } from 'react';
import { AppSegmentType, OnboardingData, CorporateFormData, CustomChallenge } from '../types';

export interface AppUIContextType {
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

export const AppUIContext = createContext<AppUIContextType | undefined>(undefined);

/**
 * AppUIProvider component
 * Manages all UI-related application state
 */
export function AppUIProvider({ children }: { children: ReactNode }) {
  // Modal & Wizard States
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showInstallWizard, setShowInstallWizard] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showGuidedOnboarding, setShowGuidedOnboarding] = useState(false);

  // Form Data States
  const [onboardingData, setOnboardingData] = useState<OnboardingData | null>(null);
  const [corporateFormData, setCorporateFormData] = useState<CorporateFormData | null>(null);

  // User Type & Challenge
  const [userType, setUserType] = useState<'family' | 'corporate' | null>(null);
  const [customChallenge, setCustomChallenge] = useState<CustomChallenge | null>(null);

  // Modal Helpers (with useCallback to prevent unnecessary re-renders)
  const openAuthModal = useCallback(() => setShowAuthModal(true), []);
  const closeAuthModal = useCallback(() => setShowAuthModal(false), []);

  const openInstallWizard = useCallback(() => setShowInstallWizard(true), []);
  const closeInstallWizard = useCallback(() => setShowInstallWizard(false), []);

  const openOnboarding = useCallback(() => setShowOnboarding(true), []);
  const closeOnboarding = useCallback(() => setShowOnboarding(false), []);

  const openGuidedOnboarding = useCallback(() => setShowGuidedOnboarding(true), []);
  const closeGuidedOnboarding = useCallback(() => setShowGuidedOnboarding(false), []);

  // Reset all UI state
  const resetUIState = useCallback(() => {
    setShowAuthModal(false);
    setShowInstallWizard(false);
    setShowOnboarding(false);
    setShowGuidedOnboarding(false);
    setOnboardingData(null);
    setCorporateFormData(null);
    setUserType(null);
    setCustomChallenge(null);
  }, []);

  const value: AppUIContextType = {
    showAuthModal,
    openAuthModal,
    closeAuthModal,
    showInstallWizard,
    openInstallWizard,
    closeInstallWizard,
    showOnboarding,
    openOnboarding,
    closeOnboarding,
    showGuidedOnboarding,
    openGuidedOnboarding,
    closeGuidedOnboarding,
    onboardingData,
    setOnboardingData,
    corporateFormData,
    setCorporateFormData,
    userType,
    setUserType,
    customChallenge,
    setCustomChallenge,
    resetUIState,
  };

  return <AppUIContext.Provider value={value}>{children}</AppUIContext.Provider>;
}
