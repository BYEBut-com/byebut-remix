'use client';

/**
 * Componente de A/B Testing para ByeBut Landing
 * Permite testear variaciones de componentes y medir conversión
 * 
 * NOTA: Integrar con Optimizely, VWO o similar para implementación real
 */

import { useState, useEffect } from 'react';

interface ABTestProps {
  testName: string;
  variants: {
    [key: string]: React.ReactNode;
  };
  children?: React.ReactNode;
}

export function ABTest({ testName, variants, children }: ABTestProps) {
  const [variant, setVariant] = useState<string>('A');

  useEffect(() => {
    // En producción, esto debería venir del servidor de A/B testing
    // Por ahora, usamos asignación aleatoria determinista por usuario
    const storedVariant = localStorage.getItem(`ab_test_${testName}`);
    
    if (storedVariant && variants[storedVariant]) {
      setVariant(storedVariant);
    } else {
      const variantKeys = Object.keys(variants);
      const randomIndex = Math.floor(Math.random() * variantKeys.length);
      const newVariant = variantKeys[randomIndex];
      setVariant(newVariant);
      localStorage.setItem(`ab_test_${testName}`, newVariant);
      
      // Trackear asignación de variante
      if (typeof window !== 'undefined' && (window as any).gtag) {
        (window as any).gtag('event', 'ab_test_assignment', {
          test_name: testName,
          variant: newVariant,
        });
      }
    }
  }, [testName, variants]);

  return <>{variants[variant] || children}</>;
}

/**
 * Hook para trackear conversiones de A/B tests
 */
export function useABTesting() {
  const trackConversion = (testName: string, variant: string) => {
    if (typeof window !== 'undefined' && (window as any).gtag) {
      (window as any).gtag('event', 'ab_test_conversion', {
        test_name: testName,
        variant: variant,
      });
    }
  };

  const trackGoal = (goalName: string, value?: number) => {
    if (typeof window !== 'undefined' && (window as any).gtag) {
      (window as any).gtag('event', goalName, {
        value: value,
      });
    }
  };

  return { trackConversion, trackGoal };
}
