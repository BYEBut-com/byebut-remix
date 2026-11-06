'use client';

/**
 * InteractivePanels - Paneles que se pueden reorganizar
 * Basado en Purist Design Library - Draggable panels pattern
 *
 * - Paneles reorganizables con drag & drop
 * - Smooth transitions
 * - Visual feedback durante reorganización
 */

import { useState } from 'react';
import { motion, Reorder } from 'framer-motion';

interface PanelItem {
  id: string;
  title: string;
  content: React.ReactNode;
}

interface InteractivePanelsProps {
  items: PanelItem[];
  onReorder?: (newOrder: PanelItem[]) => void;
  className?: string;
}

export function InteractivePanels({ items, onReorder, className = '' }: InteractivePanelsProps) {
  const [orderedItems, setOrderedItems] = useState(items);

  const handleReorder = (newOrder: PanelItem[]) => {
    setOrderedItems(newOrder);
    onReorder?.(newOrder);
  };

  return (
    <Reorder.Group axis="y" values={orderedItems} onReorder={handleReorder}>
      <div className={`space-y-4 ${className}`}>
        {orderedItems.map((item) => (
          <Reorder.Item key={item.id} value={item} id={item.id}>
            <motion.div
              layout
              className="bg-slate-800 rounded-lg p-6 border border-slate-700 cursor-move hover:border-slate-600"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-white">{item.title}</h3>
                <div className="flex gap-2">
                  <button className="text-slate-400 hover:text-white transition-colors">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M4 8h16M4 16h16"
                      />
                    </svg>
                  </button>
                </div>
              </div>
              {item.content}
            </motion.div>
          </Reorder.Item>
        ))}
      </div>
    </Reorder.Group>
  );
}
