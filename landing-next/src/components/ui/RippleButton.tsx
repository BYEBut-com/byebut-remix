'use client';

import React, { useRef, useCallback } from 'react';

interface RippleButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  rippleColor?: string;
  rippleDuration?: number;
}

/**
 * RippleButton Component
 *
 * Button with Material Design-inspired ripple effect.
 * Creates an animated ripple from the click point.
 *
 * @param rippleColor - CSS color for the ripple (default: rgba(255,255,255,0.6))
 * @param rippleDuration - Animation duration in ms (default: 600)
 *
 * @example
 * <RippleButton onClick={() => console.log('clicked')}>
 *   Click Me
 * </RippleButton>
 */
export const RippleButton: React.FC<RippleButtonProps> = ({
  children,
  onClick,
  rippleColor = 'rgba(255, 255, 255, 0.6)',
  rippleDuration = 600,
  className = '',
  disabled = false,
  ...props
}) => {
  const buttonRef = useRef<HTMLButtonElement>(null);

  const createRipple = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      const button = buttonRef.current;
      if (!button || disabled) return;

      // Remove existing ripples
      const existingRipples = button.querySelectorAll('.ripple');
      existingRipples.forEach((ripple) => ripple.remove());

      // Create new ripple
      const ripple = document.createElement('span');
      const rect = button.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      const x = e.clientX - rect.left - size / 2;
      const y = e.clientY - rect.top - size / 2;

      ripple.style.width = ripple.style.height = `${size}px`;
      ripple.style.left = `${x}px`;
      ripple.style.top = `${y}px`;
      ripple.style.backgroundColor = rippleColor;
      ripple.classList.add('ripple');

      button.appendChild(ripple);

      // Remove ripple after animation
      setTimeout(() => {
        ripple.remove();
      }, rippleDuration);

      // Call original onClick handler
      onClick?.(e);
    },
    [onClick, rippleColor, rippleDuration, disabled]
  );

  return (
    <button
      ref={buttonRef}
      onClick={createRipple}
      className={`ripple-button ${className}`}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
};

// Export for direct use in className strings
export const rippleButtonStyles = `
  position: relative;
  overflow: hidden;
  
  .ripple {
    position: absolute;
    border-radius: 50%;
    transform: scale(0);
    animation: ripple-animation 0.6s ease-out;
    pointer-events: none;
  }
  
  @keyframes ripple-animation {
    to {
      transform: scale(4);
      opacity: 0;
    }
  }
`;
