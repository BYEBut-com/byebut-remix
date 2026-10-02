/**
 * PanelContent Component
 * 
 * Scrollable content area of the panel.
 * Wraps children with proper overflow handling.
 * 
 * WCAG 2.1 AA Compliance:
 * - role="region" for semantic structure
 * - aria-label for content area identification
 * - Proper focus management for content area
 */

'use client';

import React from 'react';
import type { PanelContentProps } from '../types';

/**
 * Panel content component with accessibility support
 */
export const PanelContent = React.forwardRef<HTMLDivElement, PanelContentProps>(
  (
    {
      children,
      className = '',
    },
    ref,
  ) => {
    return (
      <div
        ref={ref}
        className={`flex-1 overflow-y-auto bg-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${className}`}
        role="region"
        aria-label="Panel content area"
        tabIndex={0}
        style={{
          WebkitOverflowScrolling: 'touch', // Better scrolling on iOS
        }}
      >
        {children}
      </div>
    );
  },
);

PanelContent.displayName = 'PanelContent';
