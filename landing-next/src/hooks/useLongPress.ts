import { useRef, useCallback } from 'react';

/**
 * Hook para detectar gestos de long-press (press and hold)
 * @param onLongPress - Callback a ejecutar cuando se detecta long-press
 * @param delay - Duración mínima del press en ms (default: 500)
 * @returns Handlers para touch events
 * 
 * @example
 * ```tsx
 * const MyComponent = () => {
 *   const longPressHandlers = useLongPress(() => {
 *     console.log('Long press detected!');
 *   }, 500);
 *   
 *   return (
 *     <button {...longPressHandlers}>
 *       Press and hold me
 *     </button>
 *   );
 * };
 * ```
 */
export function useLongPress(
  onLongPress: () => void,
  delay = 500
) {
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  const start = useCallback(() => {
    timeoutRef.current = setTimeout(onLongPress, delay);
  }, [onLongPress, delay]);
  
  const cancel = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);
  
  return {
    onTouchStart: start,
    onTouchEnd: cancel,
    onTouchMove: cancel,
    // También soportar mouse events para testing en desktop
    onMouseDown: start,
    onMouseUp: cancel,
    onMouseLeave: cancel,
  };
}
