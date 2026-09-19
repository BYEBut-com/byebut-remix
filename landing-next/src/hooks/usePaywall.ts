'use client';

import { useState, useCallback } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import { FREE_LIMITS, PREMIUM_UNLOCKS } from '@/lib/lib/pricing';
import type { PaywallTrigger } from '@/components/dashboard/PaywallContextual';

/**
 * usePaywall Hook
 *
 * Núcleo del control de monetización en el dashboard y vistas de producto.
 * Verifica contra FREE_LIMITS antes de permitir acciones que tocan un techo.
 * Abre de forma contextual el paywall con el trigger y copy específicos del dolor.
 */
export function usePaywall() {
  const { user } = useAuthStore();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTrigger, setActiveTrigger] = useState<PaywallTrigger>('device_limit');

  // Determina si el usuario tiene plan activo premium o lifetime
  const isPremium = Boolean(
    user?.user_metadata?.is_premium ||
    user?.user_metadata?.plan === 'premium' ||
    user?.user_metadata?.plan === 'annual' ||
    user?.user_metadata?.plan === 'lifetime' ||
    user?.app_metadata?.is_premium
  );

  const openPaywall = useCallback((trigger: PaywallTrigger = 'device_limit') => {
    setActiveTrigger(trigger);
    setIsOpen(true);
  }, []);

  const closePaywall = useCallback(() => {
    setIsOpen(false);
  }, []);

  /**
   * Evalúa si una acción o recurso está permitido.
   * Si excede el techo y autoEnforce = true, despliega el paywall contextual automáticamente.
   *
   * @param trigger Tipo de recurso evaluado ('device_limit', 'history_limit', etc.)
   * @param currentCount Cantidad actual que el usuario posee o solicita
   * @param autoEnforce Si debe abrir el modal contextual en caso de superar el límite
   * @returns true si está permitido, false si toca el techo
   */
  const checkLimit = useCallback(
    (trigger: PaywallTrigger, currentCount = 0, autoEnforce = true): boolean => {
      if (isPremium) return true;

      let allowed = true;

      switch (trigger) {
        case 'device_limit':
          // El plan free permite hasta FREE_LIMITS.maxDevices (1)
          allowed = currentCount < FREE_LIMITS.maxDevices;
          break;
        case 'history_limit':
          // El plan free permite hasta FREE_LIMITS.historyDays (7)
          allowed = currentCount <= FREE_LIMITS.historyDays;
          break;
        case 'schedule_limit':
          // El plan free permite hasta FREE_LIMITS.maxSchedules (1)
          allowed = currentCount < FREE_LIMITS.maxSchedules;
          break;
        case 'report_daily':
          // El plan free solo tiene reportes semanales
          allowed = false;
          break;
        case 'advanced_filter':
          // El plan free solo tiene filtrado básico
          allowed = false;
          break;
        default:
          allowed = true;
      }

      if (!allowed && autoEnforce) {
        openPaywall(trigger);
      }

      return allowed;
    },
    [isPremium, openPaywall]
  );

  return {
    isPremium,
    isOpen,
    activeTrigger,
    openPaywall,
    closePaywall,
    checkLimit,
    limits: isPremium ? PREMIUM_UNLOCKS : FREE_LIMITS,
    userEmail: user?.email,
  };
}
