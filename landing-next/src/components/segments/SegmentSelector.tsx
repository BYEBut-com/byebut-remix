/**
 * PHASE 6: Segment Selector Component
 * UI for selecting and previewing segment themes
 */

'use client';

import React, { useState, useEffect } from 'react';
import { Check } from 'lucide-react';
import {
  SEGMENT_THEMES,
  applySegmentTheme,
  loadSegmentTheme,
  resetSegmentTheme,
  type SegmentTheme,
} from '@/lib/segment-themes';
import { useTheme } from '@/contexts/ThemeContext';

export interface SegmentSelectorProps {
  className?: string;
  onSegmentChange?: (segmentId: string | null) => void;
}

export const SegmentSelector: React.FC<SegmentSelectorProps> = ({
  className = '',
  onSegmentChange,
}) => {
  const { theme: themeMode } = useTheme();
  const [selectedSegment, setSelectedSegment] = useState<string | null>(null);
  const [hoveredSegment, setHoveredSegment] = useState<string | null>(null);
  
  // Load saved segment on mount
  useEffect(() => {
    const saved = loadSegmentTheme(themeMode === 'dark');
    if (saved) {
      setSelectedSegment(saved);
    }
  }, []);
  
  // Update theme when mode changes
  useEffect(() => {
    if (selectedSegment) {
      applySegmentTheme(selectedSegment, themeMode === 'dark');
    }
  }, [themeMode, selectedSegment]);
  
  const handleSegmentSelect = (segmentId: string) => {
    const isDarkMode = themeMode === 'dark';
    
    if (selectedSegment === segmentId) {
      // Deselect - reset to default
      setSelectedSegment(null);
      resetSegmentTheme();
      onSegmentChange?.(null);
    } else {
      // Select new segment
      setSelectedSegment(segmentId);
      applySegmentTheme(segmentId, isDarkMode);
      onSegmentChange?.(segmentId);
    }
  };
  
  const themes = Object.values(SEGMENT_THEMES);
  
  return (
    <div className={`space-y-4 ${className}`}>
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
            Segment Themes
          </h3>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Customize the experience for your business vertical
          </p>
        </div>
        
        {selectedSegment && (
          <button
            onClick={() => handleSegmentSelect(selectedSegment)}
            className="text-sm text-accent hover:text-accent/80 transition-colors"
          >
            Reset to Default
          </button>
        )}
      </div>
      
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {themes.map((theme) => {
          const isSelected = selectedSegment === theme.id;
          const isHovered = hoveredSegment === theme.id;
          const colors = themeMode === 'dark' && theme.darkColors ? theme.darkColors : theme.colors;
          
          return (
            <button
              key={theme.id}
              onClick={() => handleSegmentSelect(theme.id)}
              onMouseEnter={() => setHoveredSegment(theme.id)}
              onMouseLeave={() => setHoveredSegment(null)}
              className={`
                relative p-4 rounded-xl border-2 text-left
                transition-all duration-200
                ${isSelected
                  ? 'border-accent shadow-lg scale-105'
                  : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                }
                ${isHovered && !isSelected ? 'scale-102' : ''}
                bg-white dark:bg-gray-800
                focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2
              `}
              aria-pressed={isSelected}
              type="button"
            >
              {/* Selection indicator */}
              {isSelected && (
                <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-accent flex items-center justify-center">
                  <Check size={14} className="text-white" />
                </div>
              )}
              
              {/* Theme preview */}
              <div className="flex items-center gap-3 mb-3">
                <div
                  className="w-14 h-14 rounded-lg shadow-md flex items-center justify-center text-2xl"
                  style={{ backgroundColor: colors.primary }}
                >
                  {theme.icon}
                </div>
                
                <div className="flex-1 min-w-0">
                  <h4 className="font-semibold text-gray-900 dark:text-gray-100 truncate">
                    {theme.name}
                  </h4>
                  <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
                    {theme.description}
                  </p>
                </div>
              </div>
              
              {/* Color palette preview */}
              <div className="flex gap-1.5">
                <div
                  className="w-8 h-8 rounded-md shadow-sm"
                  style={{ backgroundColor: colors.primary }}
                  title="Primary"
                />
                <div
                  className="w-8 h-8 rounded-md shadow-sm"
                  style={{ backgroundColor: colors.secondary }}
                  title="Secondary"
                />
                <div
                  className="w-8 h-8 rounded-md shadow-sm"
                  style={{ backgroundColor: colors.accent }}
                  title="Accent"
                />
                <div
                  className="flex-1 h-8 rounded-md shadow-sm border"
                  style={{
                    backgroundColor: colors.background,
                    borderColor: colors.border || colors.primary,
                  }}
                  title="Background"
                />
              </div>
              
              {/* Gradient preview (if available) */}
              {theme.gradient && (
                <div
                  className="mt-2 h-1 rounded-full"
                  style={{ background: theme.gradient }}
                />
              )}
            </button>
          );
        })}
      </div>
      
      {/* Preview message */}
      {selectedSegment && (
        <div className="p-4 bg-accent/10 border border-accent/20 rounded-lg">
          <p className="text-sm text-gray-700 dark:text-gray-300">
            <span className="font-semibold">
              {SEGMENT_THEMES[selectedSegment].name}
            </span>{' '}
            theme applied. The colors will be used across all components.
          </p>
        </div>
      )}
    </div>
  );
};

// Compact variant for settings panel
export const SegmentSelectorCompact: React.FC<{
  className?: string;
  onSegmentChange?: (segmentId: string | null) => void;
}> = ({ className = '', onSegmentChange }) => {
  const { theme: themeMode } = useTheme();
  const [selectedSegment, setSelectedSegment] = useState<string | null>(null);
  
  useEffect(() => {
    const saved = loadSegmentTheme(themeMode === 'dark');
    if (saved) setSelectedSegment(saved);
  }, []);
  
  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    const segmentId = value || null;
    
    setSelectedSegment(segmentId);
    
    if (segmentId) {
      applySegmentTheme(segmentId, themeMode === 'dark');
    } else {
      resetSegmentTheme();
    }
    
    onSegmentChange?.(segmentId);
  };
  
  return (
    <div className={className}>
      <label
        htmlFor="segment-theme"
        className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2"
      >
        Business Segment Theme
      </label>
      <select
        id="segment-theme"
        value={selectedSegment || ''}
        onChange={handleChange}
        className="
          w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600
          bg-white dark:bg-gray-800
          text-gray-900 dark:text-gray-100
          focus:outline-none focus:ring-2 focus:ring-accent
          transition-colors
        "
      >
        <option value="">Default Theme</option>
        {Object.values(SEGMENT_THEMES).map((theme) => (
          <option key={theme.id} value={theme.id}>
            {theme.icon} {theme.name}
          </option>
        ))}
      </select>
    </div>
  );
};

export default SegmentSelector;
