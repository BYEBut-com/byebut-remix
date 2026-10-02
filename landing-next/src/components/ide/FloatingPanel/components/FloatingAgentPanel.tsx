/**
 * FloatingAgentPanel Component
 * 
 * Main container for the floating, resizable agent panel.
 * Orchestrates FAB, header, content, and resize handle.
 * 
 * WCAG 2.1 AA Compliance:
 * - role="application" for main panel (non-modal split mode)
 * - role="dialog" + aria-modal for modal overlay mode
 * - aria-label and aria-describedby for context
 * - aria-hidden for backdrop and decorative elements
 * - Focus trap in modal mode (overlay/mobile)
 * - Return focus on close
 * - Keyboard ESC to close
 */

'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { FloatingAgentPanelProps } from '../types';
import { useFocusManagement } from '../hooks/useFocusManagement';
import { FAB } from './FAB';
import { PanelHeader } from './PanelHeader';
import { ResizeHandle } from './ResizeHandle';
import { PanelContent } from './PanelContent';

const PANEL_DESCRIPTION_ID = 'floating-panel-description';

/**
 * FloatingAgentPanel main component with full accessibility and focus management
 */
export const FloatingAgentPanel = React.forwardRef<
  HTMLDivElement,
  FloatingAgentPanelProps
>(
  (
    {
      isExpanded,
      isTransitioning,
      panelWidth,
      editorWidth,
      panelHeight,
      breakpoint,
      mode,
      fabPosition,
      onExpand,
      onCollapse,
      onResizeStart,
      onFABDragStart,
      children,
      reducedMotion = false,
    },
    ref,
  ) => {
    const [isMounted, setIsMounted] = useState(false);
    const fabButtonRef = useRef<HTMLButtonElement>(null);
    
    // Initialize focus management
    const { panelRef, triggerRef } = useFocusManagement({
      isExpanded,
      mode,
      breakpoint,
      onCollapse,
    });

    useEffect(() => {
      setIsMounted(true);
    }, []);

    // Link FAB ref to focus management trigger
    useEffect(() => {
      if (fabButtonRef.current) {
        triggerRef(fabButtonRef.current);
      }
    }, [triggerRef]);

    // Don't render until mounted (hydration)
    if (!isMounted) {
      return null;
    }

    const isOverlay = mode === 'overlay';
    const showFAB = breakpoint === 'mobile' && !isExpanded;
    const transitionDuration = reducedMotion ? 0 : 300;

    return (
      <>
        {/* FAB - only show on mobile when collapsed */}
        {showFAB && (
          <FAB
            ref={fabButtonRef}
            isExpanded={isExpanded}
            onExpand={onExpand}
            position={fabPosition}
            onDragStart={onFABDragStart}
            ariaLabel="Expand agent panel (Floating Action Button)"
          />
        )}

        {/* Split mode layout (tablet/desktop) */}
        {!isOverlay && isExpanded && (
          <div
            ref={(el) => {
              if (typeof ref === 'function') ref(el);
              else if (ref) ref.current = el;
              panelRef(el);
            }}
            className="fixed inset-0 flex overflow-hidden bg-slate-950"
            role="application"
            aria-label="Agent panel with editor split view"
            aria-describedby={PANEL_DESCRIPTION_ID}
            style={{
              display: isExpanded ? 'flex' : 'none',
            }}
          >
            {/* Editor area (flex-start) */}
            <div
              className="flex flex-col bg-slate-900"
              role="region"
              aria-label="Editor area"
              style={{
                width: `${editorWidth}px`,
                transition: reducedMotion ? 'none' : 'width 0.3s ease',
              }}
            >
              {/* Content placeholder - will be replaced by actual editor */}
              <div className="flex-1 bg-slate-950" />
            </div>

            {/* Resize handle */}
            <ResizeHandle
              mode={mode}
              onResizeStart={onResizeStart}
              disabled={isTransitioning}
            />

            {/* Panel area (flex-end) */}
            <div
              className="flex flex-col bg-slate-900"
              role="region"
              aria-label="Agent panel content"
              style={{
                width: `${panelWidth}px`,
                transition: reducedMotion ? 'none' : 'width 0.3s ease',
              }}
            >
              <PanelHeader
                onCollapse={onCollapse}
                title="Agent Panel"
              />
              <PanelContent>{children}</PanelContent>
            </div>

            <span id={PANEL_DESCRIPTION_ID} className="sr-only">
              Agent panel is displayed alongside your editor. Use the resize handle to adjust the split or close button to hide the panel.
            </span>
          </div>
        )}

        {/* Overlay mode layout (mobile) - Full modal dialog with focus trap */}
        {isOverlay && isExpanded && (
          <>
            {/* Backdrop */}
            <div
              className="fixed inset-0 bg-black/50 z-40"
              onClick={onCollapse}
              aria-hidden="true"
              style={{
                opacity: isExpanded ? 1 : 0,
                transition: reducedMotion ? 'none' : `opacity ${transitionDuration}ms ease`,
                pointerEvents: isExpanded ? 'auto' : 'none',
              }}
            />

            {/* Panel modal with focus trap */}
            <div
              ref={(el) => {
                if (typeof ref === 'function') ref(el);
                else if (ref) ref.current = el;
                panelRef(el);
              }}
              className="fixed bottom-0 left-0 right-0 z-50 flex flex-col bg-slate-900 rounded-t-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
              role="dialog"
              aria-modal="true"
              aria-label="Agent panel modal"
              aria-describedby={PANEL_DESCRIPTION_ID}
              style={{
                height: `${panelHeight}px`,
                transform: isExpanded ? 'translateY(0)' : 'translateY(100%)',
                transition: reducedMotion ? 'none' : `transform ${transitionDuration}ms ease`,
              }}
            >
              <PanelHeader
                onCollapse={onCollapse}
                title="Agent Panel"
              />
              <PanelContent>{children}</PanelContent>

              <span id={PANEL_DESCRIPTION_ID} className="sr-only">
                Agent panel opened as a modal. Press ESC or click outside to close. Focus is trapped within this panel.
              </span>
            </div>
          </>
        )}
      </>
    );
  },
);

FloatingAgentPanel.displayName = 'FloatingAgentPanel';
