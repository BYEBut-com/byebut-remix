import { useEffect, useState } from 'react';

/**
 * Hook para controlar efectos parallax con detección automática de mobile
 * @param enabled - Si el parallax está habilitado por config (default: true)
 * @returns Boolean indicando si el parallax debe aplicarse
 * 
 * @example
 * ```tsx
 * const MyParallaxComponent = () => {
 *   const shouldUseParallax = useParallax(true);
 *   
 *   if (!shouldUseParallax) {
 *     return <div>Static content</div>;
 *   }
 *   
 *   return <ParallaxDiv>Parallax content</ParallaxDiv>;
 * };
 * ```
 */
export function useParallax(enabled = true) {
  const [isMobile, setIsMobile] = useState(false);
  
  useEffect(() => {
    const checkMobile = () => {
      // Disable parallax on mobile (< 768px) para mejor performance
      setIsMobile(window.innerWidth < 768);
    };
    
    checkMobile();
    window.addEventListener('resize', checkMobile);
    
    return () => window.removeEventListener('resize', checkMobile);
  }, []);
  
  // Disable parallax on mobile
  return enabled && !isMobile;
}
