'use client';

import { useEffect, useRef, useState, RefObject } from 'react';

interface UseScrollAnimationOptions {
  threshold?: number;
  rootMargin?: string;
  triggerOnce?: boolean;
}

interface UseScrollAnimationReturn<T extends HTMLElement> {
  ref: RefObject<T>;
  isVisible: boolean;
  hasBeenVisible: boolean;
}

/**
 * useScrollAnimation Hook
 * 
 * Detects when an element enters the viewport using Intersection Observer.
 * Useful for triggering animations on scroll.
 * 
 * @param threshold - Percentage of element visible before triggering (0-1)
 * @param rootMargin - Margin around viewport (e.g., '100px')
 * @param triggerOnce - Only trigger once, don't reset when leaving viewport
 * 
 * @example
 * const { ref, isVisible } = useScrollAnimation({ threshold: 0.1 });
 * 
 * <div ref={ref} className={isVisible ? 'animate-in' : 'opacity-0'}>
 *   Content
 * </div>
 */
export function useScrollAnimation<T extends HTMLElement = HTMLDivElement>(
  options: UseScrollAnimationOptions = {}
): UseScrollAnimationReturn<T> {
  const { 
    threshold = 0.1, 
    rootMargin = '0px',
    triggerOnce = true 
  } = options;
  
  const ref = useRef<T>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [hasBeenVisible, setHasBeenVisible] = useState(false);
  
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    
    // If already triggered once and triggerOnce is true, skip
    if (triggerOnce && hasBeenVisible) return;
    
    const observer = new IntersectionObserver(
      ([entry]) => {
        const visible = entry.isIntersecting;
        setIsVisible(visible);
        
        if (visible) {
          setHasBeenVisible(true);
          
          // Disconnect if triggerOnce
          if (triggerOnce) {
            observer.disconnect();
          }
        }
      },
      { threshold, rootMargin }
    );
    
    observer.observe(element);
    
    return () => {
      observer.disconnect();
    };
  }, [threshold, rootMargin, triggerOnce, hasBeenVisible]);
  
  return { ref, isVisible, hasBeenVisible };
}

/**
 * useScrollProgress Hook
 * 
 * Tracks scroll progress through an element (0-100).
 * Useful for progress indicators or parallax effects.
 * 
 * @example
 * const progress = useScrollProgress();
 * <div style={{ transform: `translateY(${progress}%)` }} />
 */
export function useScrollProgress(): number {
  const [progress, setProgress] = useState(0);
  
  useEffect(() => {
    const updateProgress = () => {
      const windowHeight = window.innerHeight;
      const documentHeight = document.documentElement.scrollHeight - windowHeight;
      const scrolled = window.scrollY;
      const progress = (scrolled / documentHeight) * 100;
      
      setProgress(Math.min(Math.max(progress, 0), 100));
    };
    
    window.addEventListener('scroll', updateProgress, { passive: true });
    updateProgress(); // Initial calculation
    
    return () => window.removeEventListener('scroll', updateProgress);
  }, []);
  
  return progress;
}

/**
 * useIntersectionObserver Hook
 * 
 * Low-level hook for intersection observer with full control.
 * 
 * @example
 * const isIntersecting = useIntersectionObserver(ref, { threshold: 0.5 });
 */
export function useIntersectionObserver<T extends HTMLElement = HTMLDivElement>(
  elementRef: RefObject<T>,
  options: IntersectionObserverInit = {}
): boolean {
  const [isIntersecting, setIsIntersecting] = useState(false);
  
  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;
    
    const observer = new IntersectionObserver(
      ([entry]) => setIsIntersecting(entry.isIntersecting),
      options
    );
    
    observer.observe(element);
    
    return () => observer.disconnect();
  }, [elementRef, options]);
  
  return isIntersecting;
}
