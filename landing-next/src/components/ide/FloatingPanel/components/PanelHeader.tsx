/**
 * PanelHeader Component
 * 
 * Header of the floating panel with close button.
 * Provides visual title and collapse action.
 * 
 * WCAG 2.1 AA Compliance:
 * - Role banner for semantic structure
 * - aria-labelledby linking to title ID
 * - Close button with descriptive aria-label
 * - Proper focus management and outline styling
 */

'use client';

import React from 'react';
import type { PanelHeaderProps } from '../types';

// Unique ID for this header instance (in production, use useId hook)
const HEADER_TITLE_ID = 'panel-header-title';
const HEADER_DESCRIPTION_ID = 'panel-header-description';

/**
 * Panel header component with enhanced accessibility
 */
export const PanelHeader = React.forwardRef<HTMLDivElement, PanelHeaderProps>(
  (
    {
      onCollapse,
      ariaLabel = 'Agent panel controls',
      title = 'Agent Console',
    },
    ref,
  ) => {
    return (
      <div
        ref={ref}
        className="flex items-center justify-between border-b border-slate-700 bg-slate-800 px-4 py-3"
        role="banner"
        aria-label={ariaLabel}
        aria-labelledby={HEADER_TITLE_ID}
      >
        <h2 
          id={HEADER_TITLE_ID}
          className="text-sm font-semibold text-slate-100"
        >
          {title}
        </h2>
        <button
          type="button"
          onClick={onCollapse}
          aria-label="Close panel and return to editor"
          aria-describedby={HEADER_DESCRIPTION_ID}
          className="flex items-center justify-center rounded p-1 text-slate-400 hover:bg-slate-700 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
          title="Close panel (ESC)"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
        <span id={HEADER_DESCRIPTION_ID} className="sr-only">
          Closes the floating agent panel. You can also press ESC.
        </span>
      </div>
    );
  },
);

PanelHeader.displayName = 'PanelHeader';
