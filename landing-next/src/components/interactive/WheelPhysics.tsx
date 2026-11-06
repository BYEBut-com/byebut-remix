'use client';

/**
 * WheelPhysics - Scroll suave con física basada en Lenis
 * Basado en Purist Design Library - Smooth scroll patterns
 * 
 * - Scroll con física suave (damping, stiffness)
 * - Momentum natural
 * - Configurable por sección
 */

import { useEffect, useRef } from 'react';

interface WheelPhysicsProps {
  children: React.ReactNode;
  damping?: number; // Damping factor (default: 0.9)
  stiffness?: number; // Stiffness (default: 0.03)
  mass?: number; // Mass (default: 1)
  className?: string;
}

export function WheelPhysics({ 
  children,
  damping = 0.9, 
  stiffness = 0.03, 
  mass = 1, 
  className = '' 
}: WheelPhysicsProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    
    let velocity = 0;
    let targetScroll = 0;
    let currentScroll = container.scrollTop;
    let rafId: number;
    
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      velocity += e.deltaY * stiffness;
    };
    
    const animate = () => {
      // Apply physics
      velocity *= damping;
      targetScroll += velocity;
      
      // Smooth lerp to target
      currentScroll += (targetScroll - currentScroll) * stiffness;
      
      container.scrollTop = currentScroll;
      
      // Continue animation if there's momentum
      if (Math.abs(velocity) > 0.1 || Math.abs(targetScroll - currentScroll) > 0.1) {
        rafId = requestAnimationFrame(animate);
      }
    };
    
    container.addEventListener('wheel', handleWheel, { passive: false });
    
    return () => {
      container.removeEventListener('wheel', handleWheel);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [damping, stiffness, mass]);
  
  return (
    <div ref={containerRef} className={`overflow-y-auto ${className}`}>
      {children}
    </div>
  );
}

/**
 * SmoothScroll - Wrapper para scroll suave con physics
 */
export function SmoothScroll({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <WheelPhysics damping={0.85} stiffness={0.04} className={className}>
      {children}
    </WheelPhysics>
  );
}
