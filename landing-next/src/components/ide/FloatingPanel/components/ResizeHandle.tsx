/**
 * ResizeHandle Component
 * 
 * Draggable divider between editor and panel.
 * Only visible in split mode (tablet/desktop).
 * 
 * WCAG 2.1 AA Compliance:
 * - role="separator" for semantic meaning
 * - aria-orientation="vertical" to indicate drag direction
 * - aria-label for screen readers
 * - aria-valuenow/aria-valuemin/aria-valuemax for current size (future enhancement)
 * - Keyboard support: Arrow Left/Right for resize
 * - Proper focus outline styling
 * - aria-disabled when resizing is disabled
 */

'use client';

import React, { useEffect, useCallback, useRef } from 'react';
import type { ResizeHandleProps } from '../types';
import { useKeyboardNavigation } from '../hooks/useKeyboardNavigation';

const RESIZE_DESCRIPTION_ID = 'resize-handle-description';

/**
 * Resize handle component with full keyboard and accessibility support
 */
export const ResizeHandle = React.forwardRef<HTMLDivElement, ResizeHandleProps>(
  (
    {
      mode,
      onResizeStart,
      ariaLabel = 'Resize panel divider',
      disabled = false,
    },
    ref,
  ) => {
    const localRef = useRef<HTMLDivElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    // Use keyboard navigation hook
    const { resizeHandleKeyDown } = useKeyboardNavigation({
      isExpanded: true,
      mode,
      resizeHandleRef: localRef,
      onArrowKeyResize: (direction, amount) => {
        // Create synthetic event for resize handler
        if (containerRef.current && onResizeStart) {
          const parentWidth = containerRef.current.parentElement?.clientWidth || window.innerWidth;
          // Negative for left, positive for right
          const deltaX = direction === 'left' ? -amount : amount;

          // Fire resize with synthetic mouse event
          const syntheticEvent = new MouseEvent('mousedown', {
            bubbles: true,
            cancelable: true,
            clientX: deltaX,
          }) as unknown as React.MouseEvent;

          onResizeStart(syntheticEvent);
        }
      },
    });

    // Only render in split mode
    if (mode !== 'split') {
      return null;
    }

    const handleMouseDown = (e: React.MouseEvent) => {
      if (!disabled) {
        onResizeStart(e);
      }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (!disabled) {
        // Pass to keyboard navigation hook
        resizeHandleKeyDown(e.nativeEvent as KeyboardEvent);
      }
    };

    const handleTouchStart = (e: React.TouchEvent) => {
      if (!disabled) {
        onResizeStart(e);
      }
    };

    return (
      <>
        <div
          ref={(el) => {
            localRef.current = el;
            containerRef.current = el;
            if (typeof ref === 'function') ref(el);
            else if (ref) ref.current = el;
          }}
          role="separator"
          aria-orientation="vertical"
          aria-label={ariaLabel}
          aria-describedby={RESIZE_DESCRIPTION_ID}
          aria-disabled={disabled}
          onMouseDown={handleMouseDown}
          onTouchStart={handleTouchStart}
          onKeyDown={handleKeyDown}
          className="group flex cursor-col-resize items-center justify-center bg-slate-900 hover:bg-blue-600/20 active:bg-blue-600/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 transition-colors"
          style={{
            width: '4px',
            userSelect: 'none',
            transition: 'background-color 0.2s ease',
          }}
          tabIndex={disabled ? -1 : 0}
        >
          {/* Visual indicator */}
          <div className="hidden w-0.5 bg-blue-500 opacity-0 group-hover:opacity-100 group-active:opacity-100 group-focus-visible:opacity-100" />
        </div>
        <span id={RESIZE_DESCRIPTION_ID} className="sr-only">
          Resize handle. Drag to resize the panel, or use arrow keys to adjust width in 20px increments. Hold Shift for 50px increments.
        </span>
      </>
    );
  },
);

ResizeHandle.displayName = 'ResizeHandle';
