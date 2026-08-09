/**
 * Componente de Virtualización de Listas
 * 
 * Este componente proporciona una lista optimizada con scroll CSS,
 * evitando la dependencia de react-window.
 * 
 * @example
 * ```tsx
 * <VirtualList
 *   items={largeArray}
 *   renderItem={(item, index) => (
 *     <div>
 *       {item.name}
 *     </div>
 *   )}
 *   height={400}
 * />
 * ```
 */

import { ReactNode } from 'react';

interface VirtualListProps<T> {
  /** Array de datos a virtualizar */
  items: T[];
  /** Función para renderizar cada item */
  renderItem: (item: T, index: number) => ReactNode;
  /** Altura total del contenedor en píxeles */
  height: number;
  /** Clases CSS adicionales */
  className?: string;
}

export function VirtualList<T>({
  items,
  renderItem,
  height,
  className = '',
}: VirtualListProps<T>) {
  if (items.length === 0) {
    return (
      <div className={`flex items-center justify-center h-full text-gray-500 ${className}`}>
        No hay elementos para mostrar
      </div>
    );
  }

  return (
    <div 
      className={`overflow-y-auto ${className}`}
      style={{ height }}
    >
      {items.map((item, index) => (
        <div key={index}>
          {renderItem(item, index)}
        </div>
      ))}
    </div>
  );
}

/**
 * Hook personalizado para obtener el índice y estilo de un item virtualizado
 */
export function useVirtualItem(index: number, style: React.CSSProperties) {
  return { index, style };
}