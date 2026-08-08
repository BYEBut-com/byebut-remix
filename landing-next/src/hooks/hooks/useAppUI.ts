/**
 * useAppUI - Custom hook for accessing app UI context
 * 
 * Provides easy access to modal states, form data, and UI control functions.
 * Throws error if used outside AppUIProvider.
 * 
 * Usage:
 * ```tsx
 * const { 
 *   showAuthModal,
 *   openAuthModal,
 *   closeAuthModal,
 *   onboardingData,
 *   setOnboardingData,
 *   userType,
 *   setUserType,
 * } = useAppUI();
 * 
 * // Open auth modal
 * <button onClick={openAuthModal}>Login</button>
 * 
 * // Check modal state
 * {showAuthModal && <AuthModal onClose={closeAuthModal} />}
 * ```
 */

import { useContext } from 'react';
import { AppUIContext } from '../../contexts/AppUIContext';

export function useAppUI() {
  const context = useContext(AppUIContext);

  if (!context) {
    throw new Error('useAppUI must be used within an <AppUIProvider>');
  }

  return context;
}
