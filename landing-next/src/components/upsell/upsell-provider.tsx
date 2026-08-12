'use client';

import { ReactNode } from 'react';
import { useUpsell } from '@/hooks/useUpsell';
import UpsellModal from './upsell-modal';

interface UpsellProviderProps {
  children: ReactNode;
}

/**
 * UpsellProvider - Wraps the app to provide contextual upsell functionality
 * 
 * Usage:
 * ```tsx
 * <UpsellProvider>
 *   <App />
 * </UpsellProvider>
 * ```
 */
export default function UpsellProvider({ children }: UpsellProviderProps) {
  const {
    currentCampaign,
    showModal,
    handleAction,
    handleDismiss,
    closeModal,
  } = useUpsell();

  return (
    <>
      {children}
      {currentCampaign && (
        <UpsellModal
          isOpen={showModal}
          onClose={closeModal}
          campaign={currentCampaign}
          onAction={handleAction}
          onDismiss={handleDismiss}
        />
      )}
    </>
  );
}