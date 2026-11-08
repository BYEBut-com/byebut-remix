import React from 'react';

export type IllustrationType = '404' | '500' | 'no-connection' | 'empty' | 'success';

interface ErrorIllustrationProps {
  type: IllustrationType;
  className?: string;
  width?: number;
  height?: number;
}

/**
 * ErrorIllustration Component
 *
 * Displays custom SVG illustrations for various states:
 * - 404: Page not found with magnifying glass
 * - 500: Server error with smoke animation
 * - no-connection: Disconnected plug/WiFi
 * - empty: Empty state with open box
 * - success: Success checkmark with celebration
 *
 * All illustrations support dark/light themes via CSS custom properties.
 */
export const ErrorIllustration: React.FC<ErrorIllustrationProps> = ({
  type,
  className = '',
  width = 400,
  height = 300,
}) => {
  return (
    <img
      src={`/illustrations/${type}.svg`}
      alt={`${type} illustration`}
      className={`select-none ${className}`}
      width={width}
      height={height}
      draggable={false}
    />
  );
};

// Re-export type for convenience
export type { ErrorIllustrationProps };
