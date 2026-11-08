import { useRef, useEffect, useState } from 'react';

/**
 * Hook para detectar y manejar gestos de pinch-to-zoom
 * @param initialScale - Escala inicial (default: 1)
 * @param minScale - Escala mínima permitida (default: 0.5)
 * @param maxScale - Escala máxima permitida (default: 3)
 * @returns Escala actual
 * 
 * @example
 * ```tsx
 * const MyZoomableComponent = () => {
 *   const scale = usePinchZoom(1, 0.5, 3);
 *   
 *   return (
 *     <div style={{ transform: `scale(${scale})` }}>
 *       Pinch to zoom me!
 *     </div>
 *   );
 * };
 * ```
 */
export function usePinchZoom(initialScale = 1, minScale = 0.5, maxScale = 3) {
  const [scale, setScale] = useState(initialScale);
  const lastDistanceRef = useRef<number | null>(null);
  
  useEffect(() => {
    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      
      e.preventDefault();
      
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      
      // Calculate distance between two touch points
      const distance = Math.hypot(
        touch2.clientX - touch1.clientX,
        touch2.clientY - touch1.clientY
      );
      
      if (lastDistanceRef.current) {
        const delta = distance - lastDistanceRef.current;
        const scaleChange = delta * 0.01;
        
        setScale(prev => Math.min(maxScale, Math.max(minScale, prev + scaleChange)));
      }
      
      lastDistanceRef.current = distance;
    };
    
    const handleTouchEnd = () => {
      lastDistanceRef.current = null;
    };
    
    document.addEventListener('touchmove', handleTouchMove, { passive: false });
    document.addEventListener('touchend', handleTouchEnd, { passive: true });
    
    return () => {
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
    };
  }, [minScale, maxScale]);
  
  return scale;
}
