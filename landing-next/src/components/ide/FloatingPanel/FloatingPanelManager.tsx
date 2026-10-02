/**
 * @file FloatingPanelManager.tsx
 * @description Gestor centralizado de estado del panel flotante
 * Coordina persistencia, responsive logic, y sincronización de estado
 */

'use client';

import React, { useEffect, useCallback } from 'react';
import { useFloatingPanel } from './hooks/useFloatingPanel';
import { useBreakpoint } from './hooks/useBreakpoint';
import { useWindowResize } from './hooks/useWindowResize';
import { BREAKPOINT_RULES } from './constants';
import type { Breakpoint } from './types';

/**
 * Props para FloatingPanelManager
 */
interface FloatingPanelManagerProps {
  children?: React.ReactNode;
}

/**
 * Componente: FloatingPanelManager
 * Encargado de:
 * 1. Sincronizar estado del panel con breakpoint responsivo
 * 2. Auto-colapsar en mobile
 * 3. Validar y ajustar posiciones/anchos según viewport
 * 4. Escuchar cambios de tamaño de ventana
 *
 * Se monta alrededor del árbol completo que use useFloatingPanel
 */
export const FloatingPanelManager: React.FC<FloatingPanelManagerProps> = ({ children }) => {
  const { state, actions } = useFloatingPanel();
  const currentBreakpoint = useBreakpoint();

  // ─── Effect 1: Sincronizar breakpoint cuando cambia ───────────────────
  useEffect(() => {
    // Si el breakpoint cambió
    if (currentBreakpoint !== state.breakpoint) {
      actions.setBreakpoint(currentBreakpoint);

      // Si estamos en mobile y el panel está expandido → auto-colapsar
      if (currentBreakpoint === 'mobile' && state.isExpanded) {
        actions.collapsePanel();
        console.log('[FloatingPanelManager] Auto-collapsing on mobile breakpoint');
      }
    }
  }, [currentBreakpoint, state.breakpoint, state.isExpanded, actions]);

  // ─── Effect 2: Validar y ajustar posición del FAB ───────────────────────
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const validateFABPosition = () => {
      const fabSize = 48;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      let { x, y } = state.position;
      let needsUpdate = false;

      // Clamp X: entre 0 y viewport-width
      if (x < 0 || x + fabSize > viewportWidth) {
        x = Math.max(0, Math.min(viewportWidth - fabSize, x));
        needsUpdate = true;
      }

      // Clamp Y: entre 0 y viewport-height
      if (y < 0 || y + fabSize > viewportHeight) {
        y = Math.max(0, Math.min(viewportHeight - fabSize, y));
        needsUpdate = true;
      }

      if (needsUpdate) {
        actions.setPosition({ x, y });
        console.log('[FloatingPanelManager] FAB position adjusted due to viewport change');
      }
    };

    // Validar inicial y en cada resize
    validateFABPosition();
  }, [state.position, actions]);

  // ─── Effect 3: Escuchar ESC para colapsar ──────────────────────────────
  useEffect(() => {
    if (!state.isExpanded) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        actions.collapsePanel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [state.isExpanded, actions]);

  // ─── Effect 4: Listener de window resize con throttle ──────────────────
  useWindowResize(() => {
    // Este callback se ejecuta cuando la ventana cambia de tamaño (con throttle)
    // Ya estamos en sync vía useBreakpoint hook, así que aquí validamos posiciones
    if (typeof window === 'undefined') return;

    // Validar FAB position si está colapsado
    if (!state.isExpanded) {
      const fabSize = 48;
      const { x, y } = state.position;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      if (x + fabSize > viewportWidth || y + fabSize > viewportHeight) {
        // Ajustar posición al nuevo viewport
        const newX = Math.max(0, Math.min(viewportWidth - fabSize, x));
        const newY = Math.max(0, Math.min(viewportHeight - fabSize, y));
        actions.setPosition({ x: newX, y: newY });
      }
    }
  }, 250);

  // ─── Effect 5: Validar que widths nunca superen 100% ──────────────────
  useEffect(() => {
    const { editor, agent } = state.widths;
    const total = editor + agent;

    // Si la suma no es 100, normalizamos
    if (Math.abs(total - 100) > 0.5) {
      const normalized = {
        editor: (editor / total) * 100,
        agent: (agent / total) * 100,
      };
      actions.setWidths(normalized);
      console.warn('[FloatingPanelManager] Widths normalized:', normalized);
    }
  }, [state.widths, actions]);

  // Renderizar children sin cambios adicionales
  // El manager solo coordina estado, no renderiza UI
  return <>{children}</>;
};

export default FloatingPanelManager;
