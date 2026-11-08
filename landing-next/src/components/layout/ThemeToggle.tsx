/**
 * PHASE 6: Theme Toggle Component
 * Provides UI for switching between light and dark modes
 */

'use client';

import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '@/contexts/ThemeContext';

export interface ThemeToggleProps {
  className?: string;
  showLabel?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

const sizeClasses = {
  sm: 'p-1.5',
  md: 'p-2',
  lg: 'p-3',
};

const iconSizes = {
  sm: 16,
  md: 20,
  lg: 24,
};

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  className = '',
  showLabel = false,
  size = 'md',
}) => {
  const { theme, toggleTheme, isLoading } = useTheme();
  
  const handleClick = () => {
    // Add haptic feedback if available
    if ('vibrate' in navigator) {
      navigator.vibrate(10);
    }
    
    toggleTheme();
  };
  
  if (isLoading) {
    return (
      <div
        className={`${sizeClasses[size]} rounded-lg bg-gray-100 dark:bg-gray-800 animate-pulse ${className}`}
        aria-hidden="true"
      >
        <div className={`w-${iconSizes[size] / 4} h-${iconSizes[size] / 4}`} />
      </div>
    );
  }
  
  return (
    <button
      onClick={handleClick}
      className={`
        ${sizeClasses[size]} rounded-lg
        bg-gray-100 hover:bg-gray-200
        dark:bg-gray-800 dark:hover:bg-gray-700
        transition-all duration-200
        focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2
        active:scale-95
        group
        ${className}
      `}
      aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode (⌘⇧T)`}
      title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode (⌘⇧T)`}
      type="button"
    >
      <div className="relative">
        {theme === 'dark' ? (
          <Sun
            size={iconSizes[size]}
            className="text-yellow-500 group-hover:rotate-90 transition-transform duration-300"
            aria-hidden="true"
          />
        ) : (
          <Moon
            size={iconSizes[size]}
            className="text-gray-700 dark:text-gray-300 group-hover:-rotate-12 transition-transform duration-300"
            aria-hidden="true"
          />
        )}
      </div>
      
      {showLabel && (
        <span className="ml-2 text-sm font-medium">
          {theme === 'dark' ? 'Light' : 'Dark'}
        </span>
      )}
    </button>
  );
};

// Compact variant for mobile
export const ThemeToggleCompact: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { theme, toggleTheme } = useTheme();
  
  return (
    <button
      onClick={toggleTheme}
      className={`
        p-2 rounded-full
        bg-gradient-to-br from-gray-100 to-gray-200
        dark:from-gray-800 dark:to-gray-900
        hover:scale-110 active:scale-95
        transition-all duration-200
        shadow-md hover:shadow-lg
        ${className}
      `}
      aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
      type="button"
    >
      {theme === 'dark' ? (
        <Sun size={18} className="text-yellow-400" />
      ) : (
        <Moon size={18} className="text-indigo-600" />
      )}
    </button>
  );
};

// Animated toggle with smooth transition
export const ThemeToggleAnimated: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { theme, toggleTheme } = useTheme();
  
  return (
    <button
      onClick={toggleTheme}
      className={`
        relative w-16 h-8 rounded-full
        bg-gradient-to-r
        ${theme === 'dark'
          ? 'from-indigo-600 to-purple-600'
          : 'from-yellow-400 to-orange-400'
        }
        transition-all duration-300
        focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2
        ${className}
      `}
      aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
      type="button"
    >
      <div
        className={`
          absolute top-1 w-6 h-6 rounded-full
          bg-white shadow-md
          flex items-center justify-center
          transition-transform duration-300
          ${theme === 'dark' ? 'translate-x-9' : 'translate-x-1'}
        `}
      >
        {theme === 'dark' ? (
          <Moon size={14} className="text-indigo-600" />
        ) : (
          <Sun size={14} className="text-yellow-600" />
        )}
      </div>
    </button>
  );
};

export default ThemeToggle;
