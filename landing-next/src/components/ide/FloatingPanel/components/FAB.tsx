/**
 * FAB Component (Floating Action Button)
 * 
 * Button that toggles panel expansion. Only visible on mobile/tablet when collapsed.
 * Supports drag repositioning.
 * 
 * WCAG 2.1 AA Compliance:
 * - aria-pressed to indicate expanded/collapsed state
 * - aria-label for screen readers
 * - aria-describedby for keyboard shortcuts
 * - Proper focus outline styling
 * - role="button" for semantic clarity (implicit from button element)
 */

'use client';

import React from 'react';
import type { FABProps } from '../types';
import { FAB_CONFIG } from '../constants';

const FAB_DESCRIPTION_ID = 'fab-description';

/**
 * FAB (Floating Action Button) component with full accessibility support
 */
export const FAB = React.forwardRef<HTMLButtonElement, FABProps>(
  (
    {
      isExpanded,
      onExpand,
      position,
      onDragStart,
      ariaLabel = 'Open agent panel (Floating Action Button)',
      disabled = false,
    },
    ref,
  ) => {
    const handleMouseDown = (e: React.MouseEvent) => {
      // Prevent expand if dragging
      if (e.button === 0 && !disabled) {
        onDragStart(e);
      }
    };

    const handleClick = (e: React.MouseEvent) => {
      // Only expand on direct click, not drag
      if (!disabled && !isExpanded) {
        onExpand();
      }
    };

    return (
      <>
        <button
          ref={ref}
          type="button"
          onClick={handleClick}
          onMouseDown={handleMouseDown}
          onTouchStart={onDragStart}
          disabled={disabled}
          aria-label={ariaLabel}
          aria-pressed={isExpanded}
          aria-describedby={FAB_DESCRIPTION_ID}
          aria-expanded={isExpanded}
          className="fixed flex items-center justify-center rounded-full bg-blue-600 text-white shadow-lg hover:bg-blue-500 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-300"
          style={{
            width: `${FAB_CONFIG.size}px`,
            height: `${FAB_CONFIG.size}px`,
            left: `${position.x}px`,
            top: `${position.y}px`,
            cursor: disabled ? 'not-allowed' : 'grab',
            zIndex: 1000,
            transition: 'background-color 0.2s ease',
          }}
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="12 3 20 7.5 20 16.5 12 21 4 16.5 4 7.5 12 3" />
            <line x1="12" y1="12" x2="20" y2="7.5" />
            <line x1="12" y1="12" x2="12" y2="21" />
            <line x1="12" y1="12" x2="4" y2="7.5" />
          </svg>
        </button>
        <span id={FAB_DESCRIPTION_ID} className="sr-only">
          Click to open the agent panel. You can drag this button to move it around the screen.
        </span>
      </>
    );
  },
);

FAB.displayName = 'FAB';
