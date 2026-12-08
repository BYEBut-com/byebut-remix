'use client';

import React from 'react';
import { useScrollAnimation } from '@/hooks/useScrollAnimation';

interface ScrollAnimatedSectionProps {
  children: React.ReactNode;
  animation?: 'fade-in' | 'fade-in-up' | 'slide-in-left' | 'slide-in-right' | 'scale-in';
  threshold?: number;
  className?: string;
  delay?: number;
}

/**
 * ScrollAnimatedSection Component
 *
 * Wrapper component that triggers animations when scrolled into view.
 * Uses Intersection Observer for performance.
 *
 * @param animation - Type of animation to apply
 * @param threshold - Visibility threshold (0-1) before triggering
 * @param delay - Animation delay in ms
 *
 * @example
 * <ScrollAnimatedSection animation="fade-in-up">
 *   <h2>This will fade in and slide up</h2>
 * </ScrollAnimatedSection>
 */
export const ScrollAnimatedSection: React.FC<ScrollAnimatedSectionProps> = ({
  children,
  animation = 'fade-in-up',
  threshold = 0.1,
  className = '',
  delay = 0,
}) => {
  // Las clases reales viven en micro-interactions.css con prefijo `scroll-`
  // para no colisionar con las utilities de tailwindcss-animate.
  const scrollAnimationClass: Record<
    NonNullable<ScrollAnimatedSectionProps['animation']>,
    string
  > = {
    'fade-in': 'scroll-fade-in',
    'fade-in-up': 'scroll-fade-in-up',
    'slide-in-left': 'scroll-slide-in-left',
    'slide-in-right': 'scroll-slide-in-right',
    'scale-in': 'scroll-scale-in',
  };

  const { ref, isVisible } = useScrollAnimation({ threshold, triggerOnce: true });

  return (
    <div
      ref={ref}
      className={`
        ${scrollAnimationClass[animation]}
        ${isVisible ? 'is-visible' : ''}
        ${className}
      `}
      style={{
        transitionDelay: delay ? `${delay}ms` : undefined,
      }}
    >
      {children}
    </div>
  );
};

/**
 * StaggeredList - Children animate in sequence
 */
export const StaggeredList: React.FC<{
  children: React.ReactNode;
  staggerDelay?: number;
  className?: string;
}> = ({ children, staggerDelay = 100, className = '' }) => {
  const { ref, isVisible } = useScrollAnimation({ threshold: 0.1 });

  return (
    <div ref={ref} className={className}>
      {React.Children.map(children, (child, index) => (
        <div
          className={`scroll-fade-in-up ${isVisible ? 'is-visible' : ''}`}
          style={{
            transitionDelay: isVisible ? `${index * staggerDelay}ms` : '0ms',
          }}
        >
          {child}
        </div>
      ))}
    </div>
  );
};
