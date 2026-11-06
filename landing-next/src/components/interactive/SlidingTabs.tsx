'use client';

/**
 * SlidingTabs - Tabs con highlight deslizante
 * Basado en Purist Design Library - Sliding Tabs pattern
 *
 * - El highlight se desliza al tab activo
 * - Transición suave con spring physics
 * - Similar a Pinky UI morphing nav
 */

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';

interface SlidingTabsProps {
  tabs: string[];
  defaultTab?: number;
  onTabChange?: (index: number) => void;
  className?: string;
}

export function SlidingTabs({
  tabs,
  defaultTab = 0,
  onTabChange,
  className = '',
}: SlidingTabsProps) {
  const [activeTab, setActiveTab] = useState(defaultTab);
  const [tabRects, setTabRects] = useState<DOMRect[]>([]);

  useEffect(() => {
    const elements = document.querySelectorAll('[data-tab]');
    setTabRects(Array.from(elements).map((el) => el.getBoundingClientRect()));
  }, [tabs]);

  const handleTabClick = (index: number) => {
    setActiveTab(index);
    onTabChange?.(index);
  };

  return (
    <div className={`relative ${className}`}>
      <motion.div
        className="absolute bottom-0 h-0.5 bg-emerald-500 rounded-full"
        initial={false}
        animate={{
          left: tabRects[activeTab]?.left || 0,
          width: tabRects[activeTab]?.width || 0,
        }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      />
      {tabs.map((tab, i) => (
        <button
          key={tab}
          data-tab
          onClick={() => handleTabClick(i)}
          className={`px-6 py-3 font-medium transition-colors ${
            activeTab === i ? 'text-emerald-500' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {tab}
        </button>
      ))}
    </div>
  );
}
